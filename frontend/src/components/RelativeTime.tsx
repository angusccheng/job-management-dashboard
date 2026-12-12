import { formatRelativeTime, formatTimestamp } from "../utils/time.ts";

/** "3 min ago", with the full timestamp on hover. */
export function RelativeTime({ iso, now }: { iso: string; now: number }) {
  return (
    <time dateTime={iso} title={formatTimestamp(iso)}>
      {formatRelativeTime(iso, now)}
    </time>
  );
}
