import { describe, it, expect } from "vitest";
import {
  EXEMPT_REPLY_LIMIT,
  decideWhenOutOfGenki,
  nextRefillAt,
  toGenki,
  refillDelta,
} from "./genki";

describe("decideWhenOutOfGenki", () => {
  it("危機でなければ止める", () => {
    expect(decideWhenOutOfGenki({ crisisNow: false, exemptUsedToday: 0 })).toBe("blocked");
  });

  it("危機と判定されたら、げんきがなくても応答する", () => {
    expect(decideWhenOutOfGenki({ crisisNow: true, exemptUsedToday: 0 })).toBe("exempt");
  });

  it("免除が始まったあとの数通は、危機語がなくても応答する", () => {
    expect(decideWhenOutOfGenki({ crisisNow: false, exemptUsedToday: 2 })).toBe("exempt");
  });

  it("免除枠を使い切ったら、危機と判定されても静的表示に落とす（話し放題にしない）", () => {
    expect(
      decideWhenOutOfGenki({ crisisNow: true, exemptUsedToday: EXEMPT_REPLY_LIMIT })
    ).toBe("blocked");
  });
});

describe("nextRefillAt", () => {
  it("次の JST 0 時を返す", () => {
    expect(nextRefillAt(new Date("2026-12-04T01:00:00Z")).toISOString()).toBe(
      "2026-12-04T15:00:00.000Z"
    );
  });
});

describe("toGenki", () => {
  it("残高を「あと何通」に直す", () => {
    expect(toGenki(50, 1, 50)).toEqual({ remaining: 50, max: 50 });
    expect(toGenki(7, 2, 50)).toEqual({ remaining: 3, max: 25 });
  });

  it("上限を超えた残高は上限に丸めて見せる", () => {
    expect(toGenki(100, 1, 50)).toEqual({ remaining: 50, max: 50 });
  });
});

describe("refillDelta", () => {
  it("毎朝、上限まで戻す", () => {
    expect(refillDelta(0, 50, 50)).toBe(50);
    expect(refillDelta(20, 50, 50)).toBe(30);
    expect(refillDelta(50, 50, 50)).toBe(0);
  });

  it("上限を超える既存の残高は上限へ丸める", () => {
    expect(refillDelta(100, 50, 50)).toBe(-50);
  });
});
