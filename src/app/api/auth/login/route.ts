import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { attachSessionCookie, signSessionToken } from '@/lib/auth';
import { withPublicDb, type SessionContext, type UserRole } from '@/lib/db';
import { jsonError, jsonOk, parseJsonBody } from '@/lib/http';

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

interface AuthLookupRow {
  id: string;
  agency_id: string;
  agency_name: string;
  agency_slug: string;
  agency_timezone: string;
  role: UserRole;
  full_name: string;
  email: string;
  password_hash: string;
}

export async function POST(request: Request) {
  const parsed = await parseJsonBody(request, LoginSchema);
  if ('error' in parsed) return parsed.error;

  const { email, password } = parsed.data;

  const user = await withPublicDb(async (client) => {
    const res = await client.query<AuthLookupRow>('SELECT * FROM authenticate_user_lookup($1)', [
      email,
    ]);
    return res.rows[0] ?? null;
  });

  if (!user) {
    return jsonError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    return jsonError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const session: SessionContext = {
    userId: user.id,
    agencyId: user.agency_id,
    agencyName: user.agency_name,
    agencySlug: user.agency_slug,
    agencyTimezone: user.agency_timezone,
    role: user.role,
    fullName: user.full_name,
    email: user.email,
  };

  const token = await signSessionToken(session);
  const response = jsonOk({ user: session });
  attachSessionCookie(response, token);
  return response;
}
