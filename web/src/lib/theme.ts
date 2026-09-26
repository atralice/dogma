// Theme tokens from @appmap/ui
import tokens from '@appmap/ui/tokens.json';

type Theme = 'dark' | 'light';

function getColorToken(name: string, theme: Theme = 'dark'): string {
  const token = tokens.color.tokens.find(t => t.name === name);
  if (!token) throw new Error(`Color token "${name}" not found`);
  return typeof token.value === 'string' ? token.value : token.value[theme];
}

function getSpacingToken(name: string): string {
  const token = tokens.spacing.tokens.find(t => t.name === name);
  if (!token) throw new Error(`Spacing token "${name}" not found`);
  return token.value;
}

function getRadiusToken(name: string): string {
  const token = tokens.radius.tokens.find(t => t.name === name);
  if (!token) throw new Error(`Radius token "${name}" not found`);
  return token.value;
}

// Colors
export const colors = {
  canvas: getColorToken('canvas'),
  panel: getColorToken('panel'),
  raised: getColorToken('raised'),
  line: getColorToken('line'),
  lineStrong: getColorToken('line-strong'),
  controlBorder: getColorToken('control-border'),
  gridDot: getColorToken('grid-dot'),
  scrim: getColorToken('scrim'),
  ink: getColorToken('ink'),
  inkMuted: getColorToken('ink-muted'),
  inkFaint: getColorToken('ink-faint'),
  accent: getColorToken('accent'),
  onAccent: getColorToken('on-accent'),
  accentWash: getColorToken('accent-wash'),
  focusRing: getColorToken('focus-ring'),
  crit: getColorToken('crit'),
  onCrit: getColorToken('on-crit'),
  critWash: getColorToken('crit-wash'),
  pending: getColorToken('pending'),
  pendingWash: getColorToken('pending-wash'),
  confirmed: getColorToken('confirmed'),
  confirmedWash: getColorToken('confirmed-wash'),
  pulse0: getColorToken('pulse-0'),
  pulse1: getColorToken('pulse-1'),
  pulse2: getColorToken('pulse-2'),
  pulse3: getColorToken('pulse-3'),
  pulse4: getColorToken('pulse-4'),
} as const;

// Typography
export const fonts = {
  sans: tokens.type.families.sans,
  mono: tokens.type.families.mono,
} as const;

// Spacing
export const spacing = {
  space1: getSpacingToken('space-1'),
  space2: getSpacingToken('space-2'),
  space3: getSpacingToken('space-3'),
  space4: getSpacingToken('space-4'),
  space6: getSpacingToken('space-6'),
  space8: getSpacingToken('space-8'),
  space12: getSpacingToken('space-12'),
} as const;

// Border radius
export const radius = {
  xs: getRadiusToken('radius-xs'),
  sm: getRadiusToken('radius-sm'),
  md: getRadiusToken('radius-md'),
  full: getRadiusToken('radius-full'),
} as const;
