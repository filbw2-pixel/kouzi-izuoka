import { describe, it, expect, afterEach } from "vitest";
import { buildMessage, baseUrlFromRequest } from "@/lib/notify";
import { tokenRequired } from "@/lib/links";

describe("buildMessage", () => {
  const notice = {
    propertyName: "グロースハイツ",
    roomLabel: "105号室",
    residentName: "山田太郎",
    confirmedOn: "2026-07-01",
    reportCount: 3,
    inspectionId: "insp-1",
    baseUrl: "https://example.com",
  };
  it("includes property, room, resident and count", () => {
    const m = buildMessage(notice);
    expect(m).toContain("グロースハイツ 105号室");
    expect(m).toContain("山田太郎");
    expect(m).toContain("3件");
    expect(m).toContain("https://example.com/admin/insp-1");
  });
  it("omits the detail link when baseUrl is empty", () => {
    const m = buildMessage({ ...notice, baseUrl: "" });
    expect(m).not.toContain("詳細:");
  });
});

describe("baseUrlFromRequest", () => {
  const origEnv = process.env.NEXT_PUBLIC_APP_URL;
  afterEach(() => {
    if (origEnv === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = origEnv;
  });

  it("prefers NEXT_PUBLIC_APP_URL (trailing slash trimmed)", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://app.example.com/";
    const req = new Request("https://ignored.local/");
    expect(baseUrlFromRequest(req)).toBe("https://app.example.com");
  });

  it("falls back to forwarded host + proto", () => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    const req = new Request("https://x/", { headers: { "x-forwarded-host": "host.example", "x-forwarded-proto": "https" } });
    expect(baseUrlFromRequest(req)).toBe("https://host.example");
  });
});

describe("tokenRequired", () => {
  const orig = process.env.INSPECT_REQUIRE_TOKEN;
  afterEach(() => {
    if (orig === undefined) delete process.env.INSPECT_REQUIRE_TOKEN;
    else process.env.INSPECT_REQUIRE_TOKEN = orig;
  });
  it("defaults to true when unset", () => {
    delete process.env.INSPECT_REQUIRE_TOKEN;
    expect(tokenRequired()).toBe(true);
  });
  it("is false only when explicitly 'false'", () => {
    process.env.INSPECT_REQUIRE_TOKEN = "false";
    expect(tokenRequired()).toBe(false);
    process.env.INSPECT_REQUIRE_TOKEN = "true";
    expect(tokenRequired()).toBe(true);
  });
});
