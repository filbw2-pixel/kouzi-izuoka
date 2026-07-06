import { describe, it, expect } from "vitest";
import { normalizeAngle, cornersOf, rectsOverlap, screenDeltaToLocal, type OrientedRect } from "@/lib/geometry";

const rect = (geo: [number, number, number, number], rot = 0): OrientedRect => ({ geo, rot });

describe("normalizeAngle", () => {
  it("wraps into [0,360)", () => {
    expect(normalizeAngle(-15)).toBe(345);
    expect(normalizeAngle(360)).toBe(0);
    expect(normalizeAngle(375)).toBe(15);
    expect(normalizeAngle(15)).toBe(15);
    expect(normalizeAngle(720)).toBe(0);
  });
});

describe("cornersOf", () => {
  it("returns axis-aligned corners when rot=0", () => {
    const c = cornersOf(rect([0, 0, 10, 20]));
    expect(c[0]).toEqual({ x: 0, y: 0 });
    expect(c[2]).toEqual({ x: 10, y: 20 });
  });
  it("rotates 90° around center", () => {
    const c = cornersOf(rect([0, 0, 10, 20], 90));
    // 中心(5,10)まわりに90°回転。全点が有限で、外接 boxが入れ替わる
    const xs = c.map((p) => p.x);
    const ys = c.map((p) => p.y);
    expect(Math.round(Math.max(...xs) - Math.min(...xs))).toBe(20); // 幅↔高さ入替
    expect(Math.round(Math.max(...ys) - Math.min(...ys))).toBe(10);
  });
});

describe("rectsOverlap", () => {
  const A = rect([100, 100, 80, 60]);
  it("false when far apart", () => {
    expect(rectsOverlap(A, rect([300, 100, 40, 40]))).toBe(false);
  });
  it("false for an axis-aligned gap", () => {
    expect(rectsOverlap(A, rect([181, 100, 40, 40]))).toBe(false);
  });
  it("true for clear overlap", () => {
    expect(rectsOverlap(A, rect([120, 110, 80, 60]))).toBe(true);
  });
  it("detects a rotated corner poking in that AABB-with-gap would miss", () => {
    expect(rectsOverlap(A, rect([181, 110, 40, 40], 45))).toBe(true);
  });
  it("is symmetric", () => {
    const b = rect([120, 110, 80, 60]);
    expect(rectsOverlap(A, b)).toBe(rectsOverlap(b, A));
  });
});

describe("screenDeltaToLocal", () => {
  it("is identity at 0°", () => {
    expect(screenDeltaToLocal(10, 4, 0)).toEqual({ dx: 10, dy: 4 });
  });
  it("maps a horizontal screen drag to the local vertical axis at 90°", () => {
    const r = screenDeltaToLocal(10, 0, 90);
    expect(Math.round(r.dx)).toBe(0);
    expect(Math.round(r.dy)).toBe(-10);
  });
});
