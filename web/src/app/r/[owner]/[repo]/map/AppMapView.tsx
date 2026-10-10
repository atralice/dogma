'use client';

import { AppMap, type AppMapView as View } from '@appmap/ui';

// The Map page draws the repo's app map with the design system's AppMap, the same component that the gallery uses.
// The page owns what only a page has: its height under the header, the address, the shortcuts and the links.

interface Props {
  owner: string;
  repo: string;
  view: View;
  /** `?node=<id>`: the place to open at. Default: the start of the map. */
  initialSelected?: string;
  /** `?view=whole` or `?view=flow:<id>`. Default: the lantern. */
  initialView?: string;
  /** Where the screenshots of the places are (`picture:` on a node). Default: the files of the repo on GitHub. */
  pictureBase?: string;
}

export default function AppMapView({ owner, repo, view, initialSelected, initialView, pictureBase }: Props) {
  const base = `/r/${owner}/${repo}`;
  return (
    <main>
      <h1 style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', margin: 0 }}>Map</h1>
      <AppMap
        view={view}
        height="calc(100vh - 104px)"
        label={`App map of ${owner}/${repo}`}
        initialSelected={initialSelected}
        initialView={initialView}
        syncUrl
        shortcuts
        hrefs={{ feature: (id) => `${base}/f/${id}`, module: (id) => `${base}/m/${id}`, picture: (path) => `${pictureBase ?? `https://github.com/${owner}/${repo}/raw/HEAD/`}${path}` }}
      />
    </main>
  );
}
