'use client';

import { Button } from '@appmap/ui';
import { useTheme } from './ThemeProvider';

const icon = { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', 'aria-hidden': true } as const;

/** Switches between the light and the dark theme. The icon shows the theme you get. Nothing outside a `ThemeProvider`. */
export function ThemeToggle() {
  const context = useTheme();
  if (!context) return null;
  const next = context.theme === 'dark' ? 'light' : 'dark';
  const label = `Switch to ${next} theme`;
  return (
    <Button variant="ghost" size="sm" aria-label={label} title={label} data-theme-next={next} onClick={() => context.setTheme(next)}>
      {next === 'light' ? (
        <svg {...icon}>
          <circle cx="8" cy="8" r="3" />
          <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" />
        </svg>
      ) : (
        <svg {...icon}>
          <path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7Z" />
        </svg>
      )}
    </Button>
  );
}
