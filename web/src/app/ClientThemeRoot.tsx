'use client';

import { ThemeRoot } from '@appmap/ui';
import { colors } from '@/lib/theme';

export function ClientThemeRoot({ children }: { children: React.ReactNode }) {
  return (
    <ThemeRoot theme="dark">
      <div style={{ display: 'flow-root', minHeight: '100vh', ['--web-link' as string]: colors.accent }}>
        {children}
      </div>
    </ThemeRoot>
  );
}
