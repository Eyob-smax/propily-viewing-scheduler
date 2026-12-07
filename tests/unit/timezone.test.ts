import { describe, expect, it } from 'vitest';
import {
  addMinutesUtc,
  formatUtcForZone,
  getLocalDayUtcBounds,
  InvalidLocalTimeError,
  isDstTransitionDate,
  localWallTimeToUtc,
  utcToLocalParts,
} from '@/lib/timezone';

describe('UK DST-safe timezone utilities (Europe/London)', () => {
  it('detects 2026-03-29 as a 23-hour spring-forward day and 2026-10-25 as a 25-hour fall-back day', () => {
    const spring = getLocalDayUtcBounds('2026-03-29', 'Europe/London');
    expect(spring.durationHours).toBe(23);
    expect(isDstTransitionDate('2026-03-29')).toBe('spring_forward');

    const fall = getLocalDayUtcBounds('2026-10-25', 'Europe/London');
    expect(fall.durationHours).toBe(25);
    expect(isDstTransitionDate('2026-10-25')).toBe('fall_back');

    const normal = getLocalDayUtcBounds('2026-06-15', 'Europe/London');
    expect(normal.durationHours).toBe(24);
    expect(isDstTransitionDate('2026-06-15')).toBeNull();
  });

  it('keeps 10:00 local time anchored accurately across UK spring-forward (GMT -> BST)', () => {
    const dayBefore = localWallTimeToUtc('2026-03-28', '10:00', 'Europe/London');
    const transitionDay = localWallTimeToUtc('2026-03-29', '10:00', 'Europe/London');

    expect(dayBefore.toISOString()).toBe('2026-03-28T10:00:00.000Z');
    expect(transitionDay.toISOString()).toBe('2026-03-29T09:00:00.000Z');

    const beforeParts = utcToLocalParts(dayBefore, 'Europe/London');
    const afterParts = utcToLocalParts(transitionDay, 'Europe/London');

    expect(beforeParts.time).toBe('10:00');
    expect(beforeParts.offsetName).toBe('GMT');
    expect(beforeParts.isDst).toBe(false);

    expect(afterParts.time).toBe('10:00');
    expect(afterParts.offsetName).toBe('BST');
    expect(afterParts.isDst).toBe(true);
  });

  it('keeps 10:00 local time anchored accurately across UK fall-back (BST -> GMT)', () => {
    const dayBefore = localWallTimeToUtc('2026-10-24', '10:00', 'Europe/London');
    const transitionDay = localWallTimeToUtc('2026-10-25', '10:00', 'Europe/London');

    expect(dayBefore.toISOString()).toBe('2026-10-24T09:00:00.000Z');
    expect(transitionDay.toISOString()).toBe('2026-10-25T10:00:00.000Z');

    expect(formatUtcForZone(dayBefore)).toBe('2026-10-24 10:00 BST');
    expect(formatUtcForZone(transitionDay)).toBe('2026-10-25 10:00 GMT');
  });

  it('rejects non-existent spring-forward gap times like 2026-03-29 01:30', () => {
    expect(() => localWallTimeToUtc('2026-03-29', '01:30', 'Europe/London')).toThrow(
      InvalidLocalTimeError,
    );
  });

  it('computes 30-minute slot end times strictly in UTC without wall-clock drift', () => {
    const start = localWallTimeToUtc('2026-03-29', '10:00', 'Europe/London');
    const end = addMinutesUtc(start, 30);
    expect(end.toISOString()).toBe('2026-03-29T09:30:00.000Z');
    expect(utcToLocalParts(end).time).toBe('10:30');
  });
});
