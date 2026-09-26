'use client';

import { ThemeRoot } from '@appmap/ui';

export function ClientThemeRoot({ children }: { children: React.ReactNode }) {
  return (
    <ThemeRoot theme="dark" style={{ display: 'flow-root', minHeight: '100vh' }}>
      {children}
    </ThemeRoot>
  );
}
