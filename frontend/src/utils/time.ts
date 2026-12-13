const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const UNITS: readonly (readonly [Intl.RelativeTimeFormatUnit, number])[] = [
  ["year", 365 * DAY],
  ["month", 30 * DAY],
  ["day", DAY],
  ["hour", HOUR],
  ["minute", MINUTE],
];

// The UI is in English, so dates are too, whatever the browser's language.
const relativeFormat = new Intl.RelativeTimeFormat("en", { style: "short" });
const dateTimeFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "medium" });
const timestampFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "long" });

/** "3 min ago", "2 hr ago", "5 days ago". Under a minute, or in the future (clock skew), "just now". */
export function formatRelativeTime(iso: string, now: number): string {
  const elapsed = now - Date.parse(iso);
  for (const [unit, size] of UNITS) {
    if (elapsed >= size) {
      // Intl abbreviates with a full stop ("3 min. ago"); drop it.
      return relativeFormat.format(-Math.floor(elapsed / size), unit).replace(".", "");
    }
  }
  return "just now";
}

/** Full date and time in the user's time zone, e.g. "Dec 12, 2026, 9:41:07 AM EST". */
export function formatTimestamp(iso: string): string {
  return timestampFormat.format(new Date(iso));
}

/** Date and time without the time zone, e.g. "Dec 12, 2026, 9:41:07 AM". */
export function formatDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso));
}

function formatUnit(value: number, unit: "day" | "hour" | "minute" | "second"): string {
  return new Intl.NumberFormat("en", { style: "unit", unit, unitDisplay: "short" }).format(value);
}

/** "3 days 4 hr", "1 hr 37 min", "12 min", "45 sec": at most two units, and no zeros. */
export function formatDuration(milliseconds: number): string {
  if (milliseconds < SECOND) return "under 1 sec"; // Also negative ones, from clock changes.
  if (milliseconds < MINUTE) return formatUnit(Math.floor(milliseconds / SECOND), "second");

  const days = Math.floor(milliseconds / DAY);
  const hours = Math.floor((milliseconds % DAY) / HOUR);
  const minutes = Math.floor((milliseconds % HOUR) / MINUTE);
  const parts = [];
  if (days > 0) parts.push(formatUnit(days, "day"));
  if (hours > 0) parts.push(formatUnit(hours, "hour"));
  if (minutes > 0 && days === 0) parts.push(formatUnit(minutes, "minute"));
  return parts.join(" ");
}

/** Time since then, e.g. "2 hr". Not down to the second, because the page updates twice a minute. */
export function formatElapsed(iso: string, now: number): string {
  const elapsed = now - Date.parse(iso);
  return elapsed < MINUTE ? "under 1 min" : formatDuration(elapsed);
}
