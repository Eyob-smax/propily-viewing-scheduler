import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginView } from '@/components/LoginView';
import { getSessionFromRequest } from '@/lib/auth';

export const metadata: Metadata = {
  title: 'Sign in — Viewing Scheduler',
};

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const session = await getSessionFromRequest();
  if (session) {
    redirect('/');
  }
  return <LoginView />;
}
