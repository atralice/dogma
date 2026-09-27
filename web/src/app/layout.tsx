import type { Metadata } from 'next';
import { ThemeRoot } from '@appmap/ui';
import '@appmap/ui/styles.css';
import './reset.css';

export const metadata: Metadata = {
  title: 'AppMap Mission Control',
  description: 'Repo-centric software map for agent-speed teams',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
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
        <ThemeRoot theme="dark" style={{ display: 'flow-root', minHeight: '100vh' }}>
          {children}
        </ThemeRoot>
      </body>
    </html>
  );
}
