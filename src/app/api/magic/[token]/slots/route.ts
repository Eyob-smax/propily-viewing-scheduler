import { withPublicDb } from '@/lib/db';
import { jsonError, jsonOk } from '@/lib/http';
import { hashMagicToken } from '@/lib/magic-links';
import { mapMagicLinkPgError, type MagicInspectRow } from '@/lib/magic-link-api';
import { findValidSlotsForAgent, type AgentViewingStop } from '@/lib/suggestions';
import { getLocalDayUtcBounds, InvalidLocalTimeError } from '@/lib/timezone';

interface DayContextRow {
  conflict_kind: 'property' | 'agent';
  starts_at: Date;
  ends_at: Date;
  property_id: string;
  lat: number;
  lng: number;
}

export async function GET(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  if (!token || token.length < 16) {
    return jsonError(404, 'MAGIC_LINK_INVALID', 'This viewing link is invalid.');
  }

  const { searchParams } = new URL(request.url);
  const dateParam = searchParams.get('date') ?? '';
  const tokenHash = hashMagicToken(token);

  try {
    const result = await withPublicDb(async (client) => {
      const inspectRes = await client.query<MagicInspectRow>(
        'SELECT * FROM magic_link_inspect($1)',
        [tokenHash],
      );
      const info = inspectRes.rows[0];
      if (!info) return null;

      if (info.status === 'cancelled') {
        return { kind: 'cancelled' as const };
      }

      const bounds = getLocalDayUtcBounds(dateParam, info.agency_timezone);
      const contextRes = await client.query<DayContextRow>(
        'SELECT * FROM magic_link_day_context($1, $2, $3)',
        [tokenHash, bounds.startUtc.toISOString(), bounds.endUtc.toISOString()],
      );

      const propertyBusySlots = contextRes.rows
        .filter((r) => r.conflict_kind === 'property')
        .map((r) => ({ startsAt: r.starts_at, endsAt: r.ends_at }));

      const agentStops: AgentViewingStop[] = contextRes.rows
        .filter((r) => r.conflict_kind === 'agent')
        .map((r, idx) => ({
          viewingId: `busy-${idx}`,
          propertyId: r.property_id,
          propertyTitle: 'Existing viewing',
          lat: r.lat,
          lng: r.lng,
          startsAt: r.starts_at,
          endsAt: r.ends_at,
        }));

      const slots = findValidSlotsForAgent({
        targetProperty: {
          id: info.viewing_id,
          title: info.property_title,
          address: info.property_address,
          postcode: info.property_postcode,
          lat: info.property_lat,
          lng: info.property_lng,
        },
        agent: {
          id: 'assigned-agent',
          fullName: info.agent_first_name,
          workStartTime: info.agent_work_start,
          workEndTime: info.agent_work_end,
          workDays: info.agent_work_days,
          existingViewings: agentStops,
        },
        localDate: dateParam,
        zone: info.agency_timezone,
        propertyBusySlots,
      });

      return {
        kind: 'ok' as const,
        date: dateParam,
        timezone: info.agency_timezone,
        slots: slots.map((s) => ({
          startsAt: s.startsAt.toISOString(),
          endsAt: s.endsAt.toISOString(),
          localStartTime: s.localStartTime,
          localEndTime: s.localEndTime,
          offsetName: s.offsetName,
        })),
      };
    });

    if (!result) {
      return jsonError(404, 'MAGIC_LINK_INVALID', 'This viewing link is invalid.');
    }
    if (result.kind === 'cancelled') {
      return jsonError(409, 'VIEWING_CANCELLED', 'Cancelled viewings cannot be rescheduled.');
    }

    return jsonOk({
      date: result.date,
      timezone: result.timezone,
      slots: result.slots,
    });
  } catch (err) {
    if (err instanceof InvalidLocalTimeError) {
      return jsonError(400, 'INVALID_DATE', err.message);
    }
    const mapped = mapMagicLinkPgError(err);
    if (mapped) return mapped;
    throw err;
  }
}
