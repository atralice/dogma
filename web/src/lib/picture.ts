import { isBranchName } from './branch-name';

// The picture of a place on the app map (a screenshot in the repo). The repo can be private, so the browser cannot load
// it from GitHub: the Map page asks this app, which reads it with the reader's own access.

/** The image types a picture can be. No SVG: an SVG can hold a script, and the app serves it from its own origin. */
const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };

/**
 * The content type of a picture at `path` on branch `ref`, or null when the request is not a picture: a path out of
 * the repo (`..`, a leading `/`), a type that is not an image, or a branch name that git does not allow.
 */
export function pictureType(path: string, ref: string): string | null {
  if (!path || path.length > 1024 || path.startsWith('/') || path.split('/').some(p => p === '' || p === '.' || p === '..')) return null;
  if (/[\x00-\x1f\\]/.test(path)) return null;
  if (ref && !isBranchName(ref)) return null;
  return TYPES[path.slice(path.lastIndexOf('.') + 1).toLowerCase()] ?? null;
}

/** The address of a picture: on this app, for the branch the page shows. */
export const pictureUrl = (owner: string, repo: string, ref: string | undefined, path: string) =>
  `/r/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/picture?${new URLSearchParams({ ...(ref && { ref }), path })}`;
