'use client';

import { ThemeRoot } from '@appmap/ui';
import { colors } from '@/lib/theme';

export function ClientThemeRoot({ children }: { children: React.ReactNode }) {
  return (
    <ThemeRoot 
      theme="dark" 
      style={{ 
        minHeight: '100vh',
        backgroundColor: colors.canvas,
        ['--web-link' as string]: colors.accent 
      }}
    >
      {children}
    </ThemeRoot>
  );
}
