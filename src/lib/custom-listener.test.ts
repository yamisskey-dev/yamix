import { describe, it, expect } from "vitest";
import {
  composeCustomListener,
  CUSTOM_LISTENER_MAX_COUNT,
  parseStoredListeners,
  serializeListeners,
  validateListeners,
} from "./custom-listener";

const mike = { id: "c_1", name: "ミケ", prompt: "のんびりした関西弁で。\nアドバイスより、まず聞いてほしい。" };

describe("composeCustomListener", () => {
  it("名前があれば先頭に添え、プロンプトはそのまま渡す", () => {
    expect(composeCustomListener(mike)).toBe(`名前: ミケ\n${mike.prompt}`);
  });

  it("名前がなければプロンプトだけ", () => {
    expect(composeCustomListener({ name: " ", prompt: "敬語で話してください" })).toBe("敬語で話してください");
  });
});

describe("複数のプロンプトの保存形式", () => {
  it("一覧を JSON にして読み戻せる", () => {
    expect(parseStoredListeners(serializeListeners([mike]))).toEqual([mike]);
  });

  it("以前の 1 本のカスタムプロンプトは、1 体のプロンプトとして読む", () => {
    expect(parseStoredListeners("敬語で話してください")).toEqual([
      { id: "c_legacy", name: "", prompt: "敬語で話してください" },
    ]);
  });

  it("空なら 0 体", () => {
    expect(parseStoredListeners("")).toEqual([]);
  });
});

describe("validateListeners", () => {
  it("正しい一覧を通す（余分な項目は落とす）", () => {
    expect(validateListeners([{ ...mike, extra: "x" }])).toEqual({ ok: true, listeners: [mike] });
  });

  it("id の形式、重複、体数、長さを検証する", () => {
    expect(validateListeners([{ ...mike, id: "ai" }]).ok).toBe(false);
    expect(validateListeners([mike, mike]).ok).toBe(false);
    expect(
      validateListeners(Array.from({ length: CUSTOM_LISTENER_MAX_COUNT + 1 }, (_, i) => ({ ...mike, id: `c_${i}` }))).ok
    ).toBe(false);
    expect(validateListeners([{ ...mike, prompt: "あ".repeat(2001) }]).ok).toBe(false);
    expect(validateListeners([{ ...mike, name: "あ".repeat(31) }]).ok).toBe(false);
    expect(validateListeners([{ ...mike, name: 1 }]).ok).toBe(false);
    expect(validateListeners("x").ok).toBe(false);
  });

  it("アイコンは Petdex の画像の URL だけを通す", () => {
    const avatar = "https://assets.petdex.dev/pets/doraemon-58b12a5012e0/sprite.webp";
    expect(validateListeners([{ ...mike, avatar }])).toEqual({ ok: true, listeners: [{ ...mike, avatar }] });
    expect(validateListeners([{ ...mike, avatar: "https://evil.example/a.png" }]).ok).toBe(false);
    expect(validateListeners([{ ...mike, avatar: "javascript:alert(1)" }]).ok).toBe(false);
  });
});
