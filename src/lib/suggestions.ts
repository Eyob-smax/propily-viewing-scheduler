import { estimateTravelMinutes, haversineKm, type GeoPoint } from './geo';
import { DEFAULT_AGENCY_TIMEZONE, localWallTimeToUtc, utcToLocalParts } from './timezone';

export const VIEWING_DURATION_MINUTES = 30;
export const SLOT_STEP_MINUTES = 15;

export interface BusyInterval {
  startsAt: Date;
  endsAt: Date;
}

export interface AgentViewingStop extends GeoPoint {
  viewingId: string;
  propertyId: string;
  propertyTitle: string;
  startsAt: Date;
  endsAt: Date;
}

export interface SuggestionAgentInput {
  id: string;
  fullName: string;
  workStartTime: string; // HH:mm
  workEndTime: string; // HH:mm
  workDays: number[]; // ISO 1..7
  existingViewings: AgentViewingStop[];
}

export interface SuggestionPropertyInput extends GeoPoint {
  id: string;
  title: string;
  address: string;
  postcode: string;
}

export interface RouteStopSummary {
  propertyId: string;
  propertyTitle: string;
  lat: number;
  lng: number;
  startsAt: string;
  endsAt: string;
}

export interface SmartSuggestion {
  agentId: string;
  agentName: string;
  startsAt: string;
  endsAt: string;
  localDate: string;
  localStartTime: string;
  localEndTime: string;
  offsetName: string;
  score: number;
  travelBeforeMinutes: number;
  travelAfterMinutes: number;
  distanceBeforeKm: number | null;
  distanceAfterKm: number | null;
  prevStop: RouteStopSummary | null;
  targetStop: RouteStopSummary;
  nextStop: RouteStopSummary | null;
  reason: string;
}

export interface SlotCandidate {
  startsAt: Date;
  endsAt: Date;
  localStartTime: string;
  localEndTime: string;
  offsetName: string;
  travelBeforeMinutes: number;
  travelAfterMinutes: number;
  prevStop: AgentViewingStop | null;
  nextStop: AgentViewingStop | null;
}

function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart.getTime() < bEnd.getTime() && aEnd.getTime() > bStart.getTime();
}

export function findValidSlotsForAgent(params: {
  targetProperty: SuggestionPropertyInput;
  agent: SuggestionAgentInput;
  localDate: string;
  zone?: string;
  propertyBusySlots: BusyInterval[];
}): SlotCandidate[] {
  const zone = params.zone ?? DEFAULT_AGENCY_TIMEZONE;
  const workStart = localWallTimeToUtc(params.localDate, params.agent.workStartTime, zone);
  const workEnd = localWallTimeToUtc(params.localDate, params.agent.workEndTime, zone);
  const dayOfWeek = utcToLocalParts(workStart, zone).dayOfWeek;

  if (!params.agent.workDays.includes(dayOfWeek)) {
    return [];
  }

  const sortedExisting = [...params.agent.existingViewings].sort(
    (a, b) => a.startsAt.getTime() - b.startsAt.getTime(),
  );

  const slots: SlotCandidate[] = [];
  const durationMs = VIEWING_DURATION_MINUTES * 60_000;
  const stepMs = SLOT_STEP_MINUTES * 60_000;

  for (
    let cursor = workStart.getTime();
    cursor + durationMs <= workEnd.getTime();
    cursor += stepMs
  ) {
    const start = new Date(cursor);
    const end = new Date(cursor + durationMs);

    if (params.propertyBusySlots.some((b) => overlaps(start, end, b.startsAt, b.endsAt))) {
      continue;
    }
    if (sortedExisting.some((v) => overlaps(start, end, v.startsAt, v.endsAt))) {
      continue;
    }

    let prevStop: AgentViewingStop | null = null;
    let nextStop: AgentViewingStop | null = null;

    for (const v of sortedExisting) {
      if (v.endsAt.getTime() <= start.getTime()) {
        prevStop = v;
      } else if (v.startsAt.getTime() >= end.getTime() && !nextStop) {
        nextStop = v;
      }
    }

    const travelBeforeMinutes = prevStop
      ? estimateTravelMinutes(
          { lat: prevStop.lat, lng: prevStop.lng, propertyId: prevStop.propertyId },
          {
            lat: params.targetProperty.lat,
            lng: params.targetProperty.lng,
            propertyId: params.targetProperty.id,
          },
        )
      : 0;

    if (prevStop && prevStop.endsAt.getTime() + travelBeforeMinutes * 60_000 > start.getTime()) {
      continue;
    }

    const travelAfterMinutes = nextStop
      ? estimateTravelMinutes(
          {
            lat: params.targetProperty.lat,
            lng: params.targetProperty.lng,
            propertyId: params.targetProperty.id,
          },
          { lat: nextStop.lat, lng: nextStop.lng, propertyId: nextStop.propertyId },
        )
      : 0;

    if (nextStop && end.getTime() + travelAfterMinutes * 60_000 > nextStop.startsAt.getTime()) {
      continue;
    }

    const startLocal = utcToLocalParts(start, zone);
    const endLocal = utcToLocalParts(end, zone);

    slots.push({
      startsAt: start,
      endsAt: end,
      localStartTime: startLocal.time,
      localEndTime: endLocal.time,
      offsetName: startLocal.offsetName,
      travelBeforeMinutes,
      travelAfterMinutes,
      prevStop,
      nextStop,
    });
  }

  return slots;
}

function scoreCandidate(
  slot: SlotCandidate,
  targetProperty: SuggestionPropertyInput,
  agentViewingCount: number,
  workStartMs: number,
): { score: number; reason: string } {
  let addedTravel = slot.travelBeforeMinutes + slot.travelAfterMinutes;
  if (slot.prevStop && slot.nextStop) {
    const directBetween = estimateTravelMinutes(
      { lat: slot.prevStop.lat, lng: slot.prevStop.lng, propertyId: slot.prevStop.propertyId },
      { lat: slot.nextStop.lat, lng: slot.nextStop.lng, propertyId: slot.nextStop.propertyId },
    );
    addedTravel = Math.max(0, addedTravel - directBetween);
  }

  let idlePenalty = 0;
  if (slot.prevStop) {
    const gapAfterTravel =
      (slot.startsAt.getTime() - slot.prevStop.endsAt.getTime()) / 60_000 -
      slot.travelBeforeMinutes;
    idlePenalty += Math.min(gapAfterTravel, 120) * 0.25;
  } else if (slot.nextStop) {
    const gapBeforeNext =
      (slot.nextStop.startsAt.getTime() - slot.endsAt.getTime()) / 60_000 - slot.travelAfterMinutes;
    idlePenalty += Math.min(gapBeforeNext, 120) * 0.25;
  } else {
    // Empty diary day: slightly favour mid-morning slots (10:00) over 09:00 or 17:00
    const minutesFromStart = (slot.startsAt.getTime() - workStartMs) / 60_000;
    const distanceFromIdeal = Math.abs(minutesFromStart - 60);
    idlePenalty += distanceFromIdeal * 0.1;
  }

  const loadPenalty = agentViewingCount * 8;
  const rawPenalty = addedTravel * 1.6 + idlePenalty + loadPenalty;
  const score = Math.max(1, Math.round(100 - rawPenalty));

  const reasons: string[] = [];
  if (slot.prevStop) {
    if (slot.travelBeforeMinutes === 0) {
      reasons.push(`Same building as ${slot.prevStop.propertyTitle} (0 min travel)`);
    } else {
      reasons.push(`${slot.travelBeforeMinutes} min travel from ${slot.prevStop.propertyTitle}`);
    }
  }
  if (slot.nextStop) {
    if (slot.travelAfterMinutes === 0) {
      reasons.push(`0 min travel before ${slot.nextStop.propertyTitle}`);
    } else {
      reasons.push(`${slot.travelAfterMinutes} min buffer before ${slot.nextStop.propertyTitle}`);
    }
  }
  if (reasons.length === 0) {
    reasons.push('Clear diary window with no prior travel overhead');
  }

  return { score, reason: reasons.join(' · ') };
}

export function computeSmartSuggestions(params: {
  targetProperty: SuggestionPropertyInput;
  agents: SuggestionAgentInput[];
  propertyBusySlots: BusyInterval[];
  localDate: string;
  zone?: string;
  limit?: number;
}): SmartSuggestion[] {
  const zone = params.zone ?? DEFAULT_AGENCY_TIMEZONE;
  const limit = params.limit ?? 3;
  const allCandidates: SmartSuggestion[] = [];

  for (const agent of params.agents) {
    const workStart = localWallTimeToUtc(params.localDate, agent.workStartTime, zone);
    const slots = findValidSlotsForAgent({
      targetProperty: params.targetProperty,
      agent,
      localDate: params.localDate,
      zone,
      propertyBusySlots: params.propertyBusySlots,
    });

    for (const slot of slots) {
      const { score, reason } = scoreCandidate(
        slot,
        params.targetProperty,
        agent.existingViewings.length,
        workStart.getTime(),
      );

      const distanceBeforeKm = slot.prevStop
        ? Number(
            haversineKm(
              { lat: slot.prevStop.lat, lng: slot.prevStop.lng },
              { lat: params.targetProperty.lat, lng: params.targetProperty.lng },
            ).toFixed(2),
          )
        : null;

      const distanceAfterKm = slot.nextStop
        ? Number(
            haversineKm(
              { lat: params.targetProperty.lat, lng: params.targetProperty.lng },
              { lat: slot.nextStop.lat, lng: slot.nextStop.lng },
            ).toFixed(2),
          )
        : null;

      allCandidates.push({
        agentId: agent.id,
        agentName: agent.fullName,
        startsAt: slot.startsAt.toISOString(),
        endsAt: slot.endsAt.toISOString(),
        localDate: params.localDate,
        localStartTime: slot.localStartTime,
        localEndTime: slot.localEndTime,
        offsetName: slot.offsetName,
        score,
        travelBeforeMinutes: slot.travelBeforeMinutes,
        travelAfterMinutes: slot.travelAfterMinutes,
        distanceBeforeKm,
        distanceAfterKm,
        prevStop: slot.prevStop
          ? {
              propertyId: slot.prevStop.propertyId,
              propertyTitle: slot.prevStop.propertyTitle,
              lat: slot.prevStop.lat,
              lng: slot.prevStop.lng,
              startsAt: slot.prevStop.startsAt.toISOString(),
              endsAt: slot.prevStop.endsAt.toISOString(),
            }
          : null,
        targetStop: {
          propertyId: params.targetProperty.id,
          propertyTitle: params.targetProperty.title,
          lat: params.targetProperty.lat,
          lng: params.targetProperty.lng,
          startsAt: slot.startsAt.toISOString(),
          endsAt: slot.endsAt.toISOString(),
        },
        nextStop: slot.nextStop
          ? {
              propertyId: slot.nextStop.propertyId,
              propertyTitle: slot.nextStop.propertyTitle,
              lat: slot.nextStop.lat,
              lng: slot.nextStop.lng,
              startsAt: slot.nextStop.startsAt.toISOString(),
              endsAt: slot.nextStop.endsAt.toISOString(),
            }
          : null,
        reason,
      });
    }
  }

  allCandidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.startsAt.localeCompare(b.startsAt);
  });

  // Select diverse top options (>= 60 min apart per agent so results aren't 09:00, 09:15, 09:30)
  const chosen: SmartSuggestion[] = [];
  for (const cand of allCandidates) {
    if (chosen.length >= limit) break;
    const tooCloseForSameAgent = chosen.some(
      (c) =>
        c.agentId === cand.agentId &&
        Math.abs(new Date(c.startsAt).getTime() - new Date(cand.startsAt).getTime()) < 60 * 60_000,
    );
    if (!tooCloseForSameAgent) {
      chosen.push(cand);
    }
  }

  // Backfill if fewer than `limit` diverse slots exist
  if (chosen.length < limit) {
    for (const cand of allCandidates) {
      if (chosen.length >= limit) break;
      if (!chosen.includes(cand)) {
        chosen.push(cand);
      }
    }
  }

  return chosen;
}

export function evaluateManualSlotTravelWarning(params: {
  targetProperty: GeoPoint & { id: string; title: string };
  startsAt: Date;
  endsAt: Date;
  agentExistingViewings: AgentViewingStop[];
}): string | null {
  const sorted = [...params.agentExistingViewings].sort(
    (a, b) => a.startsAt.getTime() - b.startsAt.getTime(),
  );

  let prev: AgentViewingStop | null = null;
  let next: AgentViewingStop | null = null;

  for (const v of sorted) {
    if (v.endsAt.getTime() <= params.startsAt.getTime()) {
      prev = v;
    } else if (v.startsAt.getTime() >= params.endsAt.getTime() && !next) {
      next = v;
    }
  }

  const warnings: string[] = [];

  if (prev) {
    const needed = estimateTravelMinutes(
      { lat: prev.lat, lng: prev.lng, propertyId: prev.propertyId },
      {
        lat: params.targetProperty.lat,
        lng: params.targetProperty.lng,
        propertyId: params.targetProperty.id,
      },
    );
    const gap = Math.floor((params.startsAt.getTime() - prev.endsAt.getTime()) / 60_000);
    if (gap < needed) {
      warnings.push(
        `Only ${gap} min after ${prev.propertyTitle} (estimated ${needed} min travel needed)`,
      );
    }
  }

  if (next) {
    const needed = estimateTravelMinutes(
      {
        lat: params.targetProperty.lat,
        lng: params.targetProperty.lng,
        propertyId: params.targetProperty.id,
      },
      { lat: next.lat, lng: next.lng, propertyId: next.propertyId },
    );
    const gap = Math.floor((next.startsAt.getTime() - params.endsAt.getTime()) / 60_000);
    if (gap < needed) {
      warnings.push(
        `Only ${gap} min before ${next.propertyTitle} (estimated ${needed} min travel needed)`,
      );
    }
  }

  return warnings.length > 0 ? warnings.join('; ') : null;
}
