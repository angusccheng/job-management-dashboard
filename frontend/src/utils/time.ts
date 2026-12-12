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
