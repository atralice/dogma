import { NextResponse } from 'next/server';
import { tryDb } from '@/lib/db/client';
import { appReader } from '@/lib/db/github-reader';
import { handleWebhook, verifySignature } from '@/lib/db/sync';

/**
 * GitHub App webhooks (spec 5g), for finished work only: a pull request that closes, and a push to the default branch.
 * Other deliveries are accepted and ignored. GitHub signs each delivery with the webhook secret; an unsigned or wrongly
 * signed one is refused. Without a database the delivery is accepted and dropped.
 */
export async function POST(req: Request) {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: 'The webhook secret is not set.' }, { status: 503 });
  const body = await req.text();
  if (!verifySignature(secret, body, req.headers.get('x-hub-signature-256'))) {
    return NextResponse.json({ error: 'Bad signature.' }, { status: 401 });
  }
  const event = req.headers.get('x-github-event') ?? '';
  if (event === 'ping') return NextResponse.json({ ok: true });
  const db = await tryDb();
  if (!db) return NextResponse.json({ skipped: 'no database' }, { status: 202 });
  try {
    const result = await handleWebhook(db, appReader(), event, req.headers.get('x-github-delivery'), JSON.parse(body));
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    // GitHub shows the status on the App's delivery page and can send it again.
    console.error(`Webhook ${event}: ${(error as Error).message}`);
    return NextResponse.json({ error: 'The sync failed. See the server log.' }, { status: 500 });
  }
}
