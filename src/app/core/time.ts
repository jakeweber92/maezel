import { TimeSpan } from './models';
/** "1:40 PM" (or "13:40"), in the browser's locale. */
export function formatTime(date: Date | string | number): string {
  return new Date(date).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** Midnight at the start of the date's day (local time), in ms. */
export function getStartOfDayMs(date: Date | string | number): number {
  const day: Date = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day.getTime();
}

/**
 * "Today", "Yesterday", or "Thursday, Nov 26" for any other day ("Thursday, Nov 26, 2025" in
 * another year), in the browser's locale.
 */
export function formatDayHeading(date: Date | string | number, nowMs: number): string {
  const dayStartMs: number = getStartOfDayMs(date);
  const todayStartMs: number = getStartOfDayMs(nowMs);
  const yesterdayStartMs: number = getStartOfDayMs(todayStartMs - 1);
  if (dayStartMs === todayStartMs) return formatRelativeDay(0);
  if (dayStartMs === yesterdayStartMs) return formatRelativeDay(-1);
  const isThisYear: boolean = new Date(date).getFullYear() === new Date(nowMs).getFullYear();
  return new Date(date).toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: isThisYear ? undefined : 'numeric',
  });
}

/** "Today" (0) or "Yesterday" (-1) in the browser's language, capitalized. */
function formatRelativeDay(daysFromToday: number): string {
  const day: string = new Intl.RelativeTimeFormat([], { numeric: 'auto' }).format(
    daysFromToday,
    'day',
  );
  return day.charAt(0).toLocaleUpperCase() + day.slice(1);
}

/** How long ago, without the "ago": "5m" / "1h 5m" / "3d 12h". */
export function formatTimeSince(date: Date | string, now: number): string {
  const minutes: number = Math.max(0, Math.round((now - new Date(date).getTime()) / 60000));
  const hours: number = Math.floor(minutes / 60);
  if (minutes < 60) return `${minutes}m`;
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

/** A length of time: "45m" / "14h 20m". */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** Milliseconds as a stopwatch, m:ss. */
export function formatStopwatch(ms: number): string {
  const seconds: number = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * Date -> "2026-10-07T13:40": a date and time of day in local time, the value format of the
 * date-and-time picker. `new Date(value)` reads it back as local time.
 */
export function toDateTimeValue(date: Date): string {
  const pad: (part: number) => string = (part: number): string => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** "1:40 PM" today, "Yesterday 1:40 PM", or "Mon, Oct 5 · 1:40 PM" further back. */
export function formatDayAndTime(date: Date | string | number, nowMs: number): string {
  const dayStartMs: number = getStartOfDayMs(date);
  const todayStartMs: number = getStartOfDayMs(nowMs);
  if (dayStartMs === todayStartMs) return formatTime(date);
  const yesterdayStartMs: number = getStartOfDayMs(todayStartMs - 1);
  if (dayStartMs === yesterdayStartMs) return `${formatRelativeDay(-1)} ${formatTime(date)}`;
  const day: string = new Date(date).toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  return `${day} · ${formatTime(date)}`;
}

/** The whole minute a time falls in, for comparing times the way the app shows them (to the minute). */
export function toMinute(ms: number): number {
  return Math.floor(ms / 60_000);
}

/** Whether two spans of time share any of it (one ending as the other starts doesn't count). */
export function isOverlapping(span: TimeSpan, otherSpan: TimeSpan): boolean {
  return span.startMs < otherSpan.endMs && otherSpan.startMs < span.endMs;
}
