import { DateTime } from 'luxon';
import { getPool } from '@/lib/db';
import { jsonError, jsonOk } from '@/lib/http';

export async function GET() {
  try {
    await getPool().query('SELECT 1');
    const nowUk = DateTime.now().setZone('Europe/London').setLocale('en-GB');
    const offsetName = nowUk.offsetNameShort || (nowUk.isInDST ? 'BST' : 'GMT');
    return jsonOk({
      status: 'ok',
      database: 'connected',
      timezone: 'Europe/London',
      timestamp: nowUk.toISO(),
      ukTime: `${nowUk.toFormat('HH:mm:ss')} ${offsetName}`,
    });
  } catch {
    return jsonError(503, 'DATABASE_UNAVAILABLE', 'Database connection failed.');
  }
}
