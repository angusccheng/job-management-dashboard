import { describe, expect, it } from "vitest";
import { looksLikeJobId } from "./searchTerm.ts";

describe("looksLikeJobId", () => {
  it.each(["5", "59", "#59", "ID 59", "id59", "Id  59", "# 59", " #59 ", "123456789012345678"])(
    "treats %j as an ID",
    (term) => {
      expect(looksLikeJobId(term)).toBe(true);
    },
  );

  it.each([
    "",
    "ID",
    "#",
    "59a",
    "a59",
    "5 9",
    "ID-59",
    "#ID 59",
    "run #59",
    "1234567890123456789", // 19 digits: too long for an ID
    "٥٩", // not ASCII digits
  ])("treats %j as text", (term) => {
    expect(looksLikeJobId(term)).toBe(false);
  });
});
