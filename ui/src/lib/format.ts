const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** `2110` → `2,110`. Data is always shown with thousands separators. */
export const formatInt = (n: number): string => integer.format(n);

/** `2110` → `2.1k`. Only for readouts, where space is tight. */
export function formatCompact(n: number): string {
  if (Math.abs(n) < 1000) return integer.format(n);
  if (Math.abs(n) < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0).replace(/\.0$/, '')}k`;
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
}
