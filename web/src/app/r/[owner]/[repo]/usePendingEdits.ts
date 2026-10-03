'use client';

import { useEffect, useState } from 'react';
import { addEdit, type MapEdit } from '@/lib/map-edits';

const storageKey = (owner: string, repo: string) => `appmap:map-edits:${owner}/${repo}`;

/**
 * Pending map edits for one repo, shared by the Map and Decisions pages. They survive a reload in this
 * browser only: they are a draft for a prompt, not shared state.
 */
export function usePendingEdits(owner: string, repo: string) {
  const [edits, setEdits] = useState<MapEdit[]>([]);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey(owner, repo));
      if (saved) setEdits(JSON.parse(saved));
    } catch {}
  }, [owner, repo]);

  const update = (next: MapEdit[]) => {
    setEdits(next);
    try {
      if (next.length) localStorage.setItem(storageKey(owner, repo), JSON.stringify(next));
      else localStorage.removeItem(storageKey(owner, repo));
    } catch {}
  };

  return {
    edits,
    add: (...more: MapEdit[]) => update(more.reduce(addEdit, edits)),
    remove: (index: number) => update(edits.filter((_, i) => i !== index)),
    clear: () => update([]),
  };
}
