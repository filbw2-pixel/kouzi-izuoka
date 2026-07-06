import { describe, it, expect } from "vitest";
import { isStatus, statusLabel, STATUS_ORDER, STATUS_LABEL } from "@/lib/status";

describe("isStatus", () => {
  it("accepts known statuses", () => {
    expect(isStatus("submitted")).toBe(true);
    expect(isStatus("in_progress")).toBe(true);
    expect(isStatus("done")).toBe(true);
  });
  it("rejects anything else", () => {
    expect(isStatus("nope")).toBe(false);
    expect(isStatus(null)).toBe(false);
    expect(isStatus(undefined)).toBe(false);
    expect(isStatus(1)).toBe(false);
  });
});

describe("statusLabel", () => {
  it("labels known statuses", () => {
    expect(statusLabel("done")).toBe(STATUS_LABEL.done);
  });
  it("defaults unknown/null to 未対応", () => {
    expect(statusLabel(null)).toBe("未対応");
    expect(statusLabel("weird")).toBe("未対応");
  });
});

describe("STATUS_ORDER", () => {
  it("is the workflow order", () => {
    expect(STATUS_ORDER).toEqual(["submitted", "in_progress", "done"]);
  });
});
