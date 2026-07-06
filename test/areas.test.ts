import { describe, it, expect } from "vitest";
import { validateLayout, resolveLayout, DEFAULT_LAYOUT, DEFAULT_AREAS, uid } from "@/lib/areas";

const okArea = (id: string) => ({ id, name: "部屋", sub: "", geo: [10, 10, 40, 40] as [number, number, number, number], points: ["床"] });

describe("validateLayout", () => {
  it("accepts a valid layout", () => {
    const r = validateLayout({ areas: [okArea("a")], symptoms: ["キズ"] });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.layout.areas[0].id).toBe("a");
      expect(r.layout.areas[0].rot).toBe(0); // 正規化される
    }
  });

  it("rejects empty areas", () => {
    const r = validateLayout({ areas: [], symptoms: [] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("areas");
  });

  it("rejects non-object", () => {
    expect(validateLayout(null).ok).toBe(false);
    expect(validateLayout("x").ok).toBe(false);
  });

  it("rejects bad geo (not 4 numbers)", () => {
    const r = validateLayout({ areas: [{ id: "a", name: "x", sub: "", geo: [1, 2, 3], points: [] }], symptoms: [] });
    expect(r.ok).toBe(false);
  });

  it("rejects duplicate ids", () => {
    const r = validateLayout({ areas: [okArea("dup"), okArea("dup")], symptoms: [] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("重複");
  });

  it("accepts optional numeric rot and rejects non-numeric rot", () => {
    expect(validateLayout({ areas: [{ ...okArea("a"), rot: 45 }], symptoms: [] }).ok).toBe(true);
    expect(validateLayout({ areas: [{ ...okArea("a"), rot: "45" }], symptoms: [] }).ok).toBe(false);
  });

  it("falls back to default symptoms when none valid", () => {
    const r = validateLayout({ areas: [okArea("a")], symptoms: [] });
    if (r.ok) expect(r.layout.symptoms.length).toBeGreaterThan(0);
  });
});

describe("resolveLayout", () => {
  it("returns default on garbage input", () => {
    expect(resolveLayout(null)).toBe(DEFAULT_LAYOUT);
    expect(resolveLayout("nope")).toBe(DEFAULT_LAYOUT);
  });

  it("uses default areas when none valid", () => {
    const r = resolveLayout({ areas: [{ bad: true }], symptoms: [] });
    expect(r.areas).toBe(DEFAULT_AREAS);
  });

  it("normalizes rot to 0 when missing and preserves valid areas", () => {
    const r = resolveLayout({ areas: [okArea("a")], symptoms: ["X"] });
    expect(r.areas[0].id).toBe("a");
    expect(r.areas[0].rot).toBe(0);
    expect(r.symptoms).toEqual(["X"]);
  });

  it("preserves an explicit rot", () => {
    const r = resolveLayout({ areas: [{ ...okArea("a"), rot: 90 }], symptoms: ["X"] });
    expect(r.areas[0].rot).toBe(90);
  });
});

describe("uid", () => {
  it("produces distinct short ids", () => {
    const a = uid();
    const b = uid();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThan(0);
  });
});
