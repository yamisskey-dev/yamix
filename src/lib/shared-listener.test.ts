import { describe, it, expect } from "vitest";
import { checkShareable, SHARED_DESCRIPTION_MAX } from "./shared-listener";

const mike = { id: "c_1", name: "ミケ", prompt: "のんびりした関西弁で。" };

describe("checkShareable（共有してよいプロンプトか）", () => {
  it("名前のあるプロンプトは共有できる", () => {
    expect(checkShareable(mike, "のんびり聞いてくれる猫")).toEqual({ ok: true });
  });

  it("名前がないと共有できない", () => {
    expect(checkShareable({ ...mike, name: " " }, "").ok).toBe(false);
  });

  it("URL を含むと共有できない（設定にも紹介文にも）", () => {
    expect(checkShareable({ ...mike, prompt: "詳しくは https://example.com" }, "").ok).toBe(false);
    expect(checkShareable(mike, "www.example.com を見て").ok).toBe(false);
  });

  it("性的な内容を含むと共有できない", () => {
    expect(checkShareable({ ...mike, prompt: "愛撫の描写をする" }, "").ok).toBe(false);
  });

  it("紹介文が長すぎると共有できない", () => {
    expect(checkShareable(mike, "あ".repeat(SHARED_DESCRIPTION_MAX + 1)).ok).toBe(false);
  });
});
