// The local view of the blueprint in map dev (D-78, D-82): the Decisions page, the Plans page, and the answer that a person
// gives there. It reads the blueprint and the pull requests on each load, and stores nothing.
import { execFile, execFileSync } from 'child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { promisify } from 'util';
import yaml from 'js-yaml';
import {
  answerOptions, assigneeFor, compareDecisionIds, personByGithub, personName, reduceMapDecisions, waitsForAnswer,
  type AppMap, type Decision,
} from '@appmap/core';
import { blueprintFolder, saveBlueprint } from './blueprint.js';
import { blueprintRev } from './git-fs.js';

const run = promisify(execFile);
const tryGit = (cwd: string, ...args: string[]): string | null => {
  try {
    return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
};

/** True when the blueprint folder is a checkout of the blueprint branch: only then can the view write an answer. */
export function blueprintCheckout(root: string): string | null {
  const folder = blueprintFolder(root);
  return folder && existsSync(join(folder, '.git')) && tryGit(folder, 'symbolic-ref', '--short', 'HEAD')?.trim() === 'blueprint' ? folder : null;
}

/** The plan files, from the same place as the decisions: the blueprint folder, else the blueprint branch. */
export function planFiles(root: string): Array<{ name: string; text: string }> {
  const md = (n: string) => n.endsWith('.md') && n !== 'README.md';
  const folder = blueprintCheckout(root);
  if (folder) {
    const dir = join(folder, 'plans');
    if (!existsSync(dir)) return [];
    return readdirSync(dir).filter(md).sort().map(n => ({ name: n.slice(0, -3), text: readFileSync(join(dir, n), 'utf8') }));
  }
  const at = blueprintRev(root);
  const names = at ? tryGit(root, 'ls-tree', '--name-only', `${at.rev}:plans`) : null;
  if (!at || !names) return [];
  return names.split('\n').filter(md).sort().map(n => ({ name: n.slice(0, -3), text: tryGit(root, 'show', `${at.rev}:plans/${n}`) ?? '' }));
}

export interface PlanPull { number: number; state: 'open' | 'merged' | 'closed'; url: string; title: string }
export type PlanStatus = 'not started' | 'in work' | 'shipped' | 'abandoned' | 'unknown';

/**
 * The plan of each pull request: the line `Plan: <file name>` in its description. The name may end in .md.
 */
export function pullsByPlan(pulls: Array<PlanPull & { body?: string | null }>): Map<string, PlanPull[]> {
  const out = new Map<string, PlanPull[]>();
  for (const { body, ...pr } of pulls) {
    for (const m of (body ?? '').matchAll(/^Plan:\s*`?([\w.-]+?)(?:\.md)?`?\s*$/gim)) {
      const list = out.get(m[1]) ?? [];
      if (!list.some(p => p.number === pr.number)) list.push(pr);
      out.set(m[1], list);
    }
  }
  return out;
}

/**
 * The status of a plan (D-85). Only "Abandoned" is written by hand, and it wins. A pull request that closed with no merge
 * does not count (D-87). With no pull request state (gh failed), the status is unknown, not "not started".
 */
export function planStatus(abandoned: boolean, pulls: PlanPull[] | null): PlanStatus {
  if (abandoned) return 'abandoned';
  if (!pulls) return 'unknown';
  const live = pulls.filter(p => p.state !== 'closed');
  if (live.length === 0) return 'not started';
  return live.some(p => p.state === 'open') ? 'in work' : 'shipped';
}

/** The decision ids in a text, as whole words: D-14 does not match inside D-145-4. */
export function decisionIds(text: string): string[] {
  return [...new Set([...text.matchAll(/(?<![\w-])D-(?:[A-Z]+-)?\d+(?:-\d+)?(?![\w-])/g)].map(m => m[0]))];
}

/** One plan file: number and title from the first heading, the plan that it needs, the abandon reason, its decisions. */
export function parsePlan(name: string, text: string) {
  const heading = text.match(/^#\s+(.+)$/m)?.[1].trim() ?? name;
  const numbered = heading.match(/^Plan\s+(\d+)\s*:\s*(.+)$/i);
  return {
    name,
    number: numbered?.[1] ?? name.match(/^(\d+)-/)?.[1] ?? '',
    title: numbered?.[2] ?? heading,
    dependsOn: text.match(/Depends on\**\s*:\**\s*(.+)$/im)?.[1].trim() ?? '',
    abandoned: text.match(/^Abandoned:\s*(.+)$/m)?.[1].trim() ?? null,
    decisions: decisionIds(text),
  };
}

/** The pull requests of the repo that name a plan, through gh. Null when gh fails: then each status is unknown. */
export async function planPulls(app: string): Promise<Map<string, PlanPull[]> | null> {
  try {
    const { stdout } = await run('gh', ['pr', 'list', '--state', 'all', '--limit', '500', '--search', '"Plan:" in:body', '--json', 'number,state,url,title,body'], { cwd: app });
    const rows = JSON.parse(stdout) as Array<{ number: number; state: string; url: string; title: string; body: string }>;
    return pullsByPlan(rows.map(r => ({ ...r, state: r.state === 'MERGED' ? 'merged' : r.state === 'OPEN' ? 'open' : 'closed' })));
  } catch {
    return null;
  }
}

/** The person who answers in this view: the gh login, found in the people of the map (D-86). An agent never answers. */
const logins = new Map<string, Promise<string | null>>();
export async function viewer(map: AppMap, app: string): Promise<{ login: string | null; person: { id: string; name: string } | null }> {
  // One gh call for each server: the login does not change while it runs.
  if (!logins.has(app)) logins.set(app, run('gh', ['api', 'user', '--jq', '.login'], { cwd: app }).then(r => r.stdout.trim() || null, () => null));
  const login = await logins.get(app)!;
  const p = personByGithub(map, login ?? undefined);
  return { login, person: p && !p.agent ? { id: p.id, name: p.name } : null };
}

const card = (map: AppMap, d: Decision, plans: Map<string, string[]>) => ({
  uid: d.uid,
  id: d.id,
  title: d.title,
  instructions: d.question.instructions,
  scope: d.scope,
  options: answerOptions(d).map(o => ({ value: String(o.value), label: o.label, card: d.options?.[String(o.value)] ?? null })),
  refused: (d.refused ?? []).map(r => String(r.value)),
  proposed: d.proposed ? { value: String(d.proposed.value), by: personName(map, d.proposed.by), why: d.proposed.why ?? '' } : null,
  answer: d.answer ? { value: String(d.answer.value), by: personName(map, d.answer.by), at: d.answer.at, said: d.answer.said?.text ?? d.answer.why ?? '' } : null,
  waits: waitsForAnswer(d),
  decider: personName(map, assigneeFor(map, d)),
  verify: d.verify ?? '',
  plans: plans.get(d.id) ?? [],
});

/** What the Decisions page reads: the proposals that wait for an answer first, then the answered decisions. */
export function decisionsData(map: AppMap, root: string) {
  const plans = new Map<string, string[]>();
  for (const f of planFiles(root)) for (const id of decisionIds(f.text)) plans.set(id, [...(plans.get(id) ?? []), f.name]);
  const log = reduceMapDecisions(map);
  const current = log.current.filter(d => !log.supersededBy.has(d.uid));
  const open = current.filter(d => !d.answer).sort((a, b) => Number(waitsForAnswer(b)) - Number(waitsForAnswer(a)));
  const answered = map.decisions.map(f => f.data).filter(d => d.answer)
    // The newest answer first. A date in YAML with no quotes loads as a Date: both forms read the same.
    .sort((a, b) => +new Date(String(b.answer!.at)) - +new Date(String(a.answer!.at)) || compareDecisionIds(b.id, a.id));
  return {
    name: map.config.name,
    writable: !!blueprintCheckout(root),
    open: open.map(d => card(map, d, plans)),
    answered: answered.map(d => ({ ...card(map, d, plans), superseded: log.supersededBy.has(d.uid) })),
  };
}

/** What the Plans page reads. `pulls` is null when gh failed. */
export function plansData(map: AppMap, root: string, pulls: Map<string, PlanPull[]> | null) {
  const byId = new Map(map.decisions.map(f => [f.data.id, f.data]));
  return planFiles(root).map(({ name, text }) => {
    const p = parsePlan(name, text);
    const prs = pulls ? (pulls.get(name) ?? []) : null;
    return {
      ...p,
      text,
      status: planStatus(!!p.abandoned, prs),
      pulls: prs ?? [],
      decisions: p.decisions.map(id => {
        const d = byId.get(id);
        return { id, title: d?.title ?? '', answer: d?.answer ? String(d.answer.value) : null, known: !!d };
      }),
    };
  });
}

export interface AnswerInput { uid: string; value: string; text: string; lang: string }

/**
 * The answer block for the end of a decision file. The rest of the file stays as it is: the view adds lines, and it
 * never writes the file again from a parse.
 */
export function answerBlock(d: Decision, input: AnswerInput, by: string, at: string): string {
  const option = answerOptions(d).find(o => String(o.value) === input.value);
  if (!option) throw new Error(`"${input.value}" is not an option of ${d.id}.`);
  if ((d.refused ?? []).some(r => String(r.value) === input.value)) throw new Error(`The option "${input.value}" of ${d.id} was refused.`);
  if (!input.text.trim()) throw new Error('Write your words: the answer keeps them.');
  const value = typeof option.value === 'number' ? option.value : input.value;
  return yaml.dump({ answer: { value, by, at, said: { lang: input.lang || 'en', text: input.text.trim() } } }, { lineWidth: -1 });
}

/**
 * Writes the answer of a person to one decision file in the blueprint folder, and pushes it at once (D-84). It reads the
 * file again first: an answer that is already there is never changed (an answer is not edited).
 */
export function writeAnswer(map: AppMap, root: string, input: AnswerInput, by: { id: string } | null, today: string): string {
  if (!by) throw new Error('Your GitHub login is not a person in the people of the map. Only a person answers.');
  const person = map.config.people?.find(p => p.id === by.id);
  if (!person || person.agent) throw new Error('Only a person answers. An agent only proposes.');
  const folder = blueprintCheckout(root);
  if (!folder) throw new Error('No blueprint folder here. Run map blueprint, then answer again.');
  const file = map.decisions.find(f => f.data.uid === input.uid);
  if (!file) throw new Error('No decision with that uid.');
  const path = join(folder, 'decisions', `${input.uid}.yaml`);
  if (!existsSync(path)) throw new Error(`The decision file is not in the blueprint folder: ${path}`);
  const text = readFileSync(path, 'utf8');
  const now = yaml.load(text) as Decision;
  if (now.answer) throw new Error(`${now.id} has an answer already. An answer is never changed: record a new decision with supersedes.`);
  const block = answerBlock(now, input, person.id, today);
  writeFileSync(path, `${text}${text.endsWith('\n') ? '' : '\n'}${block}`);
  try {
    return saveBlueprint(root, `Answer ${now.id}: ${input.value} (${person.name})`, [join('decisions', `${input.uid}.yaml`)]);
  } catch (e) {
    throw new Error(`The answer is in the blueprint folder, but it did not leave this computer: ${(e as Error).message} Run map blueprint save to send it.`);
  }
}
