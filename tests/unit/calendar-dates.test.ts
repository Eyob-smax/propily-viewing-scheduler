import { describe, expect, it } from 'vitest';
import {
  BOOKABLE_TIME_OPTIONS,
  buildEndTimeOptions,
  buildStartTimeOptions,
  computeOverlappingLanes,
  formatAuditTimestamp,
  formatDurationLabel,
  formatWeekRangeHeading,
  getMonthGridDays,
  getViewingDurationMinutes,
  getWeekDays,
  getWeekUtcRange,
  minutesToTimeString,
  shiftLocalDate,
} from '@/lib/calendar-dates';

describe('Europe/London calendar date helpers', () => {
  it('returns Monday-to-Sunday week across UK spring-forward DST transition', () => {
    const days = getWeekDays('2026-03-29', 'Europe/London');
    expect(days).toHaveLength(7);
    expect(days[0]?.date).toBe('2026-03-23');
    expect(days[0]?.weekdayShort).toBe('Mon');
    expect(days[6]?.date).toBe('2026-03-29');
    expect(days[6]?.weekdayShort).toBe('Sun');
    expect(days[6]?.dstTransition).toBe('spring_forward');

    const range = getWeekUtcRange('2026-03-29', 'Europe/London');
    expect(range.mondayDate).toBe('2026-03-23');
    expect(range.sundayDate).toBe('2026-03-29');
    expect(range.fromIso).toBe('2026-03-23T00:00:00.000Z');
    // Ends at 2026-03-30 00:00 BST = 2026-03-29T23:00:00Z (167-hour week!)
    expect(range.toIso).toBe('2026-03-29T23:00:00.000Z');
  });

  it('shifts local dates by wall-clock calendar days across DST transitions', () => {
    expect(shiftLocalDate('2026-03-29', 1)).toBe('2026-03-30');
    expect(shiftLocalDate('2026-03-29', -7)).toBe('2026-03-22');
    expect(shiftLocalDate('2026-10-25', 1)).toBe('2026-10-26');
  });

  it('formats UTC audit timestamps in UK GMT/BST', () => {
    expect(formatAuditTimestamp('2026-03-29T09:00:00.000Z')).toContain('10:00 BST');
    expect(formatAuditTimestamp('2026-10-25T10:00:00.000Z')).toContain('10:00 GMT');
  });

  it('assigns side-by-side lanes for overlapping agent viewings and full width for solo ones', () => {
    const items = [
      { id: 'a', startsAt: '2026-06-15T09:00:00Z', endsAt: '2026-06-15T09:30:00Z' },
      { id: 'b', startsAt: '2026-06-15T09:15:00Z', endsAt: '2026-06-15T09:45:00Z' },
      { id: 'c', startsAt: '2026-06-15T11:00:00Z', endsAt: '2026-06-15T11:30:00Z' },
    ];
    const laned = computeOverlappingLanes(items);
    const byId = new Map(laned.map((l) => [l.item.id, l]));

    expect(byId.get('a')?.totalLanes).toBe(2);
    expect(byId.get('b')?.totalLanes).toBe(2);
    expect(byId.get('a')?.lane).not.toBe(byId.get('b')?.lane);
    expect(byId.get('c')?.totalLanes).toBe(1);
    expect(byId.get('c')?.lane).toBe(0);
    expect(BOOKABLE_TIME_OPTIONS[0]).toBe('08:30');
    expect(BOOKABLE_TIME_OPTIONS[BOOKABLE_TIME_OPTIONS.length - 1]).toBe('18:00');
  });

  it('builds a 42-cell Monday-first month grid and concise week headings', () => {
    const grid = getMonthGridDays('2026-12-08', 'Europe/London');
    expect(grid).toHaveLength(42);
    // 1 Dec 2026 is a Tuesday, so Monday 30 Nov leads the grid
    expect(grid[0]?.date).toBe('2026-11-30');
    expect(grid[0]?.inCurrentMonth).toBe(false);
    expect(grid[1]?.date).toBe('2026-12-01');
    expect(grid[1]?.inCurrentMonth).toBe(true);

    expect(formatWeekRangeHeading('2026-12-07', '2026-12-13')).toBe('7 – 13 Dec 2026');
    expect(formatWeekRangeHeading('2026-03-30', '2026-04-05')).toBe('30 Mar – 5 Apr 2026');
  });

  it('computes duration labels, end-time options, and dragged start-time options accurately', () => {
    expect(minutesToTimeString(570)).toBe('09:30');
    expect(minutesToTimeString(1140)).toBe('19:00');
    expect(formatDurationLabel(15)).toBe('15m');
    expect(formatDurationLabel(60)).toBe('1h');
    expect(formatDurationLabel(90)).toBe('1h 30m');

    expect(getViewingDurationMinutes('2026-06-15T09:00:00.000Z', '2026-06-15T10:30:00.000Z')).toBe(
      90,
    );
    // Across UK spring-forward gap (00:30 GMT -> 02:30 BST = 60 elapsed minutes, not 120)
    expect(getViewingDurationMinutes('2026-03-29T00:30:00.000Z', '2026-03-29T01:30:00.000Z')).toBe(
      60,
    );

    const endOpts = buildEndTimeOptions('17:30');
    expect(endOpts.map((o) => o.time)).toEqual([
      '17:45',
      '18:00',
      '18:15',
      '18:30',
      '18:45',
      '19:00',
    ]);
    expect(endOpts[0]?.label).toBe('17:45 (15m)');
    expect(endOpts[endOpts.length - 1]?.label).toBe('19:00 (1h 30m)');

    const draggedStarts = buildStartTimeOptions('08:15');
    expect(draggedStarts[0]).toBe('08:15');
    expect(draggedStarts).toContain('08:30');
  });
});
