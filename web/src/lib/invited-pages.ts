// The pages of a repo that a person invited with no GitHub account opens (D-172-1): the same window, fewer areas. One
// list for the access rule on the server (invites.ts) and the tabs in the header, so the two never disagree.
const INVITED_PAGES = ['', '/map', '/inbox', '/f', '/decisions', '/control', '/picture'];

/**
 * Whether an invited person opens `path` of `/r/<owner>/<repo>`. `rest` is the part after that prefix, with or without a
 * query: '' (the home), '/decisions', '/f/sign-in?x=1'. A path that continues the repo name ('x' in '/r/o/appmapx') is not
 * the repo.
 */
export function isInvitedPage(rest: string): boolean {
  const path = rest.replace(/[?#].*$/, '');
  if (path !== '' && !path.startsWith('/')) return false;
  return INVITED_PAGES.includes(path.match(/^\/[^/]*/)?.[0] ?? '');
}
