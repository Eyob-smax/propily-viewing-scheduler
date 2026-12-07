import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { isPgErrorCode, withRls } from '@/lib/db';
import { isValidUuid, jsonError, jsonOk, parseJsonBody } from '@/lib/http';
import { evaluateManualSlotTravelWarning, VIEWING_DURATION_MINUTES } from '@/lib/suggestions';
import { addMinutesUtc, InvalidLocalTimeError, localWallTimeToUtc } from '@/lib/timezone';
import { fetchViewingById } from '@/lib/viewings';

const UpdateViewingSchema = z.object({
  agentId: z.string().uuid().optional(),
  status: z.enum(['pending', 'confirmed', 'cancelled']).optional(),
  notes: z.string().trim().max(1000).optional(),
  startsAt: z.string().datetime().optional(),
  endsAt: z.string().datetime().optional(),
  localDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  localStartTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional(),
});

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireSession(request);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return jsonError(404, 'NOT_FOUND', 'Viewing not found.');
  }

  const viewing = await withRls(auth.session, (client) =>
    fetchViewingById(client, id, auth.session.agencyTimezone),
  );

  if (!viewing) {
    return jsonError(404, 'NOT_FOUND', 'Viewing not found.');
  }

  return jsonOk({ viewing });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireSession(request);
  if (auth.error) return auth.error;

  if (auth.session.role === 'landlord') {
    return jsonError(403, 'FORBIDDEN', 'Landlords have read-only access.');
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return jsonError(404, 'NOT_FOUND', 'Viewing not found.');
  }

  const parsed = await parseJsonBody(request, UpdateViewingSchema);
  if ('error' in parsed) return parsed.error;
  const body = parsed.data;

  if (auth.session.role === 'agent' && body.agentId && body.agentId !== auth.session.userId) {
    return jsonError(403, 'FORBIDDEN', 'Agents cannot reassign viewings to another agent.');
  }

  let newStartsAt: Date | null = null;
  let newEndsAt: Date | null = null;

  try {
    if (body.localDate && body.localStartTime) {
      newStartsAt = localWallTimeToUtc(
        body.localDate,
        body.localStartTime,
        auth.session.agencyTimezone,
      );
      newEndsAt = addMinutesUtc(newStartsAt, VIEWING_DURATION_MINUTES);
    } else if (body.startsAt) {
      newStartsAt = new Date(body.startsAt);
      newEndsAt = body.endsAt
        ? new Date(body.endsAt)
        : addMinutesUtc(newStartsAt, VIEWING_DURATION_MINUTES);
    }
  } catch (err) {
    if (err instanceof InvalidLocalTimeError) {
      return jsonError(400, 'INVALID_LOCAL_TIME', err.message);
    }
    throw err;
  }

  if (newStartsAt && newEndsAt) {
    if (
      Number.isNaN(newStartsAt.getTime()) ||
      Number.isNaN(newEndsAt.getTime()) ||
      newEndsAt <= newStartsAt
    ) {
      return jsonError(400, 'INVALID_SLOT', 'Viewing end time must be after start time.');
    }
  }

  try {
    const updated = await withRls(auth.session, async (client) => {
      const existing = await fetchViewingById(client, id, auth.session.agencyTimezone);
      if (!existing) {
        return { kind: 'not_found' as const };
      }

      const targetAgentId = body.agentId ?? existing.agentId;
      if (body.agentId && body.agentId !== existing.agentId) {
        const agentCheck = await client.query<{ id: string }>(
          `SELECT id FROM users WHERE id = $1 AND role = 'agent' LIMIT 1`,
          [body.agentId],
        );
        if (!agentCheck.rows[0]) {
          return { kind: 'agent_not_found' as const };
        }
      }

      const finalStartsAt = newStartsAt ?? new Date(existing.startsAt);
      const finalEndsAt = newEndsAt ?? new Date(existing.endsAt);
      const finalStatus = body.status ?? existing.status;
      const finalNotes = body.notes ?? existing.notes;

      let travelWarning: string | null = null;
      if (finalStatus !== 'cancelled' && (newStartsAt || body.agentId)) {
        const dayStart = addMinutesUtc(finalStartsAt, -12 * 60);
        const dayEnd = addMinutesUtc(finalEndsAt, 12 * 60);
        const nearbyRes = await client.query<{
          id: string;
          property_id: string;
          property_title: string;
          lat: number;
          lng: number;
          starts_at: Date;
          ends_at: Date;
        }>(
          `SELECT v.id, v.property_id, p.title AS property_title, p.lat, p.lng, v.starts_at, v.ends_at
           FROM viewings v
           JOIN properties p ON p.id = v.property_id
           WHERE v.agent_id = $1
             AND v.id <> $2
             AND v.status <> 'cancelled'
             AND v.ends_at > $3
             AND v.starts_at < $4`,
          [targetAgentId, id, dayStart.toISOString(), dayEnd.toISOString()],
        );

        travelWarning = evaluateManualSlotTravelWarning({
          targetProperty: {
            id: existing.propertyId,
            title: existing.propertyTitle,
            lat: existing.propertyLat,
            lng: existing.propertyLng,
          },
          startsAt: finalStartsAt,
          endsAt: finalEndsAt,
          agentExistingViewings: nearbyRes.rows.map((r) => ({
            viewingId: r.id,
            propertyId: r.property_id,
            propertyTitle: r.property_title,
            lat: r.lat,
            lng: r.lng,
            startsAt: r.starts_at,
            endsAt: r.ends_at,
          })),
        });
      }

      const lockKeys = [`property:${existing.propertyId}`, `agent:${targetAgentId}`].sort();
      await client.query(
        `SELECT
           pg_advisory_xact_lock(('x' || substr(md5($1), 1, 16))::bit(64)::bigint),
           pg_advisory_xact_lock(('x' || substr(md5($2), 1, 16))::bit(64)::bigint)`,
        lockKeys,
      );

      await client.query(
        `UPDATE viewings
         SET agent_id = $1, starts_at = $2, ends_at = $3, status = $4, notes = $5
         WHERE id = $6`,
        [
          targetAgentId,
          finalStartsAt.toISOString(),
          finalEndsAt.toISOString(),
          finalStatus,
          finalNotes,
          id,
        ],
      );

      const viewing = await fetchViewingById(client, id, auth.session.agencyTimezone);
      return { kind: 'ok' as const, viewing: viewing!, travelWarning };
    });

    if (updated.kind === 'not_found') {
      return jsonError(404, 'NOT_FOUND', 'Viewing not found.');
    }
    if (updated.kind === 'agent_not_found') {
      return jsonError(404, 'NOT_FOUND', 'Target agent not found.');
    }

    return jsonOk({ viewing: updated.viewing, travelWarning: updated.travelWarning });
  } catch (err) {
    if (isPgErrorCode(err, '23P01') || isPgErrorCode(err, '40P01') || isPgErrorCode(err, '40001')) {
      return jsonError(
        409,
        'SLOT_CONFLICT',
        'Moving to this slot conflicts with an existing viewing for this property or agent.',
      );
    }
    if (isPgErrorCode(err, '42501')) {
      return jsonError(403, 'FORBIDDEN', 'You do not have permission to update this viewing.');
    }
    throw err;
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireSession(request);
  if (auth.error) return auth.error;

  if (auth.session.role !== 'agency_admin') {
    return jsonError(
      403,
      'FORBIDDEN',
      'Only Agency Admins can delete viewings; use cancel instead.',
    );
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return jsonError(404, 'NOT_FOUND', 'Viewing not found.');
  }

  const deleted = await withRls(auth.session, async (client) => {
    const res = await client.query('DELETE FROM viewings WHERE id = $1 RETURNING id', [id]);
    return res.rows.length > 0;
  });

  if (!deleted) {
    return jsonError(404, 'NOT_FOUND', 'Viewing not found.');
  }

  return jsonOk({ deleted: true, id });
}
