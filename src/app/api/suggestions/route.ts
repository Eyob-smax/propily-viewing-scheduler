import { requireSession } from '@/lib/auth';
import { withRls } from '@/lib/db';
import { isValidUuid, jsonError, jsonOk } from '@/lib/http';
import {
  computeSmartSuggestions,
  type AgentViewingStop,
  type SuggestionAgentInput,
} from '@/lib/suggestions';
import { getLocalDayUtcBounds, InvalidLocalTimeError, isDstTransitionDate } from '@/lib/timezone';

export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (auth.error) return auth.error;

  if (auth.session.role === 'landlord') {
    return jsonError(403, 'FORBIDDEN', 'Landlords cannot create or schedule viewings.');
  }

  const { searchParams } = new URL(request.url);
  const propertyId = searchParams.get('propertyId') ?? '';
  const dateParam = searchParams.get('date') ?? '';

  if (!isValidUuid(propertyId)) {
    return jsonError(400, 'VALIDATION_ERROR', 'Valid propertyId is required.');
  }

  let dayBounds: { startUtc: Date; endUtc: Date; durationHours: number };
  try {
    dayBounds = getLocalDayUtcBounds(dateParam, auth.session.agencyTimezone);
  } catch (err) {
    if (err instanceof InvalidLocalTimeError) {
      return jsonError(400, 'INVALID_DATE', err.message);
    }
    throw err;
  }

  const data = await withRls(auth.session, async (client) => {
    const propRes = await client.query<{
      id: string;
      title: string;
      address: string;
      postcode: string;
      lat: number;
      lng: number;
    }>(
      `SELECT id, title, address, postcode, lat, lng
       FROM properties
       WHERE id = $1
       LIMIT 1`,
      [propertyId],
    );
    const property = propRes.rows[0];
    if (!property) return null;

    const busyRes = await client.query<{ starts_at: Date; ends_at: Date }>(
      `SELECT starts_at, ends_at FROM get_property_busy_slots($1, $2, $3)`,
      [propertyId, dayBounds.startUtc.toISOString(), dayBounds.endUtc.toISOString()],
    );

    const agentsRes = await client.query<{
      id: string;
      full_name: string;
      work_start_time: string;
      work_end_time: string;
      work_days: number[];
    }>(
      `SELECT
         id,
         full_name,
         to_char(work_start_time, 'HH24:MI') AS work_start_time,
         to_char(work_end_time, 'HH24:MI') AS work_end_time,
         work_days
       FROM users
       WHERE role = 'agent'
       ORDER BY full_name ASC`,
    );

    const viewingsRes = await client.query<{
      id: string;
      agent_id: string;
      property_id: string;
      property_title: string;
      lat: number;
      lng: number;
      starts_at: Date;
      ends_at: Date;
    }>(
      `SELECT
         v.id,
         v.agent_id,
         v.property_id,
         p.title AS property_title,
         p.lat,
         p.lng,
         v.starts_at,
         v.ends_at
       FROM viewings v
       JOIN properties p ON p.id = v.property_id
       WHERE v.status <> 'cancelled'
         AND v.ends_at > $1
         AND v.starts_at < $2
       ORDER BY v.starts_at ASC`,
      [dayBounds.startUtc.toISOString(), dayBounds.endUtc.toISOString()],
    );

    const viewingsByAgent = new Map<string, AgentViewingStop[]>();
    for (const row of viewingsRes.rows) {
      const list = viewingsByAgent.get(row.agent_id) ?? [];
      list.push({
        viewingId: row.id,
        propertyId: row.property_id,
        propertyTitle: row.property_title,
        lat: row.lat,
        lng: row.lng,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
      });
      viewingsByAgent.set(row.agent_id, list);
    }

    const agents: SuggestionAgentInput[] = agentsRes.rows.map((a) => ({
      id: a.id,
      fullName: a.full_name,
      workStartTime: a.work_start_time,
      workEndTime: a.work_end_time,
      workDays: a.work_days,
      existingViewings: viewingsByAgent.get(a.id) ?? [],
    }));

    const suggestions = computeSmartSuggestions({
      targetProperty: property,
      agents,
      propertyBusySlots: busyRes.rows.map((r) => ({
        startsAt: r.starts_at,
        endsAt: r.ends_at,
      })),
      localDate: dateParam,
      zone: auth.session.agencyTimezone,
      limit: 3,
    });

    return {
      property,
      suggestions,
      dstTransition: isDstTransitionDate(dateParam, auth.session.agencyTimezone),
      dayHours: dayBounds.durationHours,
    };
  });

  if (!data) {
    return jsonError(404, 'NOT_FOUND', 'Property not found.');
  }

  return jsonOk(data);
}
