import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';
import type { SessionContext, UserRole } from './db';
import { jsonError } from './http';

export const SESSION_COOKIE_NAME = 'propily_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET || 'propily-dev-session-secret-change-in-production-32chars';
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(session: SessionContext): Promise<string> {
  return new SignJWT({
    userId: session.userId,
    agencyId: session.agencyId,
    agencyName: session.agencyName,
    agencySlug: session.agencySlug,
    agencyTimezone: session.agencyTimezone,
    role: session.role,
    fullName: session.fullName,
    email: session.email,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(session.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<SessionContext | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      algorithms: ['HS256'],
    });
    if (
      typeof payload.userId !== 'string' ||
      typeof payload.agencyId !== 'string' ||
      typeof payload.agencyName !== 'string' ||
      typeof payload.agencySlug !== 'string' ||
      typeof payload.agencyTimezone !== 'string' ||
      typeof payload.role !== 'string' ||
      typeof payload.fullName !== 'string' ||
      typeof payload.email !== 'string'
    ) {
      return null;
    }
    if (
      payload.role !== 'agency_admin' &&
      payload.role !== 'agent' &&
      payload.role !== 'landlord'
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      agencyId: payload.agencyId,
      agencyName: payload.agencyName,
      agencySlug: payload.agencySlug,
      agencyTimezone: payload.agencyTimezone,
      role: payload.role as UserRole,
      fullName: payload.fullName,
      email: payload.email,
    };
  } catch {
    return null;
  }
}

function extractCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function getSessionFromRequest(request?: Request): Promise<SessionContext | null> {
  if (request) {
    const authHeader = request.headers.get('authorization');
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) return verifySessionToken(token);
    }

    const cookieHeader = request.headers.get('cookie');
    const cookieToken = extractCookieValue(cookieHeader, SESSION_COOKIE_NAME);
    if (cookieToken) {
      return verifySessionToken(cookieToken);
    }
  }

  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (token) {
      return verifySessionToken(token);
    }
  } catch {
    // cookies() is unavailable outside Next.js request async storage (e.g. direct unit calls)
  }

  return null;
}

export async function requireSession(
  request: Request,
): Promise<{ session: SessionContext; error?: never } | { session?: never; error: NextResponse }> {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return {
      error: jsonError(401, 'UNAUTHENTICATED', 'Please sign in to access this resource.'),
    };
  }
  return { session };
}

export function attachSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
    secure: process.env.COOKIE_SECURE === 'true',
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    secure: process.env.COOKIE_SECURE === 'true',
  });
}
