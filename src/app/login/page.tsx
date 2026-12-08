import { redirect } from 'next/navigation';
import { LoginView } from '@/components/LoginView';
import { getSessionFromRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const session = await getSessionFromRequest();
  if (session) {
    redirect('/');
  }
  return <LoginView />;
}
