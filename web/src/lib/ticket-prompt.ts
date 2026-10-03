// The developer picks tickets in AppMap and copies one prompt for their agent. AppMap reads the tickets
// (GitHub issues for now) and never copies or syncs them: they stay in the tracker.
// No @appmap/core imports here: the Tickets page builds the prompt in the browser.

export interface Ticket {
  number: number;
  title: string;
  url: string;
  body: string;
  labels: string[];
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

/** A ticket the developer picked, in merge order. `important`: the developer wants to be involved. */
export interface PickedTicket {
  ticket: Ticket;
  context: TicketContext;
  important: boolean;
}

/** The "Done when" section of a ticket, from its heading to the next heading. It defines done, so it is never cut. */
export function doneWhen(text: string): { doneWhen?: string; rest: string } {
  const m = text.match(/^(#{1,6})\s*done when\b[^\n]*\n([\s\S]*?)(?=^#{1,6}\s|(?![\s\S]))/im);
  if (!m || !m[2].trim()) return { rest: text };
  return { doneWhen: m[2].trim(), rest: (text.slice(0, m.index) + text.slice(m.index! + m[0].length)).trim() };
}

/** The ticket body, cut so one long ticket does not push the prompt past the deep-link limits. */
const BODY_LIMIT = 3000;
const body = (t: Ticket) => {
  const { doneWhen: done, rest } = doneWhen(t.body.trim());
  const text = rest || (done ? '' : '(no description)');
  const cut = text.length > BODY_LIMIT ? `${text.slice(0, BODY_LIMIT)}\n[Cut. Read the full ticket: ${t.url}]` : text;
  return [cut, done && `Done when:\n${done}`].filter(Boolean).join('\n\n');
};

function contextLines(picked: readonly PickedTicket[]): string[] {
  const parts = new Map<string, TicketPart>();
  const decisions = new Map<string, string>();
  for (const { context } of picked) {
    for (const p of context.parts) parts.set(p.subject, p);
    for (const [uid, line] of Object.entries(context.decisions)) decisions.set(uid, line);
  }
  const lines = ['Context from the AppMap map (.map/). AppMap found these from the ticket text. Look for other parts too.'];
  if (parts.size === 0) lines.push('No part matched the ticket text. Run `map pack` and find the parts it touches.');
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

// Shared by both templates, so one ticket and many tickets follow the same rules.
const COMMON_RULES = [
  'Before you change code, run `map pack <id>` for each part above and for each other part you find. Before you change files, run `map check <file>...`. REFUSE: do not change those files. ASK: do not wait. Do not change those files. Record the question (rule 3) and continue with the other work.',
  'Do not contradict an answered decision. If the ticket needs that, do not do that part. Record a new question with `supersedes: <old uid>` (rule 3).',
  'When you must make a call that a person owns, do not wait. Make your best call, continue, and record it: add a file in .map/decisions/ with the question, the options (also the ones you did not choose), and no answer. Set `proposed` to your call, with `by` your agent id from people in .map/appmap.yaml and `why`. A person owns the call when it contradicts a decision, touches money, deletes user data or shows it to new people, is in a critical part, or is on the always-ask list (`map pack`). Do not record small calls.',
  'Done means: the "Done when" of the ticket is true, new behavior has a test, all tests pass, CI is green, the app runs, and the map shows each feature that you added, changed or deprecated (`map validate` passes).',
  'In the pull request description, write what changed, how to test it, the proof bundle from `map proof <part>...` (attach screenshots with `gh pr create --attach`), and the decisions that you recorded, with the critical ones first. If proof is missing, say so and say why.',
  'Do not merge. The developer reviews each recorded decision, answers it (your call or another one, with a reason), and merges.',
];

const numbered = (rules: readonly string[]) => rules.map((r, i) => `${i + 1}. ${r}`);

function involvedLines(important: readonly PickedTicket[], all: number): string[] {
  if (important.length === 0) return [];
  const which = important.length === all ? 'all the tickets' : `these tickets only: ${important.map(p => `#${p.ticket.number}`).join(', ')}`;
  return [
    '',
    `The developer wants to be involved in ${which}. For ${important.length === all ? 'them' : 'these tickets'}:`,
    '1. Before you write code, write a short plan: the approach, the decisions that you expect to make, and the questions that you have. Then stop and wait for the developer to approve the plan.',
    '2. Before a call that a person owns (rule 3), or on ASK from `map check`, stop and ask the developer. Do not continue on your best call.',
    '3. Show progress early: after the first step that works, open a draft pull request with screenshots.',
    ...(important.length === all ? [] : ['For the other tickets, follow the rules above and do not wait.']),
  ];
}

/** One ticket gets template A; two or more get template B, stacked in the order given. */
export function buildTicketPrompt(repo: string, picked: readonly PickedTicket[], featureBranch = 'feature/tickets'): string {
  if (picked.length === 0) return '';
  const important = picked.filter(p => p.important);

  if (picked.length === 1) {
    const { ticket } = picked[0];
    return [
      `Complete ticket #${ticket.number} in ${repo}. Do not stop until the "Done when" of the ticket is true and CI is green.`,
      '',
      `Ticket #${ticket.number}: ${ticket.title}`,
      ticket.url,
      body(ticket),
      '',
      ...contextLines(picked),
      '',
      'Rules:',
      ...numbered([
        ...COMMON_RULES.slice(0, 3),
        `Work on a new branch from the default branch. Open one pull request that says "Closes #${ticket.number}".`,
        ...COMMON_RULES.slice(3),
      ]),
      ...involvedLines(important, 1),
    ].join('\n');
  }

  return [
    `Complete these ${picked.length} tickets in ${repo} as one piece of work. Do not stop until each ticket is done, each branch works, and CI is green on each pull request.`,
    '',
    'Tickets, in merge order:',
    ...picked.flatMap(({ ticket }, i) => ['', `${i + 1}. #${ticket.number}: ${ticket.title}`, ticket.url, body(ticket)]),
    '',
    ...contextLines(picked),
    '',
    'Rules for each ticket:',
    ...numbered([
      ...COMMON_RULES.slice(0, 3),
      'Make one branch for each ticket. Ticket 1 starts from the default branch. Each next ticket starts from the branch before it. Each branch must merge into the default branch alone, in the order above, and the app must work on each branch.',
      'Open one pull request for each ticket, to the default branch. Each says "Closes #N" and names the pull request that must merge first.',
      `Make the branch ${featureBranch} that merges all the ticket branches, and open a draft pull request for it. It is only for tests of all the tickets together, for example in a preview environment. Do not merge it.`,
      'If a change to one ticket has an effect on a later ticket, update the later branches so that they still work.',
      ...COMMON_RULES.slice(3, 5),
      'In the description of the feature pull request, write the tickets in order with links, how to test all of them together, and all the decisions that you recorded, with the critical ones first, each with a link to its ticket.',
      COMMON_RULES[5].replace('and merges.', 'and merges the ticket pull requests in order.'),
    ]),
    ...involvedLines(important, picked.length),
  ].join('\n');
}

/** The branch that merges all the tickets, e.g. `feature/tickets-38-39`. */
export const featureBranchFor = (picked: readonly PickedTicket[]) => `feature/tickets-${picked.map(p => p.ticket.number).join('-')}`;
