import { withPublicDb } from '@/lib/db';
import { jsonError, jsonOk } from '@/lib/http';
import { hashMagicToken } from '@/lib/magic-links';
import {
  mapMagicLinkPgError,
  serializeMagicInspection,
  type MagicInspectRow,
} from '@/lib/magic-link-api';

export async function POST(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  if (!token || token.length < 16) {
    return jsonError(404, 'MAGIC_LINK_INVALID', 'This viewing link is invalid.');
  }

  const tokenHash = hashMagicToken(token);

  try {
    const viewing = await withPublicDb(async (client) => {
      await client.query('SELECT * FROM magic_link_confirm($1)', [tokenHash]);
      const inspectRes = await client.query<MagicInspectRow>(
        'SELECT * FROM magic_link_inspect($1)',
        [tokenHash],
      );
      return inspectRes.rows[0] ?? null;
    });

    if (!viewing) {
      return jsonError(404, 'MAGIC_LINK_INVALID', 'This viewing link is invalid.');
    }

    return jsonOk({ viewing: serializeMagicInspection(viewing) });
  } catch (err) {
    const mapped = mapMagicLinkPgError(err);
    if (mapped) return mapped;
    throw err;
  }
}
