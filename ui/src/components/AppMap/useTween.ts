import { useEffect, useRef, useState } from 'react';
import type { Box } from './geometry.js';

// The map moves its places from where they are to where they go, so a person sees what opens, closes or makes room.

const DURATION = 280;
const ease = (k: number) => 1 - (1 - k) ** 3;
const mix = (a: Box, b: Box, k: number): Box => ({ ...b, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, w: a.w + (b.w - a.w) * k, h: a.h + (b.h - a.h) * k });

/**
 * The boxes to draw: they follow `target` over a short ease. A box that is new starts at `origin` (the screen a state
 * opens from, the dot an action opens from), else where it goes. With `instant`, they jump: a drag follows the hand.
 */
export function useTween(target: ReadonlyMap<string, Box>, origin: (id: string) => Box | undefined, instant: boolean): ReadonlyMap<string, Box> {
  const [shown, setShown] = useState(target);
  const now = useRef(target);
  const originRef = useRef(origin);
  originRef.current = origin;
  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (instant || reduce || typeof requestAnimationFrame === 'undefined') {
      now.current = target;
      setShown(target);
      return;
    }
    const from = new Map<string, Box>();
    for (const [id, b] of target) from.set(id, now.current.get(id) ?? originRef.current(id) ?? b);
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = ease(Math.min(1, (t - t0) / DURATION));
      const next = new Map<string, Box>();
      for (const [id, b] of target) next.set(id, k === 1 ? b : mix(from.get(id)!, b, k));
      now.current = next;
      setShown(next);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, instant]);
  return shown;
}
