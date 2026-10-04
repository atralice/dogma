'use client';

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { ThemeRoot, type Theme } from '@appmap/ui';
import { themeCookie } from '@/lib/theme';

const ThemeContext = createContext<{ theme: Theme; setTheme: (theme: Theme) => void } | null>(null);

/** The light or dark theme for the whole app. `initial` comes from the cookie, read on the server. */
export function ThemeProvider({ initial, children }: { initial: Theme; children: ReactNode }) {
  const [theme, set] = useState(initial);
  const setTheme = useCallback((next: Theme) => {
    set(next);
    document.cookie = themeCookie(next);
    document.documentElement.style.colorScheme = next;
  }, []);
  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      <ThemeRoot theme={theme} style={{ display: 'flow-root', minHeight: '100vh' }}>
        {children}
      </ThemeRoot>
    </ThemeContext.Provider>
  );
}

/** The current theme and a setter. Null outside a `ThemeProvider`. */
export const useTheme = () => useContext(ThemeContext);
