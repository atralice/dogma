import type { Metadata } from 'next';
import './globals.css';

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
      <body>{children}</body>
    </html>
  );
}
