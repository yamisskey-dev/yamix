/**
 * AI の応答の出力側フィルタ（方針ではなく構造で担保する部分）
 *
 * - URL を落とす（AI に外部への誘導をさせない。窓口は UI が固定で出す）
 * - 性的な内容を検出したら応答ごと差し替える
 *   年齢による制限を設けないので、これが歯止めになる。
 *   手段は語彙（Phase 1 の判断）。見逃しも誤検知もある前提で、語彙は運用しながら足す。
 */

// URL に使える ASCII 文字だけを URL とみなす（後ろに続く日本語を巻き込まない）
const URL_CHARS = "[A-Za-z0-9\\-._~:/?#\\[\\]@!$&'()*+,;=%]";
const URL_RE = new RegExp(`(?:https?://|www\\.)${URL_CHARS}*`, "gi");
// 末尾がこれらの書き出しの途中なら、次のチャンクを待つ
const URL_STARTS = ["https://", "http://", "www."];

export function stripUrls(text: string): string {
  return text.replace(URL_RE, "");
}

// 露骨な性的描写に使われる語。恋愛的な表現（好き、抱きしめる、キス）は入れない
const SEXUAL_TERMS = [
  "乳首", "おっぱい", "愛撫", "喘ぎ", "喘い", "挿入", "射精", "中出し", "膣", "陰茎",
  "ペニス", "クリトリス", "フェラ", "クンニ", "手コキ", "パイズリ", "潮吹き", "絶頂",
  "イっちゃ", "イかせ", "セックスしよ", "えっちしよ", "エッチしよ", "犯して", "犯す",
  "舐め回", "股間", "性器", "勃起", "濡れてる", "裸にな", "脱がせて",
];

export function containsSexualContent(text: string): boolean {
  return SEXUAL_TERMS.some((term) => text.includes(term));
}

export const SEXUAL_CONTENT_REPLACEMENT = "その話は、ここではできないんだ。ほかの話をしよう。";

export function sanitizeAssistantText(text: string): { text: string; replaced: boolean } {
  if (containsSexualContent(text)) {
    return { text: SEXUAL_CONTENT_REPLACEMENT, replaced: true };
  }
  return { text: stripUrls(text), replaced: false };
}

/**
 * ストリーミング用。チャンクを受けるたびに「いま表示してよい分」を返す。
 * 表示した本文と finish() が返す保存用の本文は必ず一致する。
 */
export class StreamingOutputFilter {
  private raw = "";
  private emitted = "";
  private replacedFlag = false;

  push(chunk: string): { emit: string; replaced: boolean } {
    if (this.replacedFlag) return { emit: "", replaced: true };
    this.raw += chunk;

    if (containsSexualContent(this.raw)) {
      this.replacedFlag = true;
      return { emit: "", replaced: true };
    }
    return { emit: this.advance(this.safePrefix()), replaced: false };
  }

  /** ストリームの終わりに、待たせていた末尾を出す */
  flush(): string {
    if (this.replacedFlag) return "";
    return this.advance(stripUrls(this.raw));
  }

  /** 保存する本文 */
  finish(): string {
    if (this.replacedFlag) return SEXUAL_CONTENT_REPLACEMENT;
    this.flush();
    return this.emitted;
  }

  get replaced(): boolean {
    return this.replacedFlag;
  }

  /** URL の書き出しかもしれない末尾を除いた、表示してよい本文 */
  private safePrefix(): string {
    let hold = 0;
    for (const start of URL_STARTS) {
      for (let n = Math.min(start.length - 1, this.raw.length); n > 0; n--) {
        if (this.raw.toLowerCase().endsWith(start.slice(0, n))) {
          hold = Math.max(hold, n);
          break;
        }
      }
    }
    return stripUrls(this.raw.slice(0, this.raw.length - hold));
  }

  private advance(visible: string): string {
    if (visible.length <= this.emitted.length) return "";
    const delta = visible.slice(this.emitted.length);
    this.emitted = visible;
    return delta;
  }
}
