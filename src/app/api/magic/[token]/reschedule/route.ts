import { z } from 'zod';
import { withPublicDb } from '@/lib/db';
import { jsonError, jsonOk, parseJsonBody } from '@/lib/http';
import { hashMagicToken } from '@/lib/magic-links';
import {
  mapMagicLinkPgError,
  serializeMagicInspection,
  type MagicInspectRow,
} from '@/lib/magic-link-api';
import { VIEWING_DURATION_MINUTES } from '@/lib/suggestions';
import { addMinutesUtc, InvalidLocalTimeError, localWallTimeToUtc } from '@/lib/timezone';

const RescheduleSchema = z
  .object({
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
  })
  .refine((data) => Boolean(data.startsAt) || Boolean(data.localDate && data.localStartTime), {
    message: 'Provide either startsAt or localDate + localStartTime.',
  });

export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  if (!token || token.length < 16) {
    return jsonError(404, 'MAGIC_LINK_INVALID', 'This viewing link is invalid.');
  }

  const parsed = await parseJsonBody(request, RescheduleSchema);
  if ('error' in parsed) return parsed.error;
  const body = parsed.data;

  const tokenHash = hashMagicToken(token);

  try {
    const viewing = await withPublicDb(async (client) => {
      const inspectBefore = await client.query<MagicInspectRow>(
        'SELECT * FROM magic_link_inspect($1)',
        [tokenHash],
      );
      const current = inspectBefore.rows[0];
      if (!current) return null;

      let startsAt: Date;
      let endsAt: Date;
      if (body.localDate && body.localStartTime) {
        startsAt = localWallTimeToUtc(body.localDate, body.localStartTime, current.agency_timezone);
        endsAt = addMinutesUtc(startsAt, VIEWING_DURATION_MINUTES);
      } else {
        startsAt = new Date(body.startsAt!);
        endsAt = body.endsAt
          ? new Date(body.endsAt)
          : addMinutesUtc(startsAt, VIEWING_DURATION_MINUTES);
      }

      await client.query('SELECT * FROM magic_link_reschedule($1, $2, $3)', [
        tokenHash,
        startsAt.toISOString(),
        endsAt.toISOString(),
      ]);

      const inspectAfter = await client.query<MagicInspectRow>(
        'SELECT * FROM magic_link_inspect($1)',
        [tokenHash],
      );
      return inspectAfter.rows[0] ?? null;
    });

    if (!viewing) {
      return jsonError(404, 'MAGIC_LINK_INVALID', 'This viewing link is invalid.');
    }

    return jsonOk({ viewing: serializeMagicInspection(viewing) });
  } catch (err) {
    if (err instanceof InvalidLocalTimeError) {
      return jsonError(400, 'INVALID_LOCAL_TIME', err.message);
    }
    const mapped = mapMagicLinkPgError(err);
    if (mapped) return mapped;
    throw err;
  }
}
