import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { tryDb } from '@/lib/db/client';
import { repoId } from '@/lib/db/db';
import { checkUsage, recordUsage } from '@/lib/db/usage';

/** True when the bearer token is the deployment's usage token. */
function authorized(header: string | null, token: string): boolean {
  const got = Buffer.from(header?.replace(/^Bearer /, '') ?? '');
  const want = Buffer.from(token);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Usage events from the AppMap plugin (spec 5f): ids, counts and times only. */
export async function POST(req: Request) {
  const token = process.env.APPMAP_USAGE_TOKEN;
  if (!token) return NextResponse.json({ error: 'Usage events are off: APPMAP_USAGE_TOKEN is not set.' }, { status: 503 });
  if (!authorized(req.headers.get('authorization'), token)) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  const text = await req.text();
  if (text.length > 4096) return NextResponse.json({ error: 'Too large.' }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: 'Send JSON.' }, { status: 400 });
  }
  const event = checkUsage(body);
  if ('error' in event) return NextResponse.json(event, { status: 400 });
  const db = await tryDb();
  if (!db) return NextResponse.json({ skipped: 'no database' }, { status: 202 });
  await recordUsage(db, await repoId(db, event.repo), event);
  return NextResponse.json({ ok: true });
}
