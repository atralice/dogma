import { NextResponse, type NextRequest } from 'next/server';

/** Passes the request path to server components, so `requireUser` can send a signed-out visitor back to it after sign-in. */
export function proxy(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set('x-pathname', `${req.nextUrl.pathname}${req.nextUrl.search}`);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: '/r/:path*' };
