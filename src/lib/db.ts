import { Pool, type PoolClient } from 'pg';

export type UserRole = 'agency_admin' | 'agent' | 'landlord';

export interface SessionContext {
  userId: string;
  agencyId: string;
  agencyName: string;
  agencySlug: string;
  agencyTimezone: string;
  role: UserRole;
  fullName: string;
  email: string;
}

const globalForDb = globalThis as typeof globalThis & {
  __propilyAppPool?: Pool;
  __propilyAdminPool?: Pool;
};

function getAppDatabaseUrl(): string {
  return (
    process.env.DATABASE_URL || 'postgres://app_user:app_password@127.0.0.1:5436/viewing_scheduler'
  );
}

function getAdminDatabaseUrl(): string {
  return (
    process.env.ADMIN_DATABASE_URL ||
    process.env.DATABASE_URL ||
    'postgres://postgres:postgres@127.0.0.1:5436/viewing_scheduler'
  );
}

export function getPool(): Pool {
  if (!globalForDb.__propilyAppPool) {
    globalForDb.__propilyAppPool = new Pool({
      connectionString: getAppDatabaseUrl(),
      max: 25,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
  }
  return globalForDb.__propilyAppPool;
}

export function getAdminPool(): Pool {
  if (!globalForDb.__propilyAdminPool) {
    globalForDb.__propilyAdminPool = new Pool({
      connectionString: getAdminDatabaseUrl(),
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
  }
  return globalForDb.__propilyAdminPool;
}

export async function withRls<T>(
  session: Pick<SessionContext, 'agencyId' | 'userId' | 'role' | 'fullName'>,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `SELECT
         set_config('app.agency_id', $1, true),
         set_config('app.user_id', $2, true),
         set_config('app.role', $3, true),
         set_config('app.actor_type', 'user', true),
         set_config('app.actor_label', $4, true)`,
      [session.agencyId, session.userId, session.role, session.fullName],
    );
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function withPublicDb<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export function isPgErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === code
  );
}

export function getPgErrorMessage(error: unknown): string | null {
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const msg = (error as { message?: unknown }).message;
    return typeof msg === 'string' ? msg : null;
  }
  return null;
}

export async function closePools(): Promise<void> {
  if (globalForDb.__propilyAppPool) {
    await globalForDb.__propilyAppPool.end();
    globalForDb.__propilyAppPool = undefined;
  }
  if (globalForDb.__propilyAdminPool) {
    await globalForDb.__propilyAdminPool.end();
    globalForDb.__propilyAdminPool = undefined;
  }
}
