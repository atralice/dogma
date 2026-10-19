// Branch names from a URL or the deploy: checked before they go into a GitHub API path.

/**
 * A name git allows for a branch (a subset of `git check-ref-format`). The name comes from a URL or the deploy and goes
 * into a GitHub API path, so `..` and the like must never pass.
 */
export function isBranchName(name: string): boolean {
  return (
    name.length > 0 &&
    name.length <= 255 &&
    !/\.\.|\/\/|@\{|\.lock(\/|$)|\/\.|[\x00-\x20\x7f~^:?*[\\]/.test(name) &&
    !/^[/.-]|[/.]$/.test(name)
  );
}

/**
 * The first branch that exists, in order, then the default branch: a branch that was deleted (merged) falls back
 * instead of breaking the page. `lookup` returns the head sha or null.
 */
export async function resolveBranch(
  candidates: Array<string | undefined>,
  defaultBranch: string,
  lookup: (branch: string) => Promise<string | null>
): Promise<{ branch: string; sha: string | null }> {
  for (const branch of candidates) {
    if (!branch || !isBranchName(branch)) continue;
    if (branch === defaultBranch) break;
    const sha = await lookup(branch);
    if (sha) return { branch, sha };
  }
  return { branch: defaultBranch, sha: await lookup(defaultBranch) };
}
