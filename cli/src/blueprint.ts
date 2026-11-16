// The blueprint (D-78): the plans and the decisions of a repo, on a branch of their own. One folder holds a checkout
// of that branch for every worktree of the repo, so agents read and write plain files, and one place gives the ids.
import { execFileSync } from 'child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { loadMap, type Decision, type VirtualFS } from '@appmap/core';
import { NodeFSAdapter } from './fs-adapter.js';
import { BLUEPRINT, blueprintRev, GitDirFS } from './git-fs.js';

const FOLDER = '.blueprint';

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const tryGit = (cwd: string, ...args: string[]): string | null => {
  try {
    return git(cwd, ...args);
  } catch {
    return null;
  }
};

/** The folder of the blueprint: next to the main checkout, also when `root` is another worktree. Null outside git. */
export function blueprintFolder(root: string): string | null {
  const common = tryGit(root, 'rev-parse', '--path-format=absolute', '--git-common-dir');
  return common ? join(dirname(common), FOLDER) : null;
}

/** True when the folder is a checkout of the blueprint branch. */
function isCheckout(folder: string): boolean {
  return existsSync(join(folder, '.git')) && tryGit(folder, 'symbolic-ref', '--short', 'HEAD') === BLUEPRINT;
}

/** `VirtualFS` over one folder on disk: paths are relative to it. */
class FolderFS implements VirtualFS {
  private fs = new NodeFSAdapter();
  constructor(private base: string) {}
  readFile = (path: string) => this.fs.readFile(join(this.base, path));
  exists = (path: string) => this.fs.exists(join(this.base, path));
  readDir = (path: string) => this.fs.readDir(join(this.base, path));
}

export interface BlueprintSource {
  fs: VirtualFS;
  /** For `map validate`: which copy was read. */
  label: string;
}

/**
 * Where the decisions of the blueprint are read from. The folder first: it also has what an agent wrote and did not
 * save yet, so `map validate` checks a new proposal before it leaves. Then the local branch, then the copy of the
 * remote. Undefined when the repo has no blueprint. It does not use the network.
 */
export function blueprintSource(root: string): BlueprintSource | undefined {
  const folder = blueprintFolder(root);
  if (folder && isCheckout(folder)) return { fs: new FolderFS(folder), label: `the blueprint folder (${folder})` };
  const at = blueprintRev(root);
  if (!at) return undefined;
  return { fs: new GitDirFS(root, at.rev, 'decisions'), label: `the blueprint branch (${at.rev.replace(/^refs\/(heads|remotes)\//, '')} at ${at.sha.slice(0, 7)})` };
}

const README = `# Blueprint

The plans and the decisions of this app. This branch has no code.

- \`plans/\`: one file for each plan.
- \`decisions/\`: one file for each decision, named by its uid.

AppMap reads this branch. Run \`map blueprint\` in the repo to get a folder with these files.
`;

/**
 * Makes sure that the blueprint folder exists and has the newest blueprint, and returns its path. With no blueprint
 * branch here or on the remote, it starts one with no history in common with the code. It pushes nothing.
 */
export function ensureBlueprint(root: string, cli: string): { folder: string; started: boolean } {
  const folder = blueprintFolder(root);
  if (!folder) throw new Error('map blueprint needs a git repo.');
  const main = dirname(folder);
  // Best effort: with no remote or no network, the local copy is used.
  tryGit(main, 'fetch', '--quiet', 'origin', `${BLUEPRINT}:refs/remotes/origin/${BLUEPRINT}`);
  const remote = tryGit(main, 'rev-parse', '--verify', '--quiet', `refs/remotes/origin/${BLUEPRINT}^{commit}`);
  if (isCheckout(folder)) {
    // Fast-forward only: local work that is not saved yet stays as it is.
    if (remote) tryGit(folder, 'merge', '--quiet', '--ff-only', `refs/remotes/origin/${BLUEPRINT}`);
    return { folder, started: false };
  }
  if (existsSync(folder) && readdirSync(folder).length > 0) throw new Error(`${folder} exists and is not a checkout of the ${BLUEPRINT} branch. Move it away, then run map blueprint again.`);
  excludeFolder(main);
  tryGit(main, 'worktree', 'prune');
  const local = tryGit(main, 'rev-parse', '--verify', '--quiet', `refs/heads/${BLUEPRINT}^{commit}`);
  if (local) git(main, 'worktree', 'add', '--quiet', folder, BLUEPRINT);
  else if (remote) git(main, 'worktree', 'add', '--quiet', '-b', BLUEPRINT, folder, `refs/remotes/origin/${BLUEPRINT}`);
  else {
    // A repo with decisions in its map moves them in one step. An empty blueprint next to them would make every
    // command read no decisions.
    const inMap = mapDecisionFiles(root).length;
    if (inMap > 0) throw new Error(`This repo has ${inMap} ${inMap === 1 ? 'decision' : 'decisions'} in .map/decisions/ and no blueprint branch. Starting an empty blueprint would hide them. Run \`map blueprint move\`: it moves them to the blueprint in one step. Nothing was changed.`);
    start(root, main, folder, {}, 'Start the blueprint', cli);
    return { folder, started: true };
  }
  return { folder, started: false };
}

const mapDecisionFiles = (root: string): string[] => {
  const dir = join(resolve(root), '.map', 'decisions');
  return existsSync(dir) ? readdirSync(dir).filter(f => /\.ya?ml$/.test(f)).sort() : [];
};

/** The workflow that lives on the blueprint branch: the check of each push (D-81). It blocks nothing. */
const workflow = (cli: string) => `# Checks each push to the blueprint: an answer that changed or went away, and an answer that an agent recorded with
# no words of the person. It blocks nothing: a red run tells the people who watch the repo.
name: Blueprint

on:
  push:
    branches: [${BLUEPRINT}]

jobs:
  answers:
    runs-on: ubuntu-latest
    steps:
      # The map and the CLI are on the default branch. The blueprint has no code.
      - uses: actions/checkout@v4
        with:
          ref: \${{ github.event.repository.default_branch }}
      - run: git fetch --no-tags origin +refs/heads/${BLUEPRINT}:refs/remotes/origin/${BLUEPRINT}
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
      - run: ${cli} blueprint check --base \${{ github.event.before }}
`;

/** Makes the blueprint branch with no history in common with the code, in `folder`, and marks the map. */
function start(root: string, main: string, folder: string, decisions: Record<string, string>, message: string, cli: string): void {
  try {
    git(main, 'worktree', 'add', '--quiet', '--orphan', '-b', BLUEPRINT, folder);
  } catch (e) {
    throw new Error(`git could not start the ${BLUEPRINT} branch. map blueprint needs git 2.42 or later (this is ${tryGit(main, '--version') ?? 'an unknown version'}). ${e instanceof Error ? e.message.split('\n')[0] : ''}`);
  }
  mkdirSync(join(folder, 'plans'), { recursive: true });
  mkdirSync(join(folder, 'decisions'), { recursive: true });
  mkdirSync(join(folder, '.github', 'workflows'), { recursive: true });
  writeFileSync(join(folder, 'README.md'), README);
  writeFileSync(join(folder, '.github', 'workflows', 'blueprint.yml'), workflow(cli));
  writeFileSync(join(folder, 'plans', '.gitkeep'), '');
  writeFileSync(join(folder, 'decisions', '.gitkeep'), '');
  for (const [name, content] of Object.entries(decisions)) writeFileSync(join(folder, 'decisions', name), content);
  git(folder, 'add', '-A');
  git(folder, 'commit', '--quiet', '-m', message);
  // The mark in the map says where the decisions are, so a copy of the repo with no blueprint fails loud.
  const config = join(resolve(root), '.map', 'appmap.yaml');
  if (existsSync(config) && !/^decisions:/m.test(readFileSync(config, 'utf8'))) appendFileSync(config, `${readFileSync(config, 'utf8').endsWith('\n') ? '' : '\n'}decisions: blueprint\n`);
}

/**
 * Moves every decision of the map to a new blueprint, in one step (D-78): the files go to the blueprint branch as one
 * commit, and they leave `.map/decisions/` in this checkout. It pushes nothing and commits nothing on the code branch.
 */
export function moveToBlueprint(root: string, cli: string): { folder: string; moved: number } {
  const folder = blueprintFolder(root);
  if (!folder) throw new Error('map blueprint needs a git repo.');
  const main = dirname(folder);
  tryGit(main, 'fetch', '--quiet', 'origin', `${BLUEPRINT}:refs/remotes/origin/${BLUEPRINT}`);
  if (blueprintRev(main) || isCheckout(folder)) throw new Error('This repo already has a blueprint. Move the files that are left in .map/decisions/ by hand: copy them to the decisions folder of the blueprint, then run map blueprint save.');
  if (existsSync(folder) && readdirSync(folder).length > 0) throw new Error(`${folder} exists and is not a checkout of the ${BLUEPRINT} branch. Move it away, then run map blueprint move again.`);
  const names = mapDecisionFiles(root);
  if (names.length === 0) throw new Error('No decisions in .map/decisions/. Run map blueprint to start an empty blueprint.');
  const dir = join(resolve(root), '.map', 'decisions');
  const files = Object.fromEntries(names.map(n => [n, readFileSync(join(dir, n), 'utf8')]));
  excludeFolder(main);
  start(root, main, folder, files, `Move ${names.length} decisions from the map`, cli);
  for (const n of names) rmSync(join(dir, n));
  return { folder, moved: names.length };
}

/** The folder is not a part of the code: keep it out of `git status` of every worktree, with no change to .gitignore. */
function excludeFolder(main: string): void {
  const exclude = join(git(main, 'rev-parse', '--path-format=absolute', '--git-common-dir'), 'info', 'exclude');
  if (!existsSync(exclude) || !readFileSync(exclude, 'utf8').split('\n').includes(`/${FOLDER}/`)) {
    mkdirSync(dirname(exclude), { recursive: true });
    appendFileSync(exclude, `/${FOLDER}/\n`);
  }
}

/**
 * The check of the blueprint (D-81): what changed in the answers since `base`. An answer is never edited: a changed
 * answer is a new decision that supersedes the old one. An agent records an answer only with the words of the person.
 */
export function answerProblems(before: readonly Decision[], after: readonly Decision[], isAgent: (id: string | undefined) => boolean): string[] {
  const lines: string[] = [];
  const now = new Map(after.map(d => [d.uid, d]));
  const then = new Map(before.map(d => [d.uid, d]));
  for (const old of before) {
    if (!old.answer) continue;
    const d = now.get(old.uid);
    if (!d) lines.push(`${old.id} "${old.title}": the answered decision was removed. An answered decision stays in the log.`);
    else if (!d.answer) lines.push(`${old.id} "${old.title}": the answer was removed.`);
    else if (JSON.stringify(d.answer) !== JSON.stringify(old.answer)) lines.push(`${old.id} "${old.title}": the answer changed. An answer is never edited: record a new decision with supersedes.`);
  }
  for (const d of after) {
    if (!d.answer || then.get(d.uid)?.answer) continue;
    if (isAgent(d.answer.by)) lines.push(`${d.id} "${d.title}": the answer is by an agent. Only a person gives an answer.`);
    else if (!d.answer.said?.text?.trim()) lines.push(`${d.id} "${d.title}": the new answer has no words of the person (answer.said).`);
  }
  return lines;
}

/**
 * Runs the check: the decisions are valid (as `map validate` says), and the answers against one earlier commit of
 * the blueprint. A base that is not a commit here gives no comparison.
 */
export async function checkBlueprint(root: string, base: string | undefined, decisionErrors: (root: string) => Promise<string[]>): Promise<{ lines: string[]; compared: boolean }> {
  const source = blueprintSource(root);
  if (!source) throw new Error('This repo has no blueprint.');
  const mapDir = join(resolve(root), '.map');
  const head = await loadMap(new NodeFSAdapter(), mapDir, source.fs);
  const agents = new Set((head.config.people ?? []).filter(p => p.agent).map(p => p.id));
  const known = base && !/^0+$/.test(base) && tryGit(root, 'rev-parse', '--verify', '--quiet', `${base}^{commit}`);
  const lines = await decisionErrors(root);
  if (known) {
    const before = (await loadMap(new NodeFSAdapter(), mapDir, new GitDirFS(root, base!, 'decisions'))).decisions.map(d => d.data);
    lines.push(...answerProblems(before, head.decisions.map(d => d.data), id => !!id && agents.has(id)));
  }
  return { lines, compared: !!known };
}

/** The decision ids that more than one file of the folder has. It reads the files directly, so it works from any folder. */
function duplicateIds(folder: string): string[] {
  const dir = join(folder, 'decisions');
  const seen = new Map<string, number>();
  for (const file of readdirSync(dir).filter(f => /\.ya?ml$/.test(f))) {
    const id = /^id:\s*["']?([^"'\s#]+)/m.exec(readFileSync(join(dir, file), 'utf8'))?.[1];
    if (id) seen.set(id, (seen.get(id) ?? 0) + 1);
  }
  return [...seen].filter(([, n]) => n > 1).map(([id]) => id);
}

/**
 * Sends what changed in the blueprint folder to the blueprint branch: one commit, put after the newest commits of the
 * remote, then a push. It stops before the push when two decisions have the same id, so a clash is an error here and
 * never a silent duplicate. `paths` are relative to the blueprint folder.
 */
export function saveBlueprint(root: string, message: string, paths: string[] = []): string {
  const folder = blueprintFolder(root);
  if (!folder || !isCheckout(folder)) throw new Error('No blueprint folder here. Run map blueprint first.');
  if (!message.trim()) throw new Error('map blueprint save needs a message: map blueprint save "<what you recorded>"');
  // With paths, only those files leave: the folder is shared, and another session can have work in it.
  if (paths.length > 0) git(folder, 'add', '--', ...paths);
  else git(folder, 'add', '-A');
  const staged = tryGit(folder, 'diff', '--cached', '--quiet') === null;
  if (staged) git(folder, 'commit', '--quiet', '-m', message);
  const hasRemote = tryGit(folder, 'remote', 'get-url', 'origin') !== null;
  if (!hasRemote) return staged ? 'Saved in the blueprint folder. This repo has no remote "origin", so nothing was pushed.' : 'Nothing to save.';
  tryGit(folder, 'fetch', '--quiet', 'origin', `${BLUEPRINT}:refs/remotes/origin/${BLUEPRINT}`);
  const remote = tryGit(folder, 'rev-parse', '--verify', '--quiet', `refs/remotes/origin/${BLUEPRINT}^{commit}`);
  if (remote) {
    try {
      git(folder, 'rebase', '--quiet', `refs/remotes/origin/${BLUEPRINT}`);
    } catch {
      tryGit(folder, 'rebase', '--abort');
      throw new Error(`The blueprint changed on the remote, and your change touches the same file. Open ${folder}, run \`git pull --rebase origin ${BLUEPRINT}\`, fix the file, then run map blueprint save again.`);
    }
    if (tryGit(folder, 'rev-parse', 'HEAD') === remote) return 'Nothing to save.';
  }
  const clash = duplicateIds(folder);
  if (clash.length > 0) throw new Error(`Two decisions have the same id: ${clash.join(', ')}. Another change took the id first. Give your decision the next free id in ${join(folder, 'decisions')}, change the code comments that name it, then run map blueprint save again. Nothing was pushed.`);
  git(folder, 'push', '--quiet', '-u', 'origin', BLUEPRINT);
  return `Saved to the ${BLUEPRINT} branch (${git(folder, 'rev-parse', '--short', 'HEAD')}).`;
}
