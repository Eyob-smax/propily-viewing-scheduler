import { describe, expect, it } from 'vitest';
import { estimateTravelMinutes, haversineKm } from '@/lib/geo';
import { computeSmartSuggestions, evaluateManualSlotTravelWarning } from '@/lib/suggestions';
import { localWallTimeToUtc } from '@/lib/timezone';

const SOUTH_KEN = {
  id: 'prop-south-ken',
  title: '14 Thurloe Square',
  address: '14 Thurloe Square, South Kensington',
  postcode: 'SW7 2SD',
  lat: 51.4941,
  lng: -0.1738,
};

const CHELSEA = {
  id: 'prop-chelsea',
  title: '28 Pavilion Road',
  address: '28 Pavilion Road, Chelsea',
  postcode: 'SW1X 0HH',
  lat: 51.4949,
  lng: -0.1604,
};

const CANARY_WHARF = {
  id: 'prop-canary-wharf',
  title: 'Apt 1804 Pan Peninsula',
  address: '1 Millharbour, Canary Wharf',
  postcode: 'E14 9HN',
  lat: 51.5008,
  lng: -0.0176,
};

describe('geo & smart suggestions travel-gap engine', () => {
  it('computes 0 min for same property, 10 min for adjacent neighbourhoods, and >=45 min across London', () => {
    expect(
      estimateTravelMinutes(
        { ...SOUTH_KEN, propertyId: SOUTH_KEN.id },
        { ...SOUTH_KEN, propertyId: SOUTH_KEN.id },
      ),
    ).toBe(0);
    expect(
      estimateTravelMinutes(
        { ...SOUTH_KEN, propertyId: SOUTH_KEN.id },
        { ...CHELSEA, propertyId: CHELSEA.id },
      ),
    ).toBe(10);

    const crossLondonKm = haversineKm(SOUTH_KEN, CANARY_WHARF);
    expect(crossLondonKm).toBeGreaterThan(10);
    expect(
      estimateTravelMinutes(
        { ...SOUTH_KEN, propertyId: SOUTH_KEN.id },
        { ...CANARY_WHARF, propertyId: CANARY_WHARF.id },
      ),
    ).toBeGreaterThanOrEqual(45);
  });

  it('respects working hours, 30-min viewing duration, and travel gaps based on distance', () => {
    const date = '2026-06-16';
    const existingStart = localWallTimeToUtc(date, '10:00');
    const existingEnd = localWallTimeToUtc(date, '10:30');

    const suggestions = computeSmartSuggestions({
      targetProperty: SOUTH_KEN,
      localDate: date,
      propertyBusySlots: [],
      agents: [
        {
          id: 'agent-canary',
          fullName: 'James Chen',
          workStartTime: '09:30',
          workEndTime: '12:00',
          workDays: [1, 2, 3, 4, 5, 6, 7],
          existingViewings: [
            {
              viewingId: 'v1',
              propertyId: CANARY_WHARF.id,
              propertyTitle: CANARY_WHARF.title,
              lat: CANARY_WHARF.lat,
              lng: CANARY_WHARF.lng,
              startsAt: existingStart,
              endsAt: existingEnd,
            },
          ],
        },
        {
          id: 'agent-chelsea',
          fullName: 'Sarah Jenkins',
          workStartTime: '09:45',
          workEndTime: '12:00',
          workDays: [1, 2, 3, 4, 5, 6, 7],
          existingViewings: [
            {
              viewingId: 'v2',
              propertyId: CHELSEA.id,
              propertyTitle: CHELSEA.title,
              lat: CHELSEA.lat,
              lng: CHELSEA.lng,
              startsAt: existingStart,
              endsAt: existingEnd,
            },
          ],
        },
      ],
    });

    expect(suggestions.length).toBe(3);
    // Sarah (in nearby Chelsea, 10 min away) should beat James (in Canary Wharf, ~50 min away)
    expect(suggestions[0]!.agentId).toBe('agent-chelsea');
    expect(suggestions[0]!.localStartTime).toBe('10:45');
    expect(suggestions[0]!.travelBeforeMinutes).toBe(10);

    // Every suggestion for James after 10:30 must include >= 45 min travel buffer from Canary Wharf
    for (const s of suggestions.filter((x) => x.agentId === 'agent-canary')) {
      const startMs = new Date(s.startsAt).getTime();
      if (startMs >= existingEnd.getTime()) {
        expect((startMs - existingEnd.getTime()) / 60_000).toBeGreaterThanOrEqual(45);
      }
    }
  });

  it('never suggests slots where the property is already booked by another viewing', () => {
    const date = '2026-06-17';
    const busyStart = localWallTimeToUtc(date, '10:00');
    const busyEnd = localWallTimeToUtc(date, '10:30');

    const suggestions = computeSmartSuggestions({
      targetProperty: SOUTH_KEN,
      localDate: date,
      propertyBusySlots: [{ startsAt: busyStart, endsAt: busyEnd }],
      agents: [
        {
          id: 'agent-free',
          fullName: 'Sarah Jenkins',
          workStartTime: '09:45',
          workEndTime: '11:30',
          workDays: [1, 2, 3, 4, 5, 6, 7],
          existingViewings: [],
        },
      ],
    });

    expect(suggestions.length).toBeGreaterThan(0);
    for (const s of suggestions) {
      const sStart = new Date(s.startsAt).getTime();
      const sEnd = new Date(s.endsAt).getTime();
      expect(sStart < busyEnd.getTime() && sEnd > busyStart.getTime()).toBe(false);
    }
  });

  it('produces a helpful travel warning when a manual move leaves too little travel time', () => {
    const date = '2026-06-18';
    const warning = evaluateManualSlotTravelWarning({
      targetProperty: SOUTH_KEN,
      startsAt: localWallTimeToUtc(date, '10:45'),
      endsAt: localWallTimeToUtc(date, '11:15'),
      agentExistingViewings: [
        {
          viewingId: 'v-cw',
          propertyId: CANARY_WHARF.id,
          propertyTitle: CANARY_WHARF.title,
          lat: CANARY_WHARF.lat,
          lng: CANARY_WHARF.lng,
          startsAt: localWallTimeToUtc(date, '10:00'),
          endsAt: localWallTimeToUtc(date, '10:30'),
        },
      ],
    });

    expect(warning).toContain('15 min after');
    expect(warning).toContain('Apt 1804 Pan Peninsula');
  });
});
