// The measurement page (spec 5f): how agents and the developer work together. It shows data. It has no goal, no score,
// no ranking and no target, and it measures the work, never a person: nothing here is grouped by login.
// Plain data in, plain data out: the page, the local preview and the tests build it the same way.

export interface MeasureData {
  pulls: Array<{ number: number; state: string; createdAt: string; mergedAt: string | null; firstCommitAt: string | null; closes: number[]; headRef: string }>;
  reviews: Array<{ pr: number; state: string; actor: string | null; at: string }>;
  picks: Array<{ ticket: number; at: string; count: number | null; important: boolean | null }>;
  /** Step-ins: "I stepped in" clicks, and the plugin's permission and control-hook asks. */
  stepIns: Array<{ ticket: number | null; at: string }>;
  /** Plugin events, by session. Tokens and ms are totals so far in the session. */
  sessions: Array<{ session: string; kind: string; at: string; ticket: number | null; tokens: number | null; split?: Array<{ step?: string; model?: string; tokens: number }> | null }>;
  /** The first event AppMap recorded for the repo: when collecting started. */
  firstEventAt: string | null;
  /** Options that people refused, in the decisions on the default branch. */
  refusedOptions: number;
}

export const COLLECT_DAYS = 14;
export const WEEKS = 8;

const H = 3_600_000;
const hours = (a?: string | null, b?: string | null) => (a && b && Date.parse(b) >= Date.parse(a) ? (Date.parse(b) - Date.parse(a)) / H : null);
const day = (iso: string) => iso.slice(0, 10);
/** The Monday of the UTC week of `iso`. */
export function weekOf(iso: string): string {
  const d = new Date(`${day(iso)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
export function median(xs: ReadonlyArray<number | null>): number | null {
  const v = xs.filter((x): x is number => x !== null).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/** One ticket that a merged pull request closed, with the times of its clock. */
export interface MergedTicket {
  ticket: number;
  pr: number;
  pickedAt: string | null;
  firstCommitAt: string | null;
  openedAt: string;
  firstReviewAt: string | null;
  mergedAt: string;
  run: { size: number; important: boolean } | null;
}

/**
 * Ticket to merge (spec 5f). The clock starts at the pick. Waiting to start: pick to the first commit. Agent working:
 * the first commit to the pull request. Waiting for review: the pull request to its first review by a person (a
 * bot's review, such as AppMap posting an answer, does not count). The author counts: agents often open pull requests
 * with the developer's own GitHub login, and the developer then reviews them. Reviewing: the first review to the merge. PR open to merge is shown too.
 */
export function mergedTickets(data: MeasureData): MergedTicket[] {
  const firstReview = new Map<number, string>();
  for (const r of data.reviews) {
    if (!r.actor || r.actor.endsWith('[bot]')) continue;
    const prev = firstReview.get(r.pr);
    if (!prev || r.at < prev) firstReview.set(r.pr, r.at);
  }
  const out: MergedTicket[] = [];
  for (const p of data.pulls) {
    if (p.state !== 'merged' || !p.mergedAt) continue;
    for (const ticket of p.closes) {
      // The last pick of the ticket before the work started (or before the merge, when there is no commit time).
      const until = p.firstCommitAt ?? p.mergedAt;
      const pick = data.picks.filter((x) => x.ticket === ticket && x.at <= until).sort((a, b) => b.at.localeCompare(a.at))[0];
      out.push({
        ticket,
        pr: p.number,
        pickedAt: pick?.at ?? null,
        firstCommitAt: p.firstCommitAt,
        openedAt: p.createdAt,
        firstReviewAt: firstReview.get(p.number) ?? null,
        mergedAt: p.mergedAt,
        run: pick ? { size: pick.count ?? 1, important: !!pick.important } : null,
      });
    }
  }
  return out;
}

export interface Split {
  waitingToStart: number | null;
  agentWorking: number | null;
  waitingForReview: number | null;
  reviewing: number | null;
  /** Pick to merge. */
  total: number | null;
  prOpenToMerge: number | null;
}

/** Median hours of each part of the clock. */
export function split(tickets: readonly MergedTicket[]): Split {
  return {
    waitingToStart: median(tickets.map((t) => hours(t.pickedAt, t.firstCommitAt))),
    agentWorking: median(tickets.map((t) => hours(t.firstCommitAt, t.openedAt))),
    waitingForReview: median(tickets.map((t) => hours(t.openedAt, t.firstReviewAt))),
    reviewing: median(tickets.map((t) => hours(t.firstReviewAt, t.mergedAt))),
    total: median(tickets.map((t) => hours(t.pickedAt, t.mergedAt))),
    prOpenToMerge: median(tickets.map((t) => hours(t.openedAt, t.mergedAt))),
  };
}

export interface Week {
  week: string;
  /** Tickets merged. */
  throughput: number;
  ticketToMerge: Split;
  stepInsPerTicket: number | null;
  rework: { changesRequested: number; reverts: number };
  /** Merged pull requests with no change requested, as a share. */
  firstPassRate: number | null;
  tokensPerMergedChange: number | null;
}

export interface DayPoint {
  at: string;
  value: number;
}

export interface Measurement {
  /** Set while there is less than two weeks of data: the page then shows no numbers. */
  collecting: { days: number; needed: number } | null;
  parallel: { agents: DayPoint[]; mergedTickets: DayPoint[]; waitingHours: DayPoint[] };
  weeks: Week[];
  byKind: Array<{ kind: string; tickets: number; ticketToMerge: number | null }>;
  /** New tokens by workflow step (`map step`, #107). Empty until sessions mark their steps. */
  bySteps: Array<{ step: string; tokens: number; sessions: number }>;
  /** New tokens by model, with the outcome: of the tickets it worked on, how many merged (#107). */
  byModel: Array<{ model: string; tokens: number; tickets: number; merged: number }>;
  refusedOptions: number;
}

/**
 * Usage by step and by model (#107), from the last split of each session (a split is a total so far). A session that
 * marked no step counts under "no step". The outcome of a model is the tickets of its sessions that merged.
 */
export function stepsAndModels(sessions: MeasureData['sessions'], merged: ReadonlySet<number>): Pick<Measurement, 'bySteps' | 'byModel'> {
  const last = new Map<string, { ticket: number | null; split: NonNullable<MeasureData['sessions'][number]['split']> }>();
  for (const e of [...sessions].sort((a, b) => a.at.localeCompare(b.at))) if (e.split?.length) last.set(e.session, { ticket: e.ticket, split: e.split });
  const steps = new Map<string, { tokens: number; sessions: Set<string> }>();
  const models = new Map<string, { tokens: number; tickets: Set<number> }>();
  for (const [session, { ticket, split }] of last) {
    for (const s of split) {
      const st = steps.get(s.step ?? 'no step') ?? steps.set(s.step ?? 'no step', { tokens: 0, sessions: new Set() }).get(s.step ?? 'no step')!;
      st.tokens += s.tokens;
      st.sessions.add(session);
      if (!s.model) continue;
      const m = models.get(s.model) ?? models.set(s.model, { tokens: 0, tickets: new Set() }).get(s.model)!;
      m.tokens += s.tokens;
      if (ticket !== null) m.tickets.add(ticket);
    }
  }
  return {
    // Steps in the order they were first used; tokens before any step last.
    bySteps: [...steps].map(([step, v]) => ({ step, tokens: v.tokens, sessions: v.sessions.size })).sort((a, b) => Number(a.step === 'no step') - Number(b.step === 'no step')),
    byModel: [...models].map(([model, v]) => ({ model, tokens: v.tokens, tickets: v.tickets.size, merged: [...v.tickets].filter((t) => merged.has(t)).length })).sort((a, b) => b.tokens - a.tokens),
  };
}

/** The most agent sessions that ran at the same time on each day. A session runs from its start to its end or last event. */
export function agentsPerDay(sessions: MeasureData['sessions']): DayPoint[] {
  const spans = new Map<string, { start: string | null; end: string }>();
  for (const e of [...sessions].sort((a, b) => a.at.localeCompare(b.at))) {
    const s = spans.get(e.session) ?? { start: null, end: e.at };
    if (e.kind === 'session-start' && !s.start) s.start = e.at;
    s.end = e.at;
    spans.set(e.session, s);
  }
  const edges: Array<[string, number]> = [];
  for (const s of spans.values()) {
    if (!s.start) continue;
    edges.push([s.start, 1], [s.end, -1]);
  }
  edges.sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1]);
  const max = new Map<string, number>();
  let running = 0;
  for (const [at, d] of edges) {
    running += d;
    max.set(day(at), Math.max(max.get(day(at)) ?? 0, running + (d < 0 ? 1 : 0)));
  }
  return [...max].sort().map(([d, value]) => ({ at: `${d}T00:00:00Z`, value }));
}

/** Tokens of each ticket: for each session, its last total, added up by the ticket of its branch. */
function tokensByTicket(sessions: MeasureData['sessions']): Map<number, number> {
  const last = new Map<string, { ticket: number | null; tokens: number }>();
  for (const e of [...sessions].sort((a, b) => a.at.localeCompare(b.at))) {
    if (e.tokens !== null) last.set(e.session, { ticket: e.ticket, tokens: e.tokens });
  }
  const out = new Map<number, number>();
  for (const { ticket, tokens } of last.values()) if (ticket !== null) out.set(ticket, (out.get(ticket) ?? 0) + tokens);
  return out;
}

export function buildMeasurement(data: MeasureData, now: Date = new Date()): Measurement {
  const days = data.firstEventAt ? Math.floor((now.getTime() - Date.parse(data.firstEventAt)) / (24 * H)) : 0;
  const collecting = days < COLLECT_DAYS ? { days, needed: COLLECT_DAYS } : null;
  const tickets = mergedTickets(data);
  const tokens = tokensByTicket(data.sessions);

  // The last WEEKS weeks, oldest first, the current week last.
  const thisWeek = weekOf(now.toISOString());
  const weekList = Array.from({ length: WEEKS }, (_, i) => {
    const d = new Date(`${thisWeek}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 7 * (WEEKS - 1 - i));
    return d.toISOString().slice(0, 10);
  });
  const changesRequested = data.reviews.filter((r) => r.state === 'changes_requested');
  const merged = data.pulls.filter((p) => p.state === 'merged' && p.mergedAt);
  const weeks: Week[] = weekList.map((week) => {
    const inWeek = tickets.filter((t) => weekOf(t.mergedAt) === week);
    const prs = merged.filter((p) => weekOf(p.mergedAt!) === week);
    const ids = new Set(inWeek.map((t) => t.ticket));
    const stepIns = data.stepIns.filter((s) => s.ticket !== null && ids.has(s.ticket)).length;
    const withTokens = [...ids].filter((t) => tokens.has(t));
    const sentBack = new Set(changesRequested.map((r) => r.pr));
    return {
      week,
      throughput: inWeek.length,
      ticketToMerge: split(inWeek),
      stepInsPerTicket: inWeek.length ? stepIns / inWeek.length : null,
      rework: {
        changesRequested: changesRequested.filter((r) => weekOf(r.at) === week).length,
        // A revert made with GitHub's Revert button has a branch named revert-<n>-<branch>.
        reverts: prs.filter((p) => /^revert-\d+-/.test(p.headRef)).length,
      },
      firstPassRate: prs.length ? prs.filter((p) => !sentBack.has(p.number)).length / prs.length : null,
      tokensPerMergedChange: withTokens.length ? withTokens.reduce((n, t) => n + tokens.get(t)!, 0) / withTokens.length : null,
    };
  });

  const recent = (iso: string) => iso >= weekList[0];
  const perDay = (xs: string[]) => {
    const m = new Map<string, number>();
    for (const x of xs) m.set(day(x), (m.get(day(x)) ?? 0) + 1);
    return [...m].sort().map(([d, value]) => ({ at: `${d}T00:00:00Z`, value }));
  };
  const firstReviewOf = new Map(tickets.map((t) => [t.pr, t]));
  const waiting = new Map<string, number[]>();
  for (const t of firstReviewOf.values()) {
    const h = hours(t.openedAt, t.firstReviewAt);
    if (h === null || !recent(t.firstReviewAt!)) continue;
    waiting.set(day(t.firstReviewAt!), [...(waiting.get(day(t.firstReviewAt!)) ?? []), h]);
  }

  const kind = (name: string, pick: (t: MergedTicket) => boolean) => {
    const list = tickets.filter((t) => t.run && pick(t));
    return { kind: name, tickets: list.length, ticketToMerge: split(list).total };
  };
  return {
    collecting,
    parallel: {
      agents: agentsPerDay(data.sessions.filter((s) => recent(s.at))),
      mergedTickets: perDay(tickets.map((t) => t.mergedAt).filter(recent)),
      waitingHours: [...waiting].sort().map(([d, hs]) => ({ at: `${d}T00:00:00Z`, value: Math.round(median(hs)! * 10) / 10 })),
    },
    weeks,
    byKind: [
      kind('Single-ticket runs', (t) => t.run!.size === 1),
      kind('Multi-ticket runs', (t) => t.run!.size > 1),
      kind('Important tickets', (t) => t.run!.important),
      kind('Normal tickets', (t) => !t.run!.important),
    ],
    ...stepsAndModels(data.sessions, new Set(tickets.map((t) => t.ticket))),
    refusedOptions: data.refusedOptions,
  };
}
