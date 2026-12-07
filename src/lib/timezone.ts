import { DateTime } from 'luxon';

export const DEFAULT_AGENCY_TIMEZONE = 'Europe/London';

export class InvalidLocalTimeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidLocalTimeError';
  }
}

export interface LocalParts {
  date: string;
  time: string;
  offsetName: string;
  offsetMinutes: number;
  isDst: boolean;
  dayOfWeek: number; // ISO 1 (Mon) .. 7 (Sun)
}

export type DstTransitionKind = 'spring_forward' | 'fall_back' | null;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2})$/;

export function parseLocalDateParts(localDate: string): {
  year: number;
  month: number;
  day: number;
} {
  const match = DATE_RE.exec(localDate.trim());
  if (!match) {
    throw new InvalidLocalTimeError(`Invalid date format "${localDate}"; expected YYYY-MM-DD`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = DateTime.fromObject({ year, month, day }, { zone: 'UTC' });
  if (!probe.isValid || probe.year !== year || probe.month !== month || probe.day !== day) {
    throw new InvalidLocalTimeError(`Invalid calendar date "${localDate}"`);
  }
  return { year, month, day };
}

export function parseLocalTimeParts(localTime: string): { hour: number; minute: number } {
  const match = TIME_RE.exec(localTime.trim());
  if (!match) {
    throw new InvalidLocalTimeError(`Invalid time format "${localTime}"; expected HH:mm`);
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    throw new InvalidLocalTimeError(`Time out of range "${localTime}"`);
  }
  return { hour, minute };
}

export function localWallTimeToUtc(
  localDate: string,
  localTime: string,
  zone = DEFAULT_AGENCY_TIMEZONE,
): Date {
  const { year, month, day } = parseLocalDateParts(localDate);
  const { hour, minute } = parseLocalTimeParts(localTime);

  const dt = DateTime.fromObject(
    { year, month, day, hour, minute, second: 0, millisecond: 0 },
    { zone },
  );

  if (!dt.isValid) {
    throw new InvalidLocalTimeError(`Invalid local datetime ${localDate} ${localTime} in ${zone}`);
  }

  // Detect Spring-Forward DST gap (Luxon shifts non-existent 01:30 forward to 02:30)
  if (
    dt.year !== year ||
    dt.month !== month ||
    dt.day !== day ||
    dt.hour !== hour ||
    dt.minute !== minute
  ) {
    throw new InvalidLocalTimeError(
      `Local time ${localDate} ${localTime} does not exist in ${zone} due to clock change`,
    );
  }

  return dt.toUTC().toJSDate();
}

export function utcToLocalParts(
  instant: Date | string,
  zone = DEFAULT_AGENCY_TIMEZONE,
): LocalParts {
  const dt =
    typeof instant === 'string'
      ? DateTime.fromISO(instant, { zone: 'utc' }).setZone(zone)
      : DateTime.fromJSDate(instant, { zone: 'utc' }).setZone(zone);

  if (!dt.isValid) {
    throw new InvalidLocalTimeError(`Invalid UTC instant: ${String(instant)}`);
  }

  const localized = dt.setLocale('en-GB');

  return {
    date: localized.toFormat('yyyy-LL-dd'),
    time: localized.toFormat('HH:mm'),
    offsetName: localized.offsetNameShort ?? (localized.isInDST ? 'BST' : 'GMT'),
    offsetMinutes: localized.offset,
    isDst: localized.isInDST,
    dayOfWeek: localized.weekday,
  };
}

export function getLocalDayUtcBounds(
  localDate: string,
  zone = DEFAULT_AGENCY_TIMEZONE,
): { startUtc: Date; endUtc: Date; durationHours: number } {
  const { year, month, day } = parseLocalDateParts(localDate);
  const start = DateTime.fromObject(
    { year, month, day, hour: 0, minute: 0, second: 0, millisecond: 0 },
    { zone },
  );
  const end = start.plus({ days: 1 });
  const durationHours = end.diff(start, 'hours').hours;

  return {
    startUtc: start.toUTC().toJSDate(),
    endUtc: end.toUTC().toJSDate(),
    durationHours,
  };
}

export function isDstTransitionDate(
  localDate: string,
  zone = DEFAULT_AGENCY_TIMEZONE,
): DstTransitionKind {
  const { durationHours } = getLocalDayUtcBounds(localDate, zone);
  if (durationHours < 24) return 'spring_forward';
  if (durationHours > 24) return 'fall_back';
  return null;
}

export function addMinutesUtc(instant: Date | string, minutes: number): Date {
  const base = typeof instant === 'string' ? new Date(instant) : instant;
  return new Date(base.getTime() + minutes * 60_000);
}

export function formatUtcForZone(instant: Date | string, zone = DEFAULT_AGENCY_TIMEZONE): string {
  const parts = utcToLocalParts(instant, zone);
  return `${parts.date} ${parts.time} ${parts.offsetName}`;
}
