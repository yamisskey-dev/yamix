import { describe, it, expect } from "vitest";
import { composeCustomListener, parseCustomListener, CUSTOM_LISTENER_MAX_LENGTH } from "./custom-listener";

const fields = {
  name: "ミケ",
  firstPerson: "ぼく",
  callsYou: "相棒",
  tone: "のんびりした関西弁",
  background: "古本屋で店番をしている猫。\n雨の日が好き。",
};

describe("custom listener", () => {
  it("欄を連結して 1 本の設定文にし、読み戻せる", () => {
    const text = composeCustomListener(fields);
    expect(text).toContain("名前: ミケ");
    expect(parseCustomListener(text)).toEqual(fields);
  });

  it("空の欄は書き出さない", () => {
    const text = composeCustomListener({ ...fields, firstPerson: "", tone: " " });
    expect(text).not.toContain("一人称");
    expect(text).not.toContain("口調");
  });

  it("欄の形式でない既存のカスタムプロンプトは、設定の欄にそのまま入る", () => {
    expect(parseCustomListener("敬語で話してください")).toEqual({
      name: "",
      firstPerson: "",
      callsYou: "",
      tone: "",
      background: "敬語で話してください",
    });
  });

  it("上限は既存のカスタムプロンプトと同じ 2000 字", () => {
    expect(CUSTOM_LISTENER_MAX_LENGTH).toBe(2000);
  });
});
