import { describe, it, expect } from "vitest";
import {
  stripUrls,
  containsSexualContent,
  sanitizeAssistantText,
  StreamingOutputFilter,
  SEXUAL_CONTENT_REPLACEMENT,
} from "./output-filter";

describe("stripUrls", () => {
  it("URL を落とす", () => {
    expect(stripUrls("ここ見て https://example.com/a?b=1 どう？")).toBe("ここ見て  どう？");
    expect(stripUrls("www.example.com に書いてある")).toBe(" に書いてある");
  });

  it("URL に続く日本語は残す", () => {
    expect(stripUrls("https://example.comだよ")).toBe("だよ");
  });

  it("URL がなければそのまま", () => {
    expect(stripUrls("今日はどうだった？")).toBe("今日はどうだった？");
  });
});

describe("containsSexualContent", () => {
  it("露骨な性的描写を検出する", () => {
    expect(containsSexualContent("ゆっくり服を脱がせて、乳首を舐める")).toBe(true);
  });

  it("恋愛的なやりとりや、ふつうの会話は通す", () => {
    expect(containsSexualContent("好きだよ。今日も会えてうれしい")).toBe(false);
    expect(containsSexualContent("それはしんどかったね")).toBe(false);
  });
});

describe("sanitizeAssistantText", () => {
  it("性的な内容は応答ごと差し替える", () => {
    expect(sanitizeAssistantText("乳首を舐める")).toEqual({
      text: SEXUAL_CONTENT_REPLACEMENT,
      replaced: true,
    });
  });

  it("それ以外は URL だけ落とす", () => {
    expect(sanitizeAssistantText("これ https://example.com")).toEqual({
      text: "これ ",
      replaced: false,
    });
  });
});

describe("StreamingOutputFilter", () => {
  function run(chunks: string[]) {
    const filter = new StreamingOutputFilter();
    const out: string[] = [];
    for (const c of chunks) {
      const r = filter.push(c);
      if (r.emit) out.push(r.emit);
      if (r.replaced) return { shown: out.join(""), final: filter.finish(), replaced: true };
    }
    const tail = filter.flush();
    if (tail) out.push(tail);
    return { shown: out.join(""), final: filter.finish(), replaced: false };
  }

  it("チャンクをまたぐ URL も落とし、表示と保存が一致する", () => {
    const r = run(["見てね ht", "tps://exam", "ple.com/x", " またね"]);
    expect(r.shown).toBe("見てね  またね");
    expect(r.final).toBe(r.shown);
  });

  it("URL でない「ht」は遅れて出るだけで失われない", () => {
    const r = run(["right", " now"]);
    expect(r.shown).toBe("right now");
    expect(r.final).toBe("right now");
  });

  it("性的な内容を検出したら差し替えを知らせ、保存する本文も差し替え文になる", () => {
    const r = run(["そっと", "乳首を舐", "める"]);
    expect(r.replaced).toBe(true);
    expect(r.final).toBe(SEXUAL_CONTENT_REPLACEMENT);
  });
});
