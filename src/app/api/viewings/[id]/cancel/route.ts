import { requireSession } from '@/lib/auth';
import { isPgErrorCode, withRls } from '@/lib/db';
import { isValidUuid, jsonError, jsonOk } from '@/lib/http';
import { fetchViewingById } from '@/lib/viewings';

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

  try {
    const viewing = await withRls(auth.session, async (client) => {
      const updateRes = await client.query(
        `UPDATE viewings SET status = 'cancelled' WHERE id = $1 RETURNING id`,
        [id],
      );
      if (updateRes.rows.length === 0) return null;
      return fetchViewingById(client, id, auth.session.agencyTimezone);
    });

    if (!viewing) {
      return jsonError(404, 'NOT_FOUND', 'Viewing not found.');
    }

    return jsonOk({ viewing });
  } catch (err) {
    if (isPgErrorCode(err, '42501')) {
      return jsonError(403, 'FORBIDDEN', 'You do not have permission to cancel this viewing.');
    }
    throw err;
  }
}
