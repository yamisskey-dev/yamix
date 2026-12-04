import { describe, it, expect } from "vitest";
import { formatRefillTime, jstHour } from "./genki-display";

describe("formatRefillTime", () => {
  const now = new Date(2026, 11, 4, 22, 30);

  it("翌日の時刻は「あす」で返す", () => {
    expect(formatRefillTime(new Date(2026, 11, 5, 0, 0).toISOString(), now)).toBe("あす 0:00");
  });

  it("同じ日の時刻は「きょう」で返す", () => {
    expect(formatRefillTime(new Date(2026, 11, 4, 23, 5).toISOString(), now)).toBe("きょう 23:05");
  });

  it("2 日以上先は日付で返す", () => {
    expect(formatRefillTime(new Date(2026, 11, 6, 9, 0).toISOString(), now)).toBe("12/6 9:00");
  });

  it("読めない値は空文字を返す", () => {
    expect(formatRefillTime("x", now)).toBe("");
  });
});

describe("jstHour", () => {
  it("UTC 20 時は JST 5 時", () => {
    expect(jstHour(new Date("2026-12-04T20:00:00Z"))).toBe(5);
  });
});
