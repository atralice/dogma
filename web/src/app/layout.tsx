import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { parseTheme, THEME_COOKIE } from '@/lib/theme';
import { ThemeProvider } from './ThemeProvider';
import '@appmap/ui/styles.css';
import './reset.css';

export const metadata: Metadata = {
  title: 'AppMap Mission Control',
  description: 'Repo-centric software map for agent-speed teams',
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="en" style={{ colorScheme: theme }}>
      <head>
        {/* The @appmap/ui type tokens name Geist and Geist Mono; load them or the stacks fall back to system fonts. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500;600&display=swap"
        />
      </head>
      <body>
        <ThemeProvider initial={theme}>{children}</ThemeProvider>
      </body>
    </html>
  );
}
