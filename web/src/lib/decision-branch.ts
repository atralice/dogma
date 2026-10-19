import { isBranchName } from './branch-name';

/**
 * Where the decision page reads a decision (D-145-2, D-179-1): from the branch that its link names (`?branch=`), else
 * from the map of the window. A branch that merged or was deleted no longer has a proposal, so the page falls back.
 * `fromBranch` reads the decision on a branch and gives undefined when the branch or the decision is not there.
 */
export async function decisionOnBranch<T>(
  asked: string | undefined,
  current: string,
  fromBranch: (branch: string) => Promise<T | undefined>,
  fromCurrent: () => Promise<T | undefined>,
): Promise<{ found: T | undefined; shown: string; from?: string; also?: string }> {
  // The name goes into a GitHub API path: only a name that git allows. A failed read is "not found", not an error.
  const other = asked && asked !== current && isBranchName(asked) ? asked : undefined;
  if (!other) return { found: await fromCurrent(), shown: current };
  const onBranch = await fromBranch(other).catch(() => undefined);
  if (onBranch) return { found: onBranch, shown: other, also: current };
  const found = await fromCurrent();
  return { found, shown: other, also: current, ...(found && { from: current }) };
}
