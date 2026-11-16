// The blueprint (D-78): the plans and the decisions of a repo, on a branch of their own. One folder holds a checkout
// of that branch for every worktree of the repo, so agents read and write plain files, and one place gives the ids.
import { execFileSync } from 'child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { dirname, join, resolve } from 'path';
import type { VirtualFS } from '@appmap/core';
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
export function ensureBlueprint(root: string): { folder: string; started: boolean } {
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
  // The folder is not a part of the code: keep it out of `git status` of every worktree, with no change to .gitignore.
  const exclude = join(git(main, 'rev-parse', '--path-format=absolute', '--git-common-dir'), 'info', 'exclude');
  if (!existsSync(exclude) || !readFileSync(exclude, 'utf8').split('\n').includes(`/${FOLDER}/`)) {
    mkdirSync(dirname(exclude), { recursive: true });
    appendFileSync(exclude, `/${FOLDER}/\n`);
  }
  tryGit(main, 'worktree', 'prune');
  const local = tryGit(main, 'rev-parse', '--verify', '--quiet', `refs/heads/${BLUEPRINT}^{commit}`);
  if (local) git(main, 'worktree', 'add', '--quiet', folder, BLUEPRINT);
  else if (remote) git(main, 'worktree', 'add', '--quiet', '-b', BLUEPRINT, folder, `refs/remotes/origin/${BLUEPRINT}`);
  else {
    // A repo with decisions in its map moves them in one step (the migration). An empty blueprint next to them
    // would make every command read no decisions.
    const mapDir = join(resolve(root), '.map');
    const inMap = existsSync(join(mapDir, 'decisions')) ? readdirSync(join(mapDir, 'decisions')).filter(f => /\.ya?ml$/.test(f)).length : 0;
    if (inMap > 0) throw new Error(`This repo has ${inMap} ${inMap === 1 ? 'decision' : 'decisions'} in .map/decisions/ and no blueprint branch. Starting an empty blueprint would hide them. The decisions must move to the blueprint in one step. Nothing was changed.`);
    try {
      git(main, 'worktree', 'add', '--quiet', '--orphan', '-b', BLUEPRINT, folder);
    } catch (e) {
      throw new Error(`git could not start the ${BLUEPRINT} branch. map blueprint needs git 2.42 or later (this is ${tryGit(main, '--version') ?? 'an unknown version'}). ${e instanceof Error ? e.message.split('\n')[0] : ''}`);
    }
    mkdirSync(join(folder, 'plans'), { recursive: true });
    mkdirSync(join(folder, 'decisions'), { recursive: true });
    writeFileSync(join(folder, 'README.md'), README);
    writeFileSync(join(folder, 'plans', '.gitkeep'), '');
    writeFileSync(join(folder, 'decisions', '.gitkeep'), '');
    git(folder, 'add', '-A');
    git(folder, 'commit', '--quiet', '-m', 'Start the blueprint');
    // The mark in the map says where the decisions are, so a copy of the repo with no blueprint fails loud.
    const config = join(mapDir, 'appmap.yaml');
    if (existsSync(config) && !/^decisions:/m.test(readFileSync(config, 'utf8'))) appendFileSync(config, `${readFileSync(config, 'utf8').endsWith('\n') ? '' : '\n'}decisions: blueprint\n`);
    return { folder, started: true };
  }
  return { folder, started: false };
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
