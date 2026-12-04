import { describe, it, expect } from "vitest";
import { wrapText, shareUrl } from "./share-image";

describe("wrapText", () => {
  it("指定の文字数で折り返す", () => {
    expect(wrapText("あいうえおかきくけこ", 4, 10)).toEqual(["あいうえ", "おかきく", "けこ"]);
  });

  it("改行を保つ", () => {
    expect(wrapText("あい\nうえ", 10, 10)).toEqual(["あい", "うえ"]);
  });

  it("行数の上限を超えたら「…」で切る", () => {
    expect(wrapText("あいうえおかきくけこ", 4, 2)).toEqual(["あいうえ", "おかき…"]);
  });
});

describe("shareUrl", () => {
  it("運営のプロンプトは計測用の短いパス、自作は入口だけ", () => {
    expect(shareUrl("https://mix.example", "ai")).toBe("https://mix.example/c/ai");
    expect(shareUrl("https://mix.example", "c_1")).toBe("https://mix.example");
  });
});
