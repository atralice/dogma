import { redirect } from 'next/navigation';

// The map is the home now (#172). Old links to /map keep their place on the map.
export default async function MapPage({ params, searchParams }: { params: Promise<{ owner: string; repo: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ owner, repo }, query] = await Promise.all([params, searchParams]);
  const rest = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) for (const v of [value ?? []].flat()) rest.append(key, v);
  const q = rest.toString();
  redirect(`/r/${owner}/${repo}${q ? `?${q}` : ''}`);
}
