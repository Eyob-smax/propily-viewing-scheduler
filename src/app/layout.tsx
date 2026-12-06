import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Propily Viewing Scheduler',
  description:
    'Multi-tenant property viewing scheduler with Postgres RLS and live calendar updates',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-GB">
      <body>{children}</body>
    </html>
  );
}
