import { describe, it, expect } from "vitest";
import { isPetdexSprite, toPetdexResults } from "./petdex";

const SPRITE = "https://assets.petdex.dev/pets/doraemon-58b12a5012e0/sprite.webp";

describe("isPetdexSprite", () => {
  it("Petdex の配信元にあるスプライトだけを通す", () => {
    expect(isPetdexSprite(SPRITE)).toBe(true);
    expect(isPetdexSprite("https://evil.example/pets/a/sprite.webp")).toBe(false);
    expect(isPetdexSprite("https://assets.petdex.dev.evil.example/pets/a/sprite.webp")).toBe(false);
    expect(isPetdexSprite("https://assets.petdex.dev/pets/../x/sprite.webp")).toBe(false);
    expect(isPetdexSprite(`${SPRITE}?x=1`)).toBe(false);
    expect(isPetdexSprite("javascript:alert(1)")).toBe(false);
    expect(isPetdexSprite(undefined)).toBe(false);
  });
});

describe("toPetdexResults", () => {
  it("検索結果から、名前と画像だけを取り出す（配信元が違うものは捨てる）", () => {
    const results = toPetdexResults({
      pets: [
        { slug: "doraemon", displayName: "Doraemon", spritesheetPath: SPRITE, submittedBy: { name: "x" } },
        { slug: "bad", displayName: "Bad", spritesheetPath: "https://evil.example/sprite.webp" },
        { slug: 1 },
      ],
      nextCursor: 12,
    });
    expect(results).toEqual({ pets: [{ slug: "doraemon", name: "Doraemon", sprite: SPRITE }], nextCursor: 12 });
  });

  it("形が違う応答は空にする", () => {
    expect(toPetdexResults(null)).toEqual({ pets: [], nextCursor: null });
    expect(toPetdexResults({ pets: "x" })).toEqual({ pets: [], nextCursor: null });
  });
});
