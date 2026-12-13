import { formatDateTime, formatRelativeTime, formatTimestamp } from "../utils/time.ts";

/** "3 min ago", with the full timestamp on hover. */
export function RelativeTime({ iso, now }: { iso: string; now: number }) {
  return (
    <time dateTime={iso} title={formatTimestamp(iso)}>
      {formatRelativeTime(iso, now)}
    </time>
  );
}

/** "Dec 12, 2026, 9:41:07 AM", with the time zone on hover. */
export function DateTime({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} title={formatTimestamp(iso)}>
      {formatDateTime(iso)}
    </time>
  );
}
