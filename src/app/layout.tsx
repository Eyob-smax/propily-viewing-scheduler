import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Propily — Viewing Scheduler',
  description:
    'Multi-tenant UK property viewing scheduler with Postgres RLS, atomic slot locks, live calendar sync, and route-aware smart suggestions.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-GB">
      <body className="antialiased">{children}</body>
    </html>
  );
}
