const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Largest first. "m" is minutes and "mo" months, as in most short time formats. */
const UNITS = [
  ["y", 365 * DAY],
  ["mo", 30 * DAY],
  ["d", DAY],
  ["h", HOUR],
  ["m", MINUTE],
] as const;

// The UI is in English, so dates are too, whatever the browser's language.
const dateTimeFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "medium" });
const timestampFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "long" });

/** "3m ago", "2h ago", "5d ago". Under a minute, or in the future (clock skew), "just now". */
export function formatRelativeTime(iso: string, now: number): string {
  const elapsed = now - Date.parse(iso);
  for (const [unit, size] of UNITS) {
    if (elapsed >= size) return `${Math.floor(elapsed / size)}${unit} ago`;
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

/** "3d 4h", "1h 37m", "12m", "45s": at most two units, and no zeros. */
export function formatDuration(milliseconds: number): string {
  if (milliseconds < SECOND) return "under 1s"; // Also negative ones, from clock changes.
  if (milliseconds < MINUTE) return `${Math.floor(milliseconds / SECOND)}s`;

  const days = Math.floor(milliseconds / DAY);
  const hours = Math.floor((milliseconds % DAY) / HOUR);
  const minutes = Math.floor((milliseconds % HOUR) / MINUTE);
  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0 && days === 0) parts.push(`${minutes}m`);
  return parts.join(" ");
}

/**
 * Time since then, e.g. "2h 14m". Not down to the second, because the page updates twice a
 * minute.
 */
export function formatElapsed(iso: string, now: number): string {
  const elapsed = now - Date.parse(iso);
  return elapsed < MINUTE ? "under 1m" : formatDuration(elapsed);
}
