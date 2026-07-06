import { describe, it, expect } from "vitest";
import { csvEscape, toCsv, csvHeaders } from "@/lib/csv";

describe("csvEscape", () => {
  it("leaves plain values untouched", () => {
    expect(csvEscape("hello")).toBe("hello");
    expect(csvEscape(42)).toBe("42");
  });
  it("renders null/undefined as empty", () => {
    expect(csvEscape(null)).toBe("");
    expect(csvEscape(undefined)).toBe("");
  });
  it("quotes and escapes commas, quotes and newlines", () => {
    expect(csvEscape("a,b")).toBe('"a,b"');
    expect(csvEscape('he said "hi"')).toBe('"he said ""hi"""');
    expect(csvEscape("line1\nline2")).toBe('"line1\nline2"');
  });
});

describe("toCsv", () => {
  it("prepends a UTF-8 BOM by default and joins with CRLF", () => {
    const out = toCsv([
      ["a", "b"],
      ["1", "2"],
    ]);
    expect(out.startsWith("\uFEFF")).toBe(true);
    expect(out).toBe("\uFEFFa,b\r\n1,2");
  });
  it("can omit the BOM", () => {
    expect(toCsv([["x"]], false)).toBe("x");
  });
  it("escapes cells that need quoting", () => {
    expect(toCsv([["a,b", "c"]], false)).toBe('"a,b",c');
  });
});

describe("csvHeaders", () => {
  it("sets csv content-type and an encoded filename", () => {
    const h = csvHeaders("提出一覧.csv") as Record<string, string>;
    expect(h["Content-Type"]).toContain("text/csv");
    expect(h["Content-Disposition"]).toContain("filename*=UTF-8''");
    expect(h["Content-Disposition"]).toContain(encodeURIComponent("提出一覧.csv"));
  });
});
