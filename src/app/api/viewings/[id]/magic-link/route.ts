import { requireSession } from '@/lib/auth';
import { isPgErrorCode, withRls } from '@/lib/db';
import { isValidUuid, jsonError, jsonOk } from '@/lib/http';
import { issueMagicLink } from '@/lib/magic-links';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireSession(request);
  if (auth.error) return auth.error;

  if (auth.session.role === 'landlord') {
    return jsonError(403, 'FORBIDDEN', 'Landlords have read-only access.');
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return jsonError(404, 'NOT_FOUND', 'Viewing not found.');
  }

  const origin = new URL(request.url).origin;

  try {
    const magic = await withRls(auth.session, async (client) => {
      const existing = await client.query<{ id: string }>(
        `SELECT id FROM viewings WHERE id = $1 LIMIT 1`,
        [id],
      );
      if (!existing.rows[0]) return null;

      return issueMagicLink({
        client,
        agencyId: auth.session.agencyId,
        viewingId: id,
        revokeExisting: true,
        requestOrigin: origin,
      });
    });

    if (!magic) {
      return jsonError(404, 'NOT_FOUND', 'Viewing not found.');
    }

    return jsonOk({
      magicToken: magic.token,
      magicLinkUrl: magic.url,
      expiresAt: magic.expiresAt,
    });
  } catch (err) {
    if (isPgErrorCode(err, '42501')) {
      return jsonError(403, 'FORBIDDEN', 'You do not have permission to issue a magic link.');
    }
    throw err;
  }
}
