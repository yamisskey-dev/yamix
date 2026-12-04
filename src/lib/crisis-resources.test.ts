import { describe, it, expect, beforeEach, vi } from "vitest";
import { CRISIS_RESOURCES, snoozeCrisisAlert, isCrisisAlertSnoozed } from "./crisis-resources";

describe("crisis resources", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });

  it("電話とチャットの両方の窓口を持つ", () => {
    expect(CRISIS_RESOURCES.some((r) => r.href.startsWith("tel:"))).toBe(true);
    expect(CRISIS_RESOURCES.some((r) => r.href.startsWith("https://"))).toBe(true);
  });

  it("何もしなければ先送りされていない", () => {
    expect(isCrisisAlertSnoozed()).toBe(false);
  });

  it("「しばらく表示しない」は 7 日で切れる", () => {
    const now = Date.parse("2026-12-04T00:00:00Z");
    const day = 24 * 60 * 60 * 1000;
    snoozeCrisisAlert(now);

    expect(isCrisisAlertSnoozed(now + 6 * day)).toBe(true);
    expect(isCrisisAlertSnoozed(now + 7 * day + 1)).toBe(false);
  });
});
