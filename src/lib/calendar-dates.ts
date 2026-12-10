import { DateTime } from 'luxon';

export const CALENDAR_START_HOUR = 8;
export const CALENDAR_END_HOUR = 19;
export const MIN_VIEWING_DURATION_MINUTES = 15;
export const MAX_VIEWING_DURATION_MINUTES = 240;
export const TIME_SNAP_MINUTES = 15;
export const VIEWING_DURATION_PRESETS = [15, 30, 45, 60, 90, 120] as const;

export interface WeekDayInfo {
  date: string;
  weekdayShort: string;
  weekdayLong: string;
  dayNumber: string;
  monthShort: string;
  isToday: boolean;
  dstTransition: 'spring_forward' | 'fall_back' | null;
}

export interface MonthDayCell {
  date: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

export interface PositionedLaneItem<T> {
  item: T;
  lane: number;
  totalLanes: number;
}

function buildBookableTimeOptions(): string[] {
  const options: string[] = [];
  for (let hour = 8; hour <= 18; hour += 1) {
    for (const minute of [0, 15, 30, 45]) {
      if (hour === 8 && minute < 30) continue;
      if (hour === 18 && minute > 0) continue;
      options.push(`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
    }
  }
  return options;
}

export const BOOKABLE_TIME_OPTIONS: readonly string[] = buildBookableTimeOptions();

export function todayLondonDate(zone = 'Europe/London'): string {
  return DateTime.now().setZone(zone).toFormat('yyyy-LL-dd');
}

export function getLondonNowInfo(zone = 'Europe/London'): {
  date: string;
  minutesSinceMidnight: number;
  timeLabel: string;
  offsetName: string;
} {
  const now = DateTime.now().setZone(zone).setLocale('en-GB');
  return {
    date: now.toFormat('yyyy-LL-dd'),
    minutesSinceMidnight: now.hour * 60 + now.minute,
    timeLabel: now.toFormat('HH:mm'),
    offsetName: now.offsetNameShort || (now.isInDST ? 'BST' : 'GMT'),
  };
}

export function shiftLocalDate(localDate: string, days: number, zone = 'Europe/London'): string {
  const dt = DateTime.fromISO(localDate, { zone }).startOf('day').plus({ days });
  return dt.toFormat('yyyy-LL-dd');
}

export function shiftLocalMonth(localDate: string, months: number, zone = 'Europe/London'): string {
  const dt = DateTime.fromISO(localDate, { zone }).startOf('month').plus({ months });
  return dt.toFormat('yyyy-LL-dd');
}

function detectDayDstTransition(dt: DateTime): 'spring_forward' | 'fall_back' | null {
  const dayStart = dt.startOf('day');
  const nextStart = dayStart.plus({ days: 1 });
  const hours = nextStart.diff(dayStart, 'hours').hours;
  if (hours < 24) return 'spring_forward';
  if (hours > 24) return 'fall_back';
  return null;
}

export function getWeekDays(anchorDate: string, zone = 'Europe/London'): WeekDayInfo[] {
  const anchor = DateTime.fromISO(anchorDate, { zone }).setLocale('en-GB');
  const monday = anchor.startOf('week');
  const today = todayLondonDate(zone);

  const days: WeekDayInfo[] = [];
  for (let i = 0; i < 7; i += 1) {
    const day = monday.plus({ days: i }).setLocale('en-GB');
    const isoDate = day.toFormat('yyyy-LL-dd');
    days.push({
      date: isoDate,
      weekdayShort: day.toFormat('ccc'),
      weekdayLong: day.toFormat('cccc'),
      dayNumber: day.toFormat('d'),
      monthShort: day.toFormat('LLL'),
      isToday: isoDate === today,
      dstTransition: detectDayDstTransition(day),
    });
  }
  return days;
}

export function getMonthGridDays(anchorDate: string, zone = 'Europe/London'): MonthDayCell[] {
  const anchor = DateTime.fromISO(anchorDate, { zone }).setLocale('en-GB');
  const monthStart = anchor.startOf('month');
  const gridStart = monthStart.startOf('week'); // Monday-first UK calendar
  const today = todayLondonDate(zone);

  const cells: MonthDayCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const day = gridStart.plus({ days: i });
    const isoDate = day.toFormat('yyyy-LL-dd');
    cells.push({
      date: isoDate,
      dayNumber: day.day,
      inCurrentMonth: day.month === monthStart.month && day.year === monthStart.year,
      isToday: isoDate === today,
    });
  }
  return cells;
}

export function getWeekUtcRange(
  anchorDate: string,
  zone = 'Europe/London',
): { fromIso: string; toIso: string; mondayDate: string; sundayDate: string } {
  const anchor = DateTime.fromISO(anchorDate, { zone });
  const monday = anchor.startOf('week').startOf('day');
  const nextMonday = monday.plus({ days: 7 });
  const sunday = monday.plus({ days: 6 });

  return {
    fromIso: monday.toUTC().toISO()!,
    toIso: nextMonday.toUTC().toISO()!,
    mondayDate: monday.toFormat('yyyy-LL-dd'),
    sundayDate: sunday.toFormat('yyyy-LL-dd'),
  };
}

export function formatHumanDate(localDate: string, zone = 'Europe/London'): string {
  const dt = DateTime.fromISO(localDate, { zone }).setLocale('en-GB');
  if (!dt.isValid) return localDate;
  return dt.toFormat('ccc d LLL yyyy');
}

export function formatMonthYear(localDate: string, zone = 'Europe/London'): string {
  const dt = DateTime.fromISO(localDate, { zone }).setLocale('en-GB');
  if (!dt.isValid) return localDate;
  return dt.toFormat('LLLL yyyy');
}

export function formatWeekRangeHeading(
  mondayDate: string,
  sundayDate: string,
  zone = 'Europe/London',
): string {
  const start = DateTime.fromISO(mondayDate, { zone }).setLocale('en-GB');
  const end = DateTime.fromISO(sundayDate, { zone }).setLocale('en-GB');
  if (!start.isValid || !end.isValid) return `${mondayDate} – ${sundayDate}`;
  if (start.month === end.month && start.year === end.year) {
    return `${start.toFormat('d')} – ${end.toFormat('d LLL yyyy')}`;
  }
  if (start.year === end.year) {
    return `${start.toFormat('d LLL')} – ${end.toFormat('d LLL yyyy')}`;
  }
  return `${start.toFormat('d LLL yyyy')} – ${end.toFormat('d LLL yyyy')}`;
}

export function formatAuditTimestamp(isoUtc: string, zone = 'Europe/London'): string {
  const dt = DateTime.fromISO(isoUtc, { zone: 'utc' }).setZone(zone).setLocale('en-GB');
  if (!dt.isValid) return isoUtc;
  const tzLabel = dt.offsetNameShort || (dt.isInDST ? 'BST' : 'GMT');
  return `${dt.toFormat('d LLL yyyy, HH:mm')} ${tzLabel}`;
}

export function getDateOffsetName(localDate: string, zone = 'Europe/London'): string {
  const dt = DateTime.fromISO(localDate, { zone }).set({ hour: 12 }).setLocale('en-GB');
  if (!dt.isValid) return 'GMT';
  return dt.offsetNameShort || (dt.isInDST ? 'BST' : 'GMT');
}

export function timeStringToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  return Number(hStr ?? 0) * 60 + Number(mStr ?? 0);
}

export function minutesToTimeString(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function getViewingDurationMinutes(startsAt: string, endsAt: string): number {
  const startMs = new Date(startsAt).getTime();
  const endMs = new Date(endsAt).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return 30;
  }
  const diff = Math.round((endMs - startMs) / 60_000);
  return Math.max(MIN_VIEWING_DURATION_MINUTES, diff);
}

export function formatDurationLabel(minutes: number): string {
  const safe = Math.max(MIN_VIEWING_DURATION_MINUTES, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function buildEndTimeOptions(
  startTime: string,
): Array<{ time: string; durationMinutes: number; label: string }> {
  const startMins = timeStringToMinutes(startTime);
  const maxDayMins = CALENDAR_END_HOUR * 60;
  const maxAllowedDuration = Math.min(
    MAX_VIEWING_DURATION_MINUTES,
    Math.max(MIN_VIEWING_DURATION_MINUTES, maxDayMins - startMins),
  );

  const options: Array<{ time: string; durationMinutes: number; label: string }> = [];
  for (
    let dur = MIN_VIEWING_DURATION_MINUTES;
    dur <= maxAllowedDuration;
    dur += TIME_SNAP_MINUTES
  ) {
    const endMins = startMins + dur;
    if (endMins > maxDayMins && dur > MIN_VIEWING_DURATION_MINUTES) break;
    const endTime = minutesToTimeString(endMins);
    options.push({
      time: endTime,
      durationMinutes: dur,
      label: `${endTime} (${formatDurationLabel(dur)})`,
    });
  }
  return options;
}

export function buildStartTimeOptions(currentStartTime?: string): string[] {
  if (!currentStartTime || BOOKABLE_TIME_OPTIONS.includes(currentStartTime)) {
    return [...BOOKABLE_TIME_OPTIONS];
  }
  return [...BOOKABLE_TIME_OPTIONS, currentStartTime].sort(
    (a, b) => timeStringToMinutes(a) - timeStringToMinutes(b),
  );
}

/**
 * Assigns non-overlapping horizontal column lanes for concurrent events on the same day.
 */
export function computeOverlappingLanes<T extends { id: string; startsAt: string; endsAt: string }>(
  items: T[],
): PositionedLaneItem<T>[] {
  if (items.length === 0) return [];

  const sorted = [...items].sort((a, b) => {
    const startDiff = new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
    if (startDiff !== 0) return startDiff;
    return new Date(a.endsAt).getTime() - new Date(b.endsAt).getTime();
  });

  // Group into connected overlap clusters so non-overlapping groups stay full-width
  const clusters: T[][] = [];
  let currentCluster: T[] = [];
  let clusterMaxEnd = -Infinity;

  for (const item of sorted) {
    const startMs = new Date(item.startsAt).getTime();
    const endMs = new Date(item.endsAt).getTime();
    if (currentCluster.length === 0 || startMs < clusterMaxEnd) {
      currentCluster.push(item);
      clusterMaxEnd = Math.max(clusterMaxEnd, endMs);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterMaxEnd = endMs;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const output: PositionedLaneItem<T>[] = [];
  for (const cluster of clusters) {
    const laneEnds: number[] = [];
    const assigned: Array<{ item: T; lane: number }> = [];

    for (const item of cluster) {
      const startMs = new Date(item.startsAt).getTime();
      const endMs = new Date(item.endsAt).getTime();

      let placedLane = -1;
      for (let i = 0; i < laneEnds.length; i += 1) {
        if ((laneEnds[i] ?? 0) <= startMs) {
          placedLane = i;
          laneEnds[i] = endMs;
          break;
        }
      }
      if (placedLane === -1) {
        placedLane = laneEnds.length;
        laneEnds.push(endMs);
      }
      assigned.push({ item, lane: placedLane });
    }

    const totalLanes = Math.max(1, laneEnds.length);
    for (const entry of assigned) {
      output.push({
        item: entry.item,
        lane: entry.lane,
        totalLanes,
      });
    }
  }

  return output;
}
