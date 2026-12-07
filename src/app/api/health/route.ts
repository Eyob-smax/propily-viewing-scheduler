import { getPool } from '@/lib/db';
import { jsonError, jsonOk } from '@/lib/http';

export async function GET() {
  try {
    await getPool().query('SELECT 1');
    return jsonOk({
      status: 'ok',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch {
    return jsonError(503, 'DATABASE_UNAVAILABLE', 'Database connection failed.');
  }
}
