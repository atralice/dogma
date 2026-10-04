import { controlFor, controlLine, deciderLabel, decisionLine, pack, zoneHas, type AppMap, type EffectiveControl } from '@appmap/core';
import type { Ticket, TicketContext, TicketPart } from './ticket-prompt';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A whole-word, case-insensitive match. Ids such as `sign-in` match "sign-in", not "design-input". */
const mentions = (text: string, word: string) => word.length > 2 && new RegExp(`(^|[^\\w-])${escape(word)}($|[^\\w-])`, 'i').test(text);
/** Repo paths written in the ticket, e.g. `web/src/lib/auth.ts`. */
const filePaths = (text: string) => [...text.matchAll(/(?:^|[\s`'"(])((?:[\w.@[\]-]+\/)+[\w.@[\]-]+\.\w+)/g)].map(m => m[1].replace(/^\.\//, ''));

/**
 * The parts a ticket names: a feature or surface by `kind:id`, id or title; a zone by `zone:id` or a file path
 * in it. Zone ids alone (web, core, docs) are common words, so they do not count. This is a hint for the
 * agent, not a limit: the prompt tells it to look for other parts.
 */
export function ticketParts(map: AppMap, ticket: Pick<Ticket, 'title' | 'body'>): string[] {
  const text = `${ticket.title}\n${ticket.body}`;
  // `feature:map-pack` names `map-pack` as a whole word, so `kind:id` needs no test of its own.
  const named = (id: string, title: string) => mentions(text, id) || mentions(text, title);
  const paths = filePaths(text);
  const features = map.features.map(f => f.data).filter(f => !f.deprecated && named(f.id, f.title));
  const surfaces = map.surfaces.map(s => s.data).filter(s => !s.deprecated && named(s.id, s.title));
  const zones = map.zones.map(z => z.data).filter(z => mentions(text, `zone:${z.id}`) || paths.some(p => zoneHas(z, p)));
  return [
    ...features.map(f => `feature:${f.id}`),
    // A surface named only through one of its features adds nothing.
    ...surfaces.filter(s => !features.some(f => f.surface === s.id)).map(s => `surface:${s.id}`),
    ...zones.filter(z => !features.some(f => f.zones?.includes(z.id))).map(z => `zone:${z.id}`),
  ];
}

/**
 * The control of a part, for the ticket prompt. The core line says "stop and ask" for a part the stakeholder
 * decides; the prompt replaces that with its own rule (edit it last, the permission prompt is the approval).
 */
const partControl = (map: AppMap, control: EffectiveControl) =>
  control.decides === 'stakeholder' ? `Critical. ${deciderLabel(map, 'stakeholder')} decides. Follow rule 2 for ASK.` : controlLine(map, control);

export function ticketContext(map: AppMap, ticket: Pick<Ticket, 'title' | 'body'>): TicketContext {
  const parts: TicketPart[] = [];
  const decisions: Record<string, string> = {};
  for (const subject of ticketParts(map, ticket)) {
    const p = pack(map, subject);
    const title = p.type === 'feature' ? p.feature.title : p.type === 'surface' ? p.surface.title : p.type === 'zone' ? p.zone.title : p.flow.title;
    const control = controlFor(map, subject);
    parts.push({ subject, title, control: partControl(map, control), critical: control.critical });
    // A surface pack holds the decisions of all its features: keep only its own and the global ones.
    for (const d of p.decisions) if (p.type !== 'surface' || d.scope === subject || d.scope === 'global') decisions[d.uid] = decisionLine(map, d);
  }
  return { parts, decisions };
}
