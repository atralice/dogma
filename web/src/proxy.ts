import { NextResponse, type NextRequest } from 'next/server';
import { BRANCH_COOKIE, branchCookieOptions, isBranchName } from './lib/branch-view';

/**
 * Passes the request path to server components, so `requireUser` can send a signed-out visitor back to it after sign-in.
 * `?branch=<name>` picks that branch for the repo (the branch picker and shared links use it), then drops the parameter.
 */
export function proxy(req: NextRequest) {
  const branch = req.nextUrl.searchParams.get('branch');
  const [, , owner, repo] = req.nextUrl.pathname.split('/');
  if (branch !== null && owner && repo) {
    const url = req.nextUrl.clone();
    url.searchParams.delete('branch');
    const res = NextResponse.redirect(url);
    // A name that is not a branch name changes nothing.
    if (isBranchName(branch)) res.cookies.set(BRANCH_COOKIE, branch, branchCookieOptions(owner, repo));
    return res;
  }
  const headers = new Headers(req.headers);
  headers.set('x-pathname', `${req.nextUrl.pathname}${req.nextUrl.search}`);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: '/r/:path*' };
