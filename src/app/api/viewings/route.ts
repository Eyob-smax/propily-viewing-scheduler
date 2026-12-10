import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { isPgErrorCode, withRls } from '@/lib/db';
import { isValidUuid, jsonError, jsonOk, parseJsonBody } from '@/lib/http';
import { issueMagicLink } from '@/lib/magic-links';
import { evaluateManualSlotTravelWarning, VIEWING_DURATION_MINUTES } from '@/lib/suggestions';
import {
  addMinutesUtc,
  getLocalDayUtcBounds,
  InvalidLocalTimeError,
  localWallTimeToUtc,
} from '@/lib/timezone';
import {
  fetchViewingById,
  serializeViewing,
  VIEWING_SELECT_SQL,
  type ViewingRow,
} from '@/lib/viewings';

const CreateViewingSchema = z
  .object({
    propertyId: z.string().uuid(),
    agentId: z.string().uuid().optional(),
    applicantName: z.string().trim().min(1).max(120),
    applicantEmail: z.string().trim().email().max(180),
    applicantPhone: z.string().trim().max(40).optional().default(''),
    notes: z.string().trim().max(1000).optional().default(''),
    status: z.enum(['pending', 'confirmed']).optional().default('pending'),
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
    localEndTime: z
      .string()
      .regex(/^\d{2}:\d{2}$/)
      .optional(),
    durationMinutes: z.number().int().min(15).max(240).optional(),
  })
  .refine((data) => Boolean(data.startsAt) || Boolean(data.localDate && data.localStartTime), {
    message: 'Provide either startsAt or localDate + localStartTime.',
  });

export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const fromParam = searchParams.get('from');
  const toParam = searchParams.get('to');
  const dateParam = searchParams.get('date');
  const agentIdParam = searchParams.get('agentId');
  const propertyIdParam = searchParams.get('propertyId');
  const includeCancelled = searchParams.get('includeCancelled') === 'true';

  if (agentIdParam) {
    if (!isValidUuid(agentIdParam)) {
      return jsonError(400, 'VALIDATION_ERROR', 'Invalid agentId.');
    }
    if (auth.session.role === 'agent' && agentIdParam !== auth.session.userId) {
      return jsonError(403, 'FORBIDDEN', 'Agents may only view their own diary.');
    }
  }

  if (propertyIdParam && !isValidUuid(propertyIdParam)) {
    return jsonError(400, 'VALIDATION_ERROR', 'Invalid propertyId.');
  }

  let rangeFrom: Date | null = fromParam ? new Date(fromParam) : null;
  let rangeTo: Date | null = toParam ? new Date(toParam) : null;

  if (dateParam) {
    try {
      const bounds = getLocalDayUtcBounds(dateParam, auth.session.agencyTimezone);
      rangeFrom = bounds.startUtc;
      rangeTo = bounds.endUtc;
    } catch (err) {
      if (err instanceof InvalidLocalTimeError) {
        return jsonError(400, 'INVALID_DATE', err.message);
      }
      throw err;
    }
  }

  if (rangeFrom && Number.isNaN(rangeFrom.getTime())) {
    return jsonError(400, 'VALIDATION_ERROR', 'Invalid from timestamp.');
  }
  if (rangeTo && Number.isNaN(rangeTo.getTime())) {
    return jsonError(400, 'VALIDATION_ERROR', 'Invalid to timestamp.');
  }

  const rows = await withRls(auth.session, async (client) => {
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (!includeCancelled) {
      conditions.push(`v.status <> 'cancelled'`);
    }
    if (rangeFrom) {
      values.push(rangeFrom.toISOString());
      conditions.push(`v.ends_at > $${values.length}`);
    }
    if (rangeTo) {
      values.push(rangeTo.toISOString());
      conditions.push(`v.starts_at < $${values.length}`);
    }
    if (agentIdParam) {
      values.push(agentIdParam);
      conditions.push(`v.agent_id = $${values.length}`);
    }
    if (propertyIdParam) {
      values.push(propertyIdParam);
      conditions.push(`v.property_id = $${values.length}`);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await client.query<ViewingRow>(
      `${VIEWING_SELECT_SQL} ${whereSql} ORDER BY v.starts_at ASC`,
      values,
    );
    return res.rows;
  });

  return jsonOk({
    viewings: rows.map((row) => serializeViewing(row, auth.session.agencyTimezone)),
  });
}

export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (auth.error) return auth.error;

  if (auth.session.role === 'landlord') {
    return jsonError(403, 'FORBIDDEN', 'Landlords have read-only access.');
  }

  const parsed = await parseJsonBody(request, CreateViewingSchema);
  if ('error' in parsed) return parsed.error;
  const body = parsed.data;

  const targetAgentId =
    body.agentId ?? (auth.session.role === 'agent' ? auth.session.userId : null);
  if (!targetAgentId) {
    return jsonError(400, 'VALIDATION_ERROR', 'agentId is required when booking as Agency Admin.');
  }
  if (auth.session.role === 'agent' && targetAgentId !== auth.session.userId) {
    return jsonError(403, 'FORBIDDEN', 'Agents may only book viewings into their own diary.');
  }

  let startsAt: Date;
  let endsAt: Date;
  try {
    if (body.localDate && body.localStartTime) {
      startsAt = localWallTimeToUtc(
        body.localDate,
        body.localStartTime,
        auth.session.agencyTimezone,
      );
      if (body.durationMinutes !== undefined) {
        endsAt = addMinutesUtc(startsAt, body.durationMinutes);
      } else if (body.localEndTime) {
        endsAt = localWallTimeToUtc(body.localDate, body.localEndTime, auth.session.agencyTimezone);
      } else {
        endsAt = addMinutesUtc(startsAt, VIEWING_DURATION_MINUTES);
      }
    } else {
      startsAt = new Date(body.startsAt!);
      endsAt = body.endsAt
        ? new Date(body.endsAt)
        : addMinutesUtc(startsAt, body.durationMinutes ?? VIEWING_DURATION_MINUTES);
    }
  } catch (err) {
    if (err instanceof InvalidLocalTimeError) {
      return jsonError(400, 'INVALID_LOCAL_TIME', err.message);
    }
    throw err;
  }

  const durationMins = (endsAt.getTime() - startsAt.getTime()) / 60_000;
  if (
    Number.isNaN(startsAt.getTime()) ||
    Number.isNaN(endsAt.getTime()) ||
    endsAt <= startsAt ||
    durationMins < 15 ||
    durationMins > 240
  ) {
    return jsonError(
      400,
      'INVALID_SLOT',
      'Viewing duration must be between 15 minutes and 4 hours.',
    );
  }

  const origin = new URL(request.url).origin;

  try {
    const created = await withRls(auth.session, async (client) => {
      const propRes = await client.query<{
        id: string;
        title: string;
        lat: number;
        lng: number;
      }>(`SELECT id, title, lat, lng FROM properties WHERE id = $1 LIMIT 1`, [body.propertyId]);
      const prop = propRes.rows[0];
      if (!prop) {
        return { kind: 'not_found' as const, entity: 'Property' };
      }

      const agentRes = await client.query<{ id: string }>(
        `SELECT id FROM users WHERE id = $1 AND role = 'agent' LIMIT 1`,
        [targetAgentId],
      );
      if (!agentRes.rows[0]) {
        return { kind: 'not_found' as const, entity: 'Agent' };
      }

      // Compute travel warning on same day before insert
      const dayStart = addMinutesUtc(startsAt, -12 * 60);
      const dayEnd = addMinutesUtc(endsAt, 12 * 60);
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
           AND v.status <> 'cancelled'
           AND v.ends_at > $2
           AND v.starts_at < $3`,
        [targetAgentId, dayStart.toISOString(), dayEnd.toISOString()],
      );

      const travelWarning = evaluateManualSlotTravelWarning({
        targetProperty: { id: prop.id, title: prop.title, lat: prop.lat, lng: prop.lng },
        startsAt,
        endsAt,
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

      const lockKeys = [`property:${body.propertyId}`, `agent:${targetAgentId}`].sort();
      await client.query(
        `SELECT
           pg_advisory_xact_lock(('x' || substr(md5($1), 1, 16))::bit(64)::bigint),
           pg_advisory_xact_lock(('x' || substr(md5($2), 1, 16))::bit(64)::bigint)`,
        lockKeys,
      );

      const insertRes = await client.query<{ id: string }>(
        `INSERT INTO viewings (
           agency_id, property_id, agent_id,
           applicant_name, applicant_email, applicant_phone,
           starts_at, ends_at, status, notes, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id`,
        [
          auth.session.agencyId,
          body.propertyId,
          targetAgentId,
          body.applicantName,
          body.applicantEmail,
          body.applicantPhone,
          startsAt.toISOString(),
          endsAt.toISOString(),
          body.status,
          body.notes,
          auth.session.userId,
        ],
      );

      const viewingId = insertRes.rows[0]!.id;
      const magic = await issueMagicLink({
        client,
        agencyId: auth.session.agencyId,
        viewingId,
        requestOrigin: origin,
      });

      const viewing = await fetchViewingById(client, viewingId, auth.session.agencyTimezone);

      return {
        kind: 'ok' as const,
        viewing: viewing!,
        magicToken: magic.token,
        magicLinkUrl: magic.url,
        magicLinkExpiresAt: magic.expiresAt,
        travelWarning,
      };
    });

    if (created.kind === 'not_found') {
      return jsonError(404, 'NOT_FOUND', `${created.entity} not found.`);
    }

    return jsonOk(
      {
        viewing: created.viewing,
        magicToken: created.magicToken,
        magicLinkUrl: created.magicLinkUrl,
        magicLinkExpiresAt: created.magicLinkExpiresAt,
        travelWarning: created.travelWarning,
      },
      201,
    );
  } catch (err) {
    if (isPgErrorCode(err, '23P01') || isPgErrorCode(err, '40P01') || isPgErrorCode(err, '40001')) {
      return jsonError(
        409,
        'SLOT_CONFLICT',
        'This slot was just booked — either the property or the agent already has a viewing at that time.',
      );
    }
    if (isPgErrorCode(err, '42501')) {
      return jsonError(403, 'FORBIDDEN', 'You do not have permission to create this viewing.');
    }
    throw err;
  }
}
