import { describe, it, expect } from "vitest";
import {
  parseInspectionFilters,
  filtersToQuery,
  hasAnyFilter,
  applyInspectionFilters,
} from "@/lib/admin/inspectionFilter";

describe("parseInspectionFilters", () => {
  it("defaults to empty", () => {
    const f = parseInspectionFilters({});
    expect(f).toEqual({ status: null, q: "", from: "", to: "", mine: false });
  });
  it("parses valid status and mine, trims q", () => {
    const f = parseInspectionFilters({ status: "done", q: "  田中 ", mine: "1", from: "2026-01-01", to: "2026-02-01" });
    expect(f.status).toBe("done");
    expect(f.q).toBe("田中");
    expect(f.mine).toBe(true);
    expect(f.from).toBe("2026-01-01");
  });
  it("ignores invalid status and mine!=1", () => {
    const f = parseInspectionFilters({ status: "bogus", mine: "true" });
    expect(f.status).toBeNull();
    expect(f.mine).toBe(false);
  });
});

describe("filtersToQuery", () => {
  it("returns empty string with no filters", () => {
    expect(filtersToQuery(parseInspectionFilters({}))).toBe("");
  });
  it("serializes active filters", () => {
    const f = parseInspectionFilters({ status: "in_progress", q: "abc", mine: "1" });
    const qs = filtersToQuery(f);
    expect(qs.startsWith("?")).toBe(true);
    expect(qs).toContain("status=in_progress");
    expect(qs).toContain("q=abc");
    expect(qs).toContain("mine=1");
  });
  it("overrides via extra and deletes with empty string", () => {
    const f = parseInspectionFilters({ status: "done" });
    expect(filtersToQuery(f, { status: "" })).toBe("");
    expect(filtersToQuery(f, { status: "submitted" })).toContain("status=submitted");
  });
});

describe("hasAnyFilter", () => {
  it("false when empty, true when any set", () => {
    expect(hasAnyFilter(parseInspectionFilters({}))).toBe(false);
    expect(hasAnyFilter(parseInspectionFilters({ q: "x" }))).toBe(true);
    expect(hasAnyFilter(parseInspectionFilters({ mine: "1" }))).toBe(true);
  });
});

describe("applyInspectionFilters", () => {
  // 呼び出しを記録するフェイクのクエリビルダ
  function fakeQuery() {
    const calls: { m: string; args: unknown[] }[] = [];
    const q: Record<string, (...a: unknown[]) => unknown> = {};
    for (const m of ["eq", "ilike", "gte", "lte"]) {
      q[m] = (...args: unknown[]) => {
        calls.push({ m, args });
        return q;
      };
    }
    return { q, calls };
  }

  it("applies nothing when no filters", () => {
    const { q, calls } = fakeQuery();
    applyInspectionFilters(q, parseInspectionFilters({}), "user-1");
    expect(calls).toHaveLength(0);
  });

  it("applies status, mine(assignee), search and date range", () => {
    const { q, calls } = fakeQuery();
    const f = parseInspectionFilters({ status: "done", mine: "1", q: "山田", from: "2026-01-01", to: "2026-01-31" });
    applyInspectionFilters(q, f, "user-42");
    const byMethod = (m: string) => calls.filter((c) => c.m === m);
    expect(byMethod("eq")).toEqual([
      { m: "eq", args: ["status", "done"] },
      { m: "eq", args: ["assignee_id", "user-42"] },
    ]);
    expect(byMethod("ilike")[0].args).toEqual(["resident_name", "%山田%"]);
    expect(byMethod("gte")[0].args[0]).toBe("submitted_at");
    expect(byMethod("lte")[0].args[0]).toBe("submitted_at");
    expect(String(byMethod("gte")[0].args[1])).toContain("2026-01-01");
    expect(String(byMethod("lte")[0].args[1])).toContain("2026-01-31");
  });
});
