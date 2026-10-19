import { controlFor, controlLine, deciderLabel, decisionLine, featureScopes, flowFeatures, flowsOf, isPresent, moduleHas, reduceMapDecisions, subjectTitle, type AppMap } from '@appmap/core';
import { bodySection, type Ticket, type TicketContext, type TicketPart } from './ticket-prompt';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A whole-word, case-insensitive match. Ids such as `sign-in` match "sign-in", not "design-input". */
const mentions = (text: string, word: string) => word.length > 2 && new RegExp(`(^|[^\\w-])${escape(word)}($|[^\\w-])`, 'i').test(text);
/** Repo paths written in the ticket, e.g. `web/src/lib/auth.ts`. */
const filePaths = (text: string) => [...text.matchAll(/(?:^|[\s`'"(])((?:[\w.@[\]-]+\/)+[\w.@[\]-]+\.\w+)/g)].map(m => m[1].replace(/^\.\//, ''));

/** The parts in the "## Map parts" section of a groomed ticket (spec 5g, D-151-1) that the map has. */
export function groomedParts(map: AppMap, body: string): string[] {
  const ids = bodySection(body, /^map parts\b/i).section?.match(/\b(feature|surface|module|flow):[\w-]+/g) ?? [];
  const present = (id: string) => isPresent(map, id) || flowsOf(map).some(f => `flow:${f.id}` === id);
  return [...new Set(ids)].filter(present);
}

/**
 * The parts a ticket names. A groomed ticket has a "## Map parts" section (spec 5g, D-151-1): its `kind:id` ids that
 * the map has are the parts, and nothing is guessed. When none of them is in the map (renamed, deprecated, a typo),
 * AppMap guesses as for a ticket with no section: a feature or surface by `kind:id`, id or
 * title; a module by `module:id` or a file path in it. Module ids alone (web, core, docs) are common words, so they do
 * not count. This is a hint for the agent, not a limit: the prompt tells it to look for other parts.
 */
export function ticketParts(map: AppMap, ticket: Pick<Ticket, 'title' | 'body'>): string[] {
  const parts = groomedParts(map, ticket.body);
  if (parts.length) return parts;
  const text = `${ticket.title}\n${ticket.body}`;
  // `feature:map-pack` names `map-pack` as a whole word, so `kind:id` needs no test of its own.
  const named = (id: string, title: string) => mentions(text, id) || mentions(text, title);
  const paths = filePaths(text);
  const features = map.features.map(f => f.data).filter(f => !f.deprecated && named(f.id, f.title));
  const surfaces = map.surfaces.map(s => s.data).filter(s => !s.deprecated && named(s.id, s.title));
  const modules = map.modules.map(z => z.data).filter(z => mentions(text, `module:${z.id}`) || paths.some(p => moduleHas(z, p)));
  return [
    ...features.map(f => `feature:${f.id}`),
    // A surface named only through one of its features adds nothing.
    ...surfaces.filter(s => !features.some(f => f.surface === s.id)).map(s => `surface:${s.id}`),
    ...modules.filter(z => !features.some(f => f.modules?.includes(z.id))).map(z => `module:${z.id}`),
  ];
}

/**
 * The scopes whose decisions apply to a part: a feature's own, its surface's, its modules', and its flows' and roles'
 * (D-38); a flow's and its steps'; a module's and its features'; a surface's own.
 */
function relatedScopes(map: AppMap, subject: string): Set<string> {
  const [kind, id] = subject.split(':', 2);
  if (kind === 'feature') {
    const feature = map.features.find(f => f.data.id === id)?.data;
    return feature ? featureScopes(map, feature) : new Set([subject]);
  }
  if (kind === 'flow') {
    const flow = map.flows.find(f => f.data.id === id)?.data;
    return new Set([subject, ...(flow ? flowFeatures(map, flow).map(s => `feature:${s.feature.id}`) : [])]);
  }
  if (kind === 'module') return new Set([subject, ...map.features.filter(f => f.data.modules?.includes(id) && !f.data.deprecated).map(f => `feature:${f.data.id}`)]);
  return new Set([subject]);
}

export function ticketContext(map: AppMap, ticket: Pick<Ticket, 'title' | 'body'>): TicketContext {
  const parts: TicketPart[] = [];
  const decisions: Record<string, string> = {};
  const current = reduceMapDecisions(map).current;
  for (const subject of ticketParts(map, ticket)) {
    const title = subjectTitle(map, subject);
    const control = controlFor(map, subject);
    // The core line says "stop and ask" for a stakeholder part; the prompt's rule 2 replaces it.
    const line = control.decides === 'stakeholder' ? `Critical. ${deciderLabel(map, 'stakeholder')} decides. Follow rule 2 for ASK.` : controlLine(map, control);
    parts.push({ subject, title, control: line, critical: control.critical });
    const related = relatedScopes(map, subject);
    for (const d of current) if (d.scope === 'global' || related.has(d.scope)) decisions[d.uid] = decisionLine(map, d);
  }
  return { parts, decisions };
}
