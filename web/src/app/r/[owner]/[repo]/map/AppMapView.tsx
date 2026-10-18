'use client';

import { AppMap, type AppMapView as View } from '@appmap/ui';
import { pictureUrl } from '@/lib/picture';

// The Map page draws the repo's app map with the design system's AppMap; the local preview draws its example maps with
// this same file. The page owns what only a page has: the address, the shortcuts and the links.

interface Props {
  owner: string;
  repo: string;
  view: View;
  /** `?node=<id>`: the place to open at. Default: the start of the map. */
  initialSelected?: string;
  /** `?view=whole` or `?view=flow:<id>`. Default: the lantern. */
  initialView?: string;
  /** The branch the page shows: the screenshots of the places (`picture:` on a node) come from it. */
  branch?: string;
  /** Where the screenshots are instead, as a prefix of their path (the local preview). Default: this app reads them
   * from the repo with the reader's access (`picture/route.ts`), as the repo can be private. */
  pictureBase?: string;
}

export default function AppMapView({ owner, repo, view, initialSelected, initialView, branch, pictureBase }: Props) {
  const base = `/r/${owner}/${repo}`;
  // The home's <main> holds it, and gives it the space under the lists.
  return (
    <div style={{ height: '100%' }}>
      <h1 style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', margin: 0 }}>Map</h1>
      <AppMap
        view={view}
        height="100%"
        label={`App map of ${owner}/${repo}`}
        initialSelected={initialSelected}
        initialView={initialView}
        syncUrl
        shortcuts
        hrefs={{ feature: (id) => `${base}/f/${id}`, picture: (path) => (pictureBase !== undefined ? `${pictureBase}${path}` : pictureUrl(owner, repo, branch, path)) }}
      />
    </div>
  );
}
