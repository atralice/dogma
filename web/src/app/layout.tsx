import type { Metadata } from 'next';
import { ClientLayout } from './ClientLayout';
import '@appmap/ui/styles.css';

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
        <ClientLayout>{children}</ClientLayout>
      </body>
    </html>
  );
}
