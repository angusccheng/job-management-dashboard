import { describe, expect, it } from "vitest";
import type { JobListParams } from "../types/job.ts";
import { listSearch, parseListParams } from "./listParams.ts";

const parse = (query: string) => parseListParams(new URLSearchParams(query));

describe("parseListParams", () => {
  it("reads a known status and ordering", () => {
    expect(parse("?status=FAILED&ordering=name")).toEqual({ status: "FAILED", ordering: "name" });
    expect(parse("ordering=-name")).toEqual({ ordering: "-name" });
  });

  it("ignores unknown values, so they never reach the API", () => {
    expect(parse("?status=failed&ordering=id")).toEqual({});
    expect(parse("?status=&ordering=")).toEqual({});
    expect(parse("?page=2&search=x")).toEqual({});
  });

  it("leaves the default ordering out, so each view has one cache entry", () => {
    expect(parse("?ordering=-created_at")).toEqual({});
    expect(parse("?ordering=-created_at")).toEqual(parse(""));
  });

  it("takes the first value when a parameter repeats", () => {
    expect(parse("?status=RUNNING&status=FAILED")).toEqual({ status: "RUNNING" });
  });
});

describe("listSearch", () => {
  it("is empty for the default view", () => {
    expect(listSearch({})).toBe("");
    expect(listSearch({ ordering: "-created_at" })).toBe("");
  });

  it("writes the status and ordering in a fixed order", () => {
    expect(listSearch({ ordering: "name", status: "FAILED" })).toBe("?status=FAILED&ordering=name");
    expect(listSearch({ ordering: "created_at" })).toBe("?ordering=created_at");
  });

  it.each<JobListParams>([
    {},
    { status: "PENDING" },
    { ordering: "-name" },
    { status: "CANCELLED", ordering: "created_at" },
  ])("round-trips %o", (params) => {
    expect(parse(listSearch(params))).toEqual(params);
  });
});
