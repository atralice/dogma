'use client';

import { useEffect, useState } from 'react';
import { addEdit, type MapEdit } from '@/lib/map-edits';

// Bump the version when MapEdit changes shape; an old draft is then ignored instead of read wrong. `draft` keeps a
// second draft apart: the stakeholder's control changes go to the developer as an issue, not into the prompt.
const storageKey = (owner: string, repo: string, draft: string) => `appmap:${draft}:v2:${owner}/${repo}`;
const KNOWN: ReadonlySet<MapEdit['type']> = new Set(['mark', 'always-ask', 'answer', 'tool']);

/**
 * Pending map edits for one repo, shared by the Decisions and Control pages. They survive a reload in this
 * browser only: they are a draft for a prompt (or, with `draft: 'control-edits'`, for the stakeholder's request), not
 * shared state.
 */
export function usePendingEdits(owner: string, repo: string, isApplied: (edit: MapEdit) => boolean = () => false, draft = 'map-edits') {
  const [edits, setEdits] = useState<MapEdit[]>([]);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey(owner, repo, draft));
      if (!saved) return;
      // Edits the map already shows (the agent's pull request landed) leave the draft.
      const parsed: unknown = JSON.parse(saved);
      const all = (Array.isArray(parsed) ? parsed : []).filter((e): e is MapEdit => KNOWN.has(e?.type));
      const open = all.filter(e => !isApplied(e));
      setEdits(open);
      if (open.length !== all.length) {
        if (open.length) localStorage.setItem(storageKey(owner, repo, draft), JSON.stringify(open));
        else localStorage.removeItem(storageKey(owner, repo, draft));
      }
    } catch {}
    // isApplied reads the page's data, which only changes on navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, repo, draft]);

  const update = (next: MapEdit[]) => {
    setEdits(next);
    try {
      if (next.length) localStorage.setItem(storageKey(owner, repo, draft), JSON.stringify(next));
      else localStorage.removeItem(storageKey(owner, repo, draft));
    } catch {}
  };

  return {
    edits,
    add: (...more: MapEdit[]) => update(more.reduce(addEdit, edits)),
    remove: (index: number) => update(edits.filter((_, i) => i !== index)),
    clear: () => update([]),
  };
}
