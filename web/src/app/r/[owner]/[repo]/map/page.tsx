import { redirect } from 'next/navigation';

// The map is the home now (#172). Old links to /map keep their place on the map.
export default async function MapPage({ params, searchParams }: { params: Promise<{ owner: string; repo: string }>; searchParams: Promise<Record<string, string>> }) {
  const [{ owner, repo }, query] = await Promise.all([params, searchParams]);
  const rest = new URLSearchParams(query).toString();
  redirect(`/r/${owner}/${repo}${rest ? `?${rest}` : ''}`);
}
