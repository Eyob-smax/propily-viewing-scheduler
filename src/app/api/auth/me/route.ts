import { getSessionFromRequest } from '@/lib/auth';
import { jsonError, jsonOk } from '@/lib/http';

export async function GET(request: Request) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return jsonError(401, 'UNAUTHENTICATED', 'Not signed in.');
  }
  return jsonOk({ user: session });
}
