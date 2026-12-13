import { describe, expect, it } from "vitest";
import { formatDuration, formatElapsed, formatRelativeTime } from "./time.ts";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const NOW = Date.parse("2026-12-13T12:00:00Z");
/** The ISO time `milliseconds` before NOW. */
const ago = (milliseconds: number) => new Date(NOW - milliseconds).toISOString();

describe("formatRelativeTime", () => {
  it.each([
    [0, "just now"],
    [59 * SECOND, "just now"],
    [MINUTE, "1m ago"],
    [59 * MINUTE + 59 * SECOND, "59m ago"],
    [HOUR, "1h ago"],
    [2 * HOUR + 59 * MINUTE, "2h ago"],
    [DAY, "1d ago"],
    [29 * DAY, "29d ago"],
    [30 * DAY, "1mo ago"],
    [364 * DAY, "12mo ago"],
    [365 * DAY, "1y ago"],
    [3 * 365 * DAY, "3y ago"],
  ])("%i ms ago is %s", (elapsed, expected) => {
    expect(formatRelativeTime(ago(elapsed), NOW)).toBe(expected);
  });

  it("says just now for a time in the future, from clock skew", () => {
    expect(formatRelativeTime(ago(-5 * MINUTE), NOW)).toBe("just now");
  });
});

describe("formatDuration", () => {
  it.each([
    [-5 * SECOND, "under 1s"],
    [0, "under 1s"],
    [999, "under 1s"],
    [SECOND, "1s"],
    [45 * SECOND, "45s"],
    [MINUTE, "1m"],
    [12 * MINUTE + 30 * SECOND, "12m"],
    [HOUR + 37 * MINUTE, "1h 37m"],
    [2 * HOUR, "2h"],
    [2 * HOUR + 30 * SECOND, "2h"],
    [DAY, "1d"],
    [3 * DAY + 4 * HOUR + 59 * MINUTE, "3d 4h"],
    [3 * DAY + 5 * MINUTE, "3d"],
    [400 * DAY, "400d"],
  ])("%i ms is %s", (milliseconds, expected) => {
    expect(formatDuration(milliseconds)).toBe(expected);
  });
});

describe("formatElapsed", () => {
  it("is under 1m for the first minute, never in seconds", () => {
    expect(formatElapsed(ago(0), NOW)).toBe("under 1m");
    expect(formatElapsed(ago(59 * SECOND), NOW)).toBe("under 1m");
    expect(formatElapsed(ago(-MINUTE), NOW)).toBe("under 1m");
  });

  it("is a duration of up to two units after that", () => {
    expect(formatElapsed(ago(MINUTE), NOW)).toBe("1m");
    expect(formatElapsed(ago(2 * HOUR + 14 * MINUTE), NOW)).toBe("2h 14m");
  });
});
