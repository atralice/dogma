export const MINUTE = 60 * 1000;

/**
 * An in-memory cache whose entries expire, one per server process. It keeps the promise, so callers that ask
 * for one key at the same time share one call. A failed call is not kept. Past `max` entries, the oldest goes.
 * `ttl` can depend on the value, e.g. keep a yes longer than a no.
 */
export function ttlCache<T>(max = 500) {
  const entries = new Map<string, { value: Promise<T>; expiresAt: number }>();
  return (key: string, ttl: number | ((value: T) => number), load: () => Promise<T>): Promise<T> => {
    const hit = entries.get(key);
    if (hit && Date.now() < hit.expiresAt) return hit.value;
    entries.delete(key); // re-inserted below, so the Map's order stays oldest first

    const value = load();
    const entry = { value, expiresAt: Infinity }; // in flight: callers share it until it settles
    entries.set(key, entry);
    if (entries.size > max) entries.delete(entries.keys().next().value!);
    value.then(
      (v) => { entry.expiresAt = Date.now() + (typeof ttl === 'function' ? ttl(v) : ttl); },
      () => { if (entries.get(key) === entry) entries.delete(key); },
    );
    return value;
  };
}
