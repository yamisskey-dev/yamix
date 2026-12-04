import { describe, it, expect, vi } from "vitest";

vi.mock("./prisma", () => ({ prisma: {} }));

import { isoWeekJst } from "./metrics";

describe("isoWeekJst", () => {
  it("JST の日付で ISO 週を返す", () => {
    // 2026-12-04 (金) JST
    expect(isoWeekJst(new Date("2026-12-04T03:00:00Z"))).toBe("2026-W49");
  });

  it("JST で月曜になった時点で次の週になる", () => {
    // 2026-12-06 (日) 23:30 JST → W49
    expect(isoWeekJst(new Date("2026-12-06T14:30:00Z"))).toBe("2026-W49");
    // 2026-12-07 (月) 00:30 JST → W50
    expect(isoWeekJst(new Date("2026-12-06T15:30:00Z"))).toBe("2026-W50");
  });

  it("年またぎの週は ISO の年で数える", () => {
    // 2027-01-01 (金) は 2026-W53
    expect(isoWeekJst(new Date("2027-01-01T03:00:00Z"))).toBe("2026-W53");
  });
});
