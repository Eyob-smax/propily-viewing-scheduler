import { redirect } from 'next/navigation';
import { SchedulerApp } from '@/components/SchedulerApp';
import { getSessionFromRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const session = await getSessionFromRequest();
  if (!session) {
    redirect('/login');
  }
  return <SchedulerApp initialUser={session} />;
}
