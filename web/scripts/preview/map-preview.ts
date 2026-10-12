// Local, interactive preview of the Map page for a repo on disk, with no GitHub sign-in.
// Usage: npm run preview:map --workspace=@appmap/web [-- [/path/to/repo] [--branch=<name>]]   (default: this repo, files on disk)
// With --branch, the pages show that git branch's map, its difference from the default branch, and its pull request (through `gh`).
// With --sync[=N], it runs the GitHub sync on the N newest pull requests (default 30) and the recent commits (rebuild window),
// through `gh`, into an in-process Postgres (PGlite), and the pages show what the database gives them.
// Writes web/.preview/r/<owner>/<repo>/{,map,implementation,decisions,tickets,control,control/e2e,overseer,f/<id>,fl/<id>,ro/<id>,{f,s,m,fl}/<id>/e2e}/index.html at the app's own paths, so the
// header links work. Serve web/.preview (launch config map-preview) and open http://localhost:5180.
// With --example, the root address keeps the map it opens (scripts/preview/examples.ts draws the app map examples).
import { build } from 'esbuild';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { flowsOf, loadMap, personByGithub, promptsOf, workflowLines, type VirtualFS } from '@appmap/core';
import { execFileSync } from 'child_process';
import { buildMapGraphs } from '@/lib/map-graph';
import { buildAppMapView } from '@/lib/app-map';
import { buildFlowView, buildRoleView, type FlowView, type RoleView } from '@/lib/flows';
import { buildControlView, buildDecisionsView, buildFeatureView, buildGlance, type FeatureView } from '@/lib/glance';
import { activityDays, ACTIVITY_WEEKS, buildGlanceHistory, HISTORY_POINTS, treeFS, type ActivityDay, type GlanceHistory, type MapSnapshot } from '@/lib/glance-history';
import { ticketContext } from '@/lib/ticket-context';
import { buildE2EDashboard, buildE2ETabView, type E2ETabView } from '@/lib/e2e-dashboard';
import { pullsByIssue, type Ticket, type TicketPull } from '@/lib/ticket-prompt';
import { formatPack, pack, validate } from '@appmap/core';
import { diffMaps } from '@/lib/map-diff';
import { orderBranches, summarizeChecks, summarizeReviews, type BranchView } from '@/lib/branch-view';
import type { Db } from '@/lib/db/db';
import { migrate } from '@/lib/db/migrations';
import { syncRepo, COMMIT_WINDOW_DAYS } from '@/lib/db/rebuild';
import { featureChanges, type FeatureChanges } from '@/lib/db/feature-changes';
import { inboxOf, openPulls as readOpenPulls, type OpenPull } from '@/lib/open-pulls';
import { repoId } from '@/lib/db/db';
import { buildBranchInbox, type BranchDecisions } from '@/lib/branch-inbox';
import { buildWaitingStrip, type OpenPullState, type WaitingStripView } from '@/lib/waiting';
import { buildNeedsYou, buildWhatChanged, changeTextQuery, parseChangeTexts, stakeholderNeedsYou, type ChangeText } from '@/lib/dashboard';
import { buildOverseerView } from '@/lib/overseer';
import { changesSince } from '@/lib/db/sync';
import { importedNames } from '@/lib/db/secret-names';
import { namesDrift } from '@/lib/env-drift';
import { loadMeasureData } from '@/lib/db/measure-data';
import { buildMeasurement } from '@/lib/measurement';
import { ghReader } from './gh-reader';

const webDir = resolve(__dirname, '..', '..');
const projectRoot = resolve(webDir, '..');
const args = process.argv.slice(2);
const target = resolve(args.find((a) => !a.startsWith('--')) ?? projectRoot);
const branchArg = args.find((a) => a.startsWith('--branch='))?.slice('--branch='.length);
const syncArg = args.find((a) => a === '--sync' || a.startsWith('--sync='));
const syncLimit = syncArg?.includes('=') ? Number(syncArg.split('=')[1]) : 30;
const outDir = join(webDir, '.preview');

const diskFS: VirtualFS = {
  async readFile(path) {
    return existsSync(path) ? readFileSync(path, 'utf-8') : null;
  },
  async exists(path) {
    return existsSync(path);
  },
  async readDir(path) {
    return existsSync(path) ? readdirSync(path) : [];
  },
};

/** The Repo Glance trend from the local git history of `.map/` on `ref`, as the app reads it from GitHub. Null outside git. */
async function localHistory(map: Awaited<ReturnType<typeof loadMap>>, ref: string): Promise<GlanceHistory | null> {
  const gitBig = (...args: string[]) => execFileSync('git', ['-C', target, ...args], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 });
  try {
    const commits = gitBig('log', `-n${HISTORY_POINTS}`, '--format=%H%x09%cI', ref, '--', '.map').trim().split('\n').filter(Boolean);
    const snapshots: MapSnapshot[] = [];
    for (const line of commits) {
      const [sha, at] = line.split('\t');
      const paths = gitBig('ls-tree', '-r', '--name-only', sha, '--', '.map').trim().split('\n').filter(Boolean);
      snapshots.push({ sha, at, map: await loadMap(treeFS(paths, async path => gitBig('show', `${sha}:${path}`)), '.map') });
    }
    // The shown map is the current point: the map on disk (with uncommitted changes), or the branch's map.
    return buildGlanceHistory(snapshots, { sha: ref === 'HEAD' ? 'working-tree' : ref, at: new Date().toISOString(), map });
  } catch {
    return null;
  }
}

/** Commits per day on `ref` for the activity calendar, from local git. Null outside git. */
function localActivity(ref: string): ActivityDay[] | null {
  try {
    const dates = execFileSync('git', ['-C', target, 'log', `--since=${ACTIVITY_WEEKS} weeks ago`, '--format=%cI', ref], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 });
    return activityDays(dates.trim().split('\n').filter(Boolean), new Date());
  } catch {
    return null;
  }
}

const git = (...a: string[]) => execFileSync('git', ['-C', target, ...a], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] });
const gh = (...a: string[]) => JSON.parse(execFileSync('gh', a, { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }));

/** The files of one git ref, as GitHubFS reads one commit. */
const gitFS = (ref: string): VirtualFS => ({
  async readFile(path) {
    try { return git('show', `${ref}:${path}`); } catch { return null; }
  },
  async exists(path) {
    try { git('cat-file', '-e', `${ref}:${path}`); return true; } catch { return false; }
  },
  async readDir(path) {
    try { return git('ls-tree', '--name-only', `${ref}:${path}`).split('\n').filter(Boolean); } catch { return []; }
  },
});

/** The branch picker and branch bar data, from git and `gh`, as the app reads them from the GitHub API. */
async function branchView(branch: string, map: Awaited<ReturnType<typeof loadMap>>, repoSlug: string): Promise<BranchView> {
  let defaultBranch = 'main';
  try { defaultBranch = git('symbolic-ref', '--short', 'refs/remotes/origin/HEAD').trim().replace(/^origin\//, ''); } catch {}
  const names = git('branch', '--format=%(refname:short)').split('\n').filter(Boolean);
  let pulls: Array<{ number: number; title: string; url: string; head: string }> = [];
  try {
    pulls = gh('pr', 'list', '--repo', repoSlug, '--state', 'open', '--json', 'number,title,url,headRefName').map((p: any) => ({ number: p.number, title: p.title, url: p.url, head: p.headRefName }));
  } catch {}
  const view: BranchView = { current: branch, defaultBranch, branches: orderBranches([defaultBranch, branch, ...names], pulls, defaultBranch) };
  if (branch === defaultBranch) return view;
  const baseRef = (() => { try { git('rev-parse', '--verify', `origin/${defaultBranch}`); return `origin/${defaultBranch}`; } catch { return defaultBranch; } })();
  view.diff = diffMaps(await loadMap(gitFS(baseRef), '.map'), map);
  const open = pulls.find((p) => p.head === branch);
  if (open) {
    try {
      const pr = gh('pr', 'view', String(open.number), '--repo', repoSlug, '--json', 'isDraft,statusCheckRollup,latestReviews');
      view.pull = {
        number: open.number, title: open.title, url: open.url, draft: pr.isDraft,
        // Commit statuses have a state, not a status: a pending one is not completed.
        checks: summarizeChecks(pr.statusCheckRollup.map((c: any) => c.state ? { status: c.state === 'PENDING' ? 'queued' : 'completed', conclusion: c.state === 'SUCCESS' ? 'success' : 'failure' } : { status: String(c.status).toLowerCase(), conclusion: c.conclusion ? String(c.conclusion).toLowerCase() : null })),
        reviews: summarizeReviews(pr.latestReviews.map((r: any) => ({ user: r.author, state: r.state }))),
      };
    } catch {}
  }
  return view;
}

async function main() {
  const map = branchArg ? await loadMap(gitFS(branchArg), '.map') : await loadMap(diskFS, join(target, '.map'));
  const fatal = map.errors.filter((e) => e.fatal);
  if (fatal.length) throw new Error(`Can't load ${target}/.map: ${fatal.map((e) => `${e.file}: ${e.error}`).join('; ')}`);
  const [owner, repo] = (map.config.github ?? `local/${map.config.name}`).split('/');

  mkdirSync(outDir, { recursive: true });
  await build({
    entryPoints: [join(__dirname, 'client.tsx')],
    outfile: join(outDir, 'preview.js'),
    bundle: true,
    platform: 'browser',
    format: 'iife',
    jsx: 'automatic',
    // The server action reads the pack from the page data.
    plugins: [{ name: 'preview-actions', setup: (b) => b.onResolve({ filter: /^@\/lib\/actions$/ }, () => ({ path: join(webDir, 'scripts/preview/actions.ts') })) }],
    alias: {
      'next/link': join(webDir, 'scripts/screenshots/stubs/link.tsx'),
      'next/navigation': join(webDir, 'scripts/screenshots/stubs/navigation.ts'),
      '@': join(webDir, 'src'),
    },
    define: { 'process.env.NODE_ENV': '"development"', 'process.platform': '"browser"' },
    loader: { '.css': 'empty' },
    logLevel: 'warning',
  });

  // The preview has no sign-in: act as the local git user's GitHub login when `gh` knows it.
  let login: string | undefined;
  try {
    login = execFileSync('gh', ['api', 'user', '--jq', '.login'], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {}
  const person = personByGithub(map, login);
  const actor = person ? { personId: person.id, name: person.name, login } : login ? { name: login, login } : null;
  // Open issues through `gh`, as the Tickets page reads them through the GitHub API. None without `gh`.
  let tickets: Ticket[] | null = null;
  // A map with no GitHub repo (an example) has no issues or pull requests to read.
  if (map.config.github) try {
    const issues = JSON.parse(
      execFileSync('gh', ['issue', 'list', '--repo', `${owner}/${repo}`, '--state', 'open', '--limit', '100', '--json', 'number,title,url,body,labels,author,assignees,milestone'], {
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'ignore'],
      })
    );
    tickets = issues.map((i: any) => ({ number: i.number, title: i.title, url: i.url, body: i.body ?? '', labels: i.labels.map((l: { name: string }) => l.name),
      author: i.author?.login ?? '',
      assignees: i.assignees.map((a: { login: string }) => a.login),
      milestone: i.milestone?.title ?? null,
    }));
  } catch {}
  // Open pull requests through `gh`, keyed by the issue each one closes. `null` without `gh`.
  let pulls: Record<number, TicketPull> | null = null;
  if (map.config.github) try {
    const prs = JSON.parse(
      execFileSync('gh', ['pr', 'list', '--repo', `${owner}/${repo}`, '--state', 'open', '--limit', '100', '--json', 'number,url,isDraft,closingIssuesReferences'], {
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'ignore'],
      })
    );
    pulls = pullsByIssue(prs.map((p: any) => ({ ...p, closingIssuesReferences: { nodes: p.closingIssuesReferences } })));
  } catch {}
  // The E2E tests tab of each present feature, surface, module and flow, by path (`f/<id>/e2e`). Their overview pages need the
  // GitHub API or a server action, so the preview has only this tab.
  const ROUTE = { feature: 'f', surface: 's', module: 'm', flow: 'fl' } as const;
  const e2eTabs: Record<string, E2ETabView> = {};
  for (const [kind, items] of [['feature', map.features], ['surface', map.surfaces], ['module', map.modules], ['flow', map.flows]] as const) {
    for (const { data } of items) {
      const view = buildE2ETabView(map, `${kind}:${data.id}`);
      if (view) e2eTabs[`${ROUTE[kind]}/${view.id}/e2e`] = view;
    }
  }
  // Flow and role pages, and feature pages with the agent pack the server action would build.
  const flows: Record<string, FlowView> = {};
  for (const f of flowsOf(map)) flows[`fl/${f.id}`] = buildFlowView(map, f.id)!;
  const roles: Record<string, RoleView> = {};
  for (const a of map.config.audiences ?? []) roles[`ro/${a.id}`] = buildRoleView(map, a.id)!;
  const features: Record<string, FeatureView> = {};
  const packs: Record<string, { json: unknown; markdown: string }> = {};
  for (const { data } of map.features) {
    const view = buildFeatureView(map, data.id);
    if (!view) continue;
    features[`f/${data.id}`] = view;
    const result = pack(map, `feature:${data.id}`);
    packs[`feature:${data.id}`] = { json: result, markdown: formatPack(map, result) };
  }
  const db = syncArg ? await syncedDb(map, `${owner}/${repo}`) : null;
  // Open pull requests, read live through `gh` as the app reads them through the GitHub App (with --sync only).
  let open: OpenPull[] | null = null;
  if (syncArg) {
    try {
      open = await readOpenPulls(ghReader(`${owner}/${repo}`, (sha) => mapAtSha(sha, map), syncLimit), `${owner}/${repo}`);
    } catch {}
  }
  const changes: Record<string, FeatureChanges> = {};
  if (db) for (const [path, f] of Object.entries(features)) changes[path] = await featureChanges(db, `${owner}/${repo}`, { id: f.id, modules: f.modules.map((z) => z.id) }, open);
  let inbox: BranchDecisions[] | null = null;
  if (open) {
    const maps = new Map(open.map((p) => [p.headSha, p.map]));
    inbox = buildBranchInbox(`${owner}/${repo}`, inboxOf(open), (sha) => maps.get(sha), Object.fromEntries(open.flatMap((p) => (p.title ? [[p.number, p.title]] : []))));
  }
  // A map with no GitHub repo (an example, local/<name>) has nothing waiting on GitHub: no call that can only fail.
  const waiting = map.config.github ? await previewWaiting(map, owner, repo, login, open) : null;
  // Needs you and What changed. The preview has no last visit: What changed shows the first-visit window.
  const decisionsView = buildDecisionsView(map);
  let whatChanged = null;
  if (db) {
    const since = new Date(Date.now() - 7 * 86_400_000);
    const changes = (await changesSince(db, await repoId(db, `${owner}/${repo}`), since)).slice(0, 50);
    let texts: Record<string, ChangeText> = {};
    try {
      if (changes.length && map.config.github) texts = parseChangeTexts(changes, gh('api', 'graphql', '-f', `query=${changeTextQuery(changes)}`, '-F', `owner=${owner}`, '-F', `repo=${repo}`).data.repository, `${owner}/${repo}`);
    } catch {}
    whatChanged = buildWhatChanged(map, changes, texts, `${owner}/${repo}`, since, false);
  }
  let names = null;
  if (db) {
    const imported = await importedNames(db, await repoId(db, `${owner}/${repo}`));
    names = { importedAt: imported.importedAt, drift: namesDrift(`${owner}/${repo}`, map.requirements ?? [], imported.names) };
  }
  // The Measure page. The preview's database is new, so it counts the synced pull request history as collected.
  let measure = null;
  if (db) {
    const d = await loadMeasureData(db, await repoId(db, `${owner}/${repo}`), map.decisions.reduce((n, x) => n + (x.data.refused?.length ?? 0), 0));
    measure = buildMeasurement({ ...d, firstEventAt: d.pulls.map((p) => p.createdAt).sort()[0] ?? null });
  }
  const dashboard = { needsYou: buildNeedsYou(person?.id, inbox, decisionsView.all, waiting?.items ?? [], map.control.developer), whatChanged };
  const warnings = (({ errors, warnings }) => [...errors, ...warnings])(validate(map));
  const branch = branchArg ? await branchView(branchArg, map, `${owner}/${repo}`) : undefined;
  const data = JSON.stringify({
    owner,
    repo,
    config: map.config,
    branch,
    actor,
    glance: buildGlance(map, warnings),
    history: await localHistory(map, branchArg ?? 'HEAD'),
    activity: localActivity(branchArg ?? 'HEAD'),
    graphs: buildMapGraphs(map),
    appMap: map.nodes?.length ? buildAppMapView(map) : null,
    modules: map.modules.map((m) => m.data),
    decisions: decisionsView,
    control: buildControlView(map),
    overseer: buildOverseerView(map),
    overseerDashboard: { ...dashboard, needsYou: stakeholderNeedsYou(dashboard.needsYou) },
    e2e: buildE2EDashboard(map),
    e2eTabs,
    flows,
    roles,
    features,
    changes: db ? changes : null,
    inbox,
    waiting,
    dashboard,
    names,
    measure,
    packs,
    tickets,
    pulls,
    ticketContexts: Object.fromEntries((tickets ?? []).map((t) => [t.number, ticketContext(map, t)])),
    ticketTemplates: promptsOf(map),
    ticketWorkflow: workflowLines(map.workflow),
  }).replace(/</g, '\\u003c');
  const css = readFileSync(join(projectRoot, 'ui/dist/styles.css'), 'utf-8');
  const reset = readFileSync(join(webDir, 'src/app/reset.css'), 'utf-8');
  const html = (title: string) => `<!DOCTYPE html>
<html lang="en" data-theme="dark" style="color-scheme: dark;">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} · ${map.config.name}</title>
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>${reset}</style>
  <style>${css}</style>
</head>
<body style="margin: 0; font-family: Geist, system-ui, sans-serif; font-size: 14px; line-height: 21px; -webkit-font-smoothing: antialiased;">
  <div id="root"></div>
  <script>window.__APPMAP_PREVIEW__ = ${data};</script>
  <script src="/preview.js"></script>
</body>
</html>`;
  // The screenshots of the places (`picture:` on a node), next to the pages, as the Map page links them.
  for (const n of map.nodes ?? []) for (const pic of [n.data.picture, ...(n.data.states ?? []).map((x) => x.picture)]) {
    if (!pic || !existsSync(join(target, pic))) continue;
    mkdirSync(join(outDir, 'pictures', pic, '..'), { recursive: true });
    copyFileSync(join(target, pic), join(outDir, 'pictures', pic));
  }
  const base = join(outDir, 'r', owner, repo);
  const pages = [['', 'Product'], ['map', 'Map'], ['implementation', 'Implementation'], ['decisions', 'Decisions'], ['tickets', 'Tickets'], ['control', 'Control'], ['control/e2e', 'E2E tests'], ['measure', 'Measure'], ['overseer', 'Overseer']];
  for (const [path, view] of Object.entries(e2eTabs)) pages.push([path, `${view.title} · E2E tests`]);
  for (const [path, view] of [...Object.entries(flows), ...Object.entries(roles), ...Object.entries(features)]) pages.push([path, view.title]);
  // Each decision has its own page (#147).
  for (const d of decisionsView.all) pages.push([`decisions/${d.uid}`, `${d.id} ${d.title}`]);
  for (const [dir, title] of pages) {
    mkdirSync(join(base, dir), { recursive: true });
    writeFileSync(join(base, dir, 'index.html'), html(title));
  }
  // The address of the preview opens the map of the repo it was made for; an example does not take it over.
  if (!args.includes('--example')) writeFileSync(join(outDir, 'index.html'), `<!DOCTYPE html><meta http-equiv="refresh" content="0; url=/r/${owner}/${repo}/map/">`);
  console.log(`✓ Preview of ${map.config.name} in ${outDir}. Serve it on port 5180 and open http://localhost:5180/r/${owner}/${repo}/map/`);
}

/** Waiting on you, from `gh` (the same GraphQL fields the app reads) and, with --sync, the decisions inbox. */
async function previewWaiting(map: Awaited<ReturnType<typeof loadMap>>, owner: string, repo: string, login: string | undefined, open: OpenPull[] | null): Promise<WaitingStripView | null> {
  const query = 'query($owner: String!, $repo: String!) { repository(owner: $owner, name: $repo) { pullRequests(states: OPEN, first: 50, orderBy: { field: CREATED_AT, direction: ASC }) { nodes { number title url isDraft createdAt commits(last: 1) { nodes { commit { committedDate } } } latestReviews(first: 20) { nodes { state submittedAt author { login } } } } } } }';
  let pulls: OpenPullState[] | null = null;
  try {
    const body = gh('api', 'graphql', '-f', `query=${query}`, '-F', `owner=${owner}`, '-F', `repo=${repo}`);
    pulls = body.data.repository.pullRequests.nodes.map((p: any) => ({
      number: p.number, title: p.title, url: p.url, draft: p.isDraft, createdAt: p.createdAt,
      lastCommitAt: p.commits.nodes[0]?.commit.committedDate ?? null,
      reviews: p.latestReviews.nodes.map((r: any) => ({ login: r.author?.login ?? '', state: r.state, at: r.submittedAt })),
    }));
  } catch {
    return null;
  }
  const decisions = open ? inboxOf(open).map((i) => ({ pr: i.pr, decisionId: i.decisionId, assignee: i.assignee, since: i.since })) : null;
  const developerId = map.control.developer;
  return buildWaitingStrip({
    fullName: `${owner}/${repo}`, pulls, decisions,
    viewer: { personId: personByGithub(map, login)?.id, login },
    developer: { personId: developerId, login: map.config.people?.find((p) => p.id === developerId)?.github },
    notes: open ? [] : ['Decisions on branches show with --sync.'],
  });
}

/** The map at a commit, from local git; the commit is fetched when git does not have it. Else the map shown. */
async function mapAtSha(sha: string, fallback: Awaited<ReturnType<typeof loadMap>>) {
  try {
    try {
      git('cat-file', '-e', `${sha}^{commit}`);
    } catch {
      git('fetch', '-q', 'origin', sha);
    }
    return await loadMap(gitFS(sha), '.map');
  } catch {
    return fallback;
  }
}

/** The GitHub sync, run through `gh` into PGlite (a dev dependency: a real Postgres in this process). */
async function syncedDb(map: Awaited<ReturnType<typeof loadMap>>, fullName: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const pg = new PGlite();
  const db: Db = { query: async (sql, params) => ({ rows: (await pg.query<any>(sql, params as any[])).rows }), exec: async (sql) => void (await pg.exec(sql)) };
  await migrate(db);
  const started = Date.now();
  const counts = await syncRepo(db, ghReader(fullName, (sha) => mapAtSha(sha, map), syncLimit), fullName);
  console.log(`Synced ${fullName} in ${Math.round((Date.now() - started) / 1000)} s: ${Object.entries(counts).map(([k, n]) => `${n} ${k}`).join(', ')} (commits: last ${COMMIT_WINDOW_DAYS} days)`);
  return db;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
