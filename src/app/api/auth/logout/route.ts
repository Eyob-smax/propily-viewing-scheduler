import { clearSessionCookie } from '@/lib/auth';
import { jsonOk } from '@/lib/http';

export async function POST() {
  const response = jsonOk({ ok: true });
  clearSessionCookie(response);
  return response;
}
