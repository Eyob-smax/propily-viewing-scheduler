import { withPublicDb } from '@/lib/db';
import { jsonError, jsonOk } from '@/lib/http';
import { hashMagicToken } from '@/lib/magic-links';
import {
  mapMagicLinkPgError,
  serializeMagicInspection,
  type MagicInspectRow,
} from '@/lib/magic-link-api';

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  if (!token || token.length < 16) {
    return jsonError(
      404,
      'MAGIC_LINK_INVALID',
      'This viewing link is invalid. Please contact your estate agent for a fresh link.',
    );
  }

  const tokenHash = hashMagicToken(token);

  try {
    const row = await withPublicDb(async (client) => {
      const res = await client.query<MagicInspectRow>('SELECT * FROM magic_link_inspect($1)', [
        tokenHash,
      ]);
      return res.rows[0] ?? null;
    });

    if (!row) {
      return jsonError(404, 'MAGIC_LINK_INVALID', 'This viewing link is invalid.');
    }

    return jsonOk({ viewing: serializeMagicInspection(row) });
  } catch (err) {
    const mapped = mapMagicLinkPgError(err);
    if (mapped) return mapped;
    throw err;
  }
}
