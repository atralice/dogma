import { NextResponse, type NextRequest } from 'next/server';
import { requireRepoToken } from '@/lib/auth';
import { github, repoPath } from '@/lib/github';
import { pictureType } from '@/lib/picture';

// The picture of a place on the app map, from the repo, for a person who can read the repo. requireRepoToken does the
// same check as every page of the repo. Only image types pass, and the answer says what it is, so the browser never
// runs it as a page.
export async function GET(req: NextRequest, { params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  const path = req.nextUrl.searchParams.get('path') ?? '';
  const ref = req.nextUrl.searchParams.get('ref') ?? '';
  const type = pictureType(path, ref);
  if (!type) return new NextResponse(null, { status: 404 });
  const token = await requireRepoToken(owner, repo);
  const file = path.split('/').map(encodeURIComponent).join('/');
  const res = await github(`${repoPath(owner, repo)}/contents/${file}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`, token, {
    headers: { Accept: 'application/vnd.github.raw+json' },
  });
  if (!res.ok) return new NextResponse(null, { status: res.status === 404 ? 404 : 502 });
  return new NextResponse(await res.arrayBuffer(), {
    headers: {
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
      'Cache-Control': 'private, max-age=300',
    },
  });
}
