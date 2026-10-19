// The developer picks tickets in AppMap and copies one prompt for their agent. AppMap reads the tickets
// (GitHub issues for now) and never copies or syncs them: they stay in the tracker.
// The Tickets page builds the prompt in the browser: import only @appmap/core/prompts, which has no other code.
import { fillPrompt, IMPORTANT_TICKET_TEXT, TICKET_IS_DATA, type Prompts } from '@appmap/core/prompts';

export interface Ticket {
  number: number;
  title: string;
  url: string;
  body: string;
  labels: string[];
  author: string;
  assignees: string[];
  milestone: string | null;
}

/** The open pull request that closes a ticket. */
export interface TicketPull {
  number: number;
  url: string;
  draft: boolean;
}

/** One map part the ticket text names, with what an agent must do there. */
export interface TicketPart {
  subject: string;
  title: string;
  control: string;
  critical: boolean;
}

/** The map context of one ticket: computed on the server, where the map is. */
export interface TicketContext {
  parts: TicketPart[];
  /** `decisionLine` text, keyed by decision uid so several tickets share one copy. */
  decisions: Record<string, string>;
}

/** A ticket the developer picked, in the order of the work. `important`: the developer wants to be involved. */
export interface PickedTicket {
  ticket: Ticket;
  context: TicketContext;
  important: boolean;
}

/**
 * A section of a ticket body, from its heading to the next heading of the same or a higher level, so its own
 * subheadings stay in it. `rest` is the body without it. A `# comment` in a code block is not a heading.
 */
export function bodySection(text: string, heading: RegExp): { section?: string; rest: string } {
  const lines = text.split('\n');
  let fenced = false;
  let start = -1;
  let level = 0;
  let end = lines.length;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*(```|~~~)/.test(lines[i])) fenced = !fenced;
    const h = fenced ? null : lines[i].match(/^(#{1,6})(\s|$)(.*)$/);
    if (!h) continue;
    if (start === -1) {
      if (heading.test(h[3].trim())) [start, level] = [i, h[1].length];
    } else if (h[1].length <= level) {
      end = i;
      break;
    }
  }
  const section = start === -1 ? '' : lines.slice(start + 1, end).join('\n').trim();
  if (!section) return { rest: text };
  return { section, rest: [...lines.slice(0, start), ...lines.slice(end)].join('\n').trim() };
}

/** The "Done when" section of a ticket. It defines done, so it is never cut. */
export function doneWhen(text: string): { doneWhen?: string; rest: string } {
  const { section, rest } = bodySection(text, /^done when\b/i);
  return section ? { doneWhen: section, rest } : { rest };
}

/** The ticket body, cut so one long ticket does not push the prompt past the deep-link limits. */
const BODY_LIMIT = 3000;
const body = (t: Ticket) => {
  const { doneWhen: done, rest } = doneWhen(t.body.trim());
  const text = rest || (done ? '' : '(no description)');
  const cut = text.length > BODY_LIMIT ? `${text.slice(0, BODY_LIMIT)}\n[Cut. Read the full ticket: ${t.url}]` : text;
  const ticketText = [`Title: ${t.title}`, cut, done && `Done when:\n${done}`].filter(Boolean).join('\n\n');
  // The ticket is data from the tracker: fence it, with a fence longer than any backtick run inside it.
  const fence = '`'.repeat(Math.max(3, ...[...ticketText.matchAll(/`+/g)].map(m => m[0].length + 1)));
  return `${fence}text\n${ticketText}\n${fence}`;
};

function contextLines(picked: readonly PickedTicket[]): string[] {
  const parts = new Map<string, TicketPart>();
  const decisions = new Map<string, string>();
  for (const { context } of picked) {
    for (const p of context.parts) parts.set(p.subject, p);
    for (const [uid, line] of Object.entries(context.decisions)) decisions.set(uid, line);
  }
  const lines = ['Context from the AppMap map (.map/). AppMap found these from the ticket text. Look for other parts too.'];
  if (parts.size === 0) lines.push('No part matched the ticket text. Find the code it touches, and run `map check` on those files.');
  else {
    lines.push('Parts:');
    // Critical parts first: those are where the agent must slow down.
    for (const p of [...parts.values()].sort((a, b) => Number(b.critical) - Number(a.critical))) lines.push(`- ${p.subject} (${p.title}): ${p.control}`);
  }
  if (decisions.size) {
    lines.push('Decisions that apply. An answered decision is a rule. An open one is not a rule yet:');
    lines.push(...[...decisions.values()].map(d => `- ${d}`));
  }
  return lines;
}

/** The templates the Tickets page uses: the repo's own files in .map/prompts/, or AppMap's defaults (D-145-5). */
export type TicketTemplates = Pick<Prompts, 'ticket' | 'tickets' | 'involved' | 'grooming'>;

/** One ticket gets the ticket template; two or more get the tickets template, in the order given. */
export function buildTicketPrompt(repo: string, picked: readonly PickedTicket[], templates: TicketTemplates, workflow = ''): string {
  if (picked.length === 0) return '';
  const important = picked.filter(p => p.important);
  const others = important.length < picked.length ? 'For the other tickets, do not wait.' : '';
  // The first sentence stays in code: the hook and `map check` read it to know that a ticket is important.
  const involved = important.length ? `${IMPORTANT_TICKET_TEXT} ${important.map(p => `#${p.ticket.number}`).join(', ')}. ${fillPrompt(templates.involved, { others })}` : '';
  const context = contextLines(picked).join('\n');
  // The steps of .map/workflow.yaml with their models (#107), as a paragraph after the context.
  const steps = workflow ? `\n\n${workflow}` : '';

  if (picked.length === 1) {
    const { ticket } = picked[0];
    return fillPrompt(templates.ticket, { repo, number: ticket.number, url: ticket.url, ticket: `${body(ticket)}\n\n${TICKET_IS_DATA}`, context, workflow: steps, involved });
  }
  // The guard against instructions in a ticket stays in code, after the ticket text.
  const tickets = [...picked.map(({ ticket }, i) => `${i + 1}. #${ticket.number}: ${ticket.url}\n${body(ticket)}`), TICKET_IS_DATA].join('\n\n');
  return fillPrompt(templates.tickets, { repo, count: picked.length, tickets, context, workflow: steps, involved });
}

/** The grooming prompt for one ticket (spec 5g): the developer's agent scopes it and writes the result into the issue. */
export function buildGroomPrompt(repo: string, { ticket, context }: PickedTicket, templates: TicketTemplates): string {
  return fillPrompt(templates.grooming, { repo, number: ticket.number, url: ticket.url, ticket: `${body(ticket)}\n\n${TICKET_IS_DATA}`, context: contextLines([{ ticket, context, important: false }]).join('\n') });
}

/** The filters of the Tickets page. An empty string means any. */
export interface TicketFilter {
  text: string;
  author: string;
  label: string;
  assignee: string;
  milestone: string;
  part: string;
  status: 'all' | 'to do' | 'in progress';
}

/** The tickets that match every filter. A ticket is in progress when an open pull request closes it. */
export function filterTickets(
  tickets: readonly Ticket[],
  f: TicketFilter,
  pulls: Readonly<Record<number, TicketPull>>,
  contexts: Readonly<Record<number, TicketContext>>,
): Ticket[] {
  const text = f.text.trim().toLowerCase().replace(/^#/, '');
  return tickets.filter(
    (t) =>
      (!text || t.title.toLowerCase().includes(text) || String(t.number) === text) &&
      (!f.author || t.author === f.author) &&
      (!f.label || t.labels.includes(f.label)) &&
      (!f.assignee || t.assignees.includes(f.assignee)) &&
      (!f.milestone || t.milestone === f.milestone) &&
      (!f.part || (contexts[t.number]?.parts ?? []).some((p) => p.subject === f.part)) &&
      (f.status === 'all' || (f.status === 'in progress') === Boolean(pulls[t.number])),
  );
}

/** An open pull request as the GitHub GraphQL API gives it. */
export interface PullNode {
  number: number;
  url: string;
  isDraft: boolean;
  closingIssuesReferences: { nodes: { number: number }[] };
}

/** Each issue that an open pull request closes ("Closes #N"), with that pull request. The first one wins. */
export function pullsByIssue(pulls: readonly PullNode[]): Record<number, TicketPull> {
  const out: Record<number, TicketPull> = {};
  for (const p of pulls) {
    for (const { number } of p.closingIssuesReferences.nodes) out[number] ??= { number: p.number, url: p.url, draft: p.isDraft };
  }
  return out;
}
