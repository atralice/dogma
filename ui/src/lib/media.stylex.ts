import * as stylex from '@stylexjs/stylex';

/** Shared conditions. Wrap every animation in `motionOk` so reduced-motion users get none. */
export const media = stylex.defineConsts({
  motionOk: '@media (prefers-reduced-motion: no-preference)',
});
