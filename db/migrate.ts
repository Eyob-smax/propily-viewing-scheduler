import fs from 'node:fs/promises';
import path from 'node:path';
import { Pool } from 'pg';

export function resolveAdminDatabaseUrl(): string {
  return (
    process.env.ADMIN_DATABASE_URL ||
    process.env.DATABASE_URL ||
    'postgres://postgres:postgres@127.0.0.1:5436/viewing_scheduler'
  );
}

export async function runMigrations(externalPool?: Pool): Promise<string[]> {
  const pool = externalPool ?? new Pool({ connectionString: resolveAdminDatabaseUrl() });
  const shouldClose = !externalPool;
  const applied: string[] = [];

  try {
    const migrationsDir = path.resolve(process.cwd(), 'db/migrations');
    const entries = await fs.readdir(migrationsDir);
    const sqlFiles = entries.filter((name) => name.endsWith('.sql')).sort();

    await pool.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      );
    `);

    const existing = await pool.query<{ filename: string }>(
      'SELECT filename FROM schema_migrations',
    );
    const alreadyApplied = new Set(existing.rows.map((r) => r.filename));

    for (const file of sqlFiles) {
      if (alreadyApplied.has(file)) continue;
      const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
        await client.query('COMMIT');
        applied.push(file);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    }

    return applied;
  } finally {
    if (shouldClose) {
      await pool.end();
    }
  }
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Boolean(process.argv[1]) &&
  /(?:^|[\\/])migrate\.(?:ts|js|cjs|mjs)$/.test(process.argv[1]!);

if (isDirectRun) {
  runMigrations()
    .then((applied) => {
      if (applied.length === 0) {
        console.log('Database migrations up to date.');
      } else {
        console.log(`Applied migrations: ${applied.join(', ')}`);
      }
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
