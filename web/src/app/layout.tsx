import type { Metadata } from 'next';
import { ClientThemeRoot } from './ClientThemeRoot';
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
      <body>
        <ClientThemeRoot>{children}</ClientThemeRoot>
      </body>
    </html>
  );
}
