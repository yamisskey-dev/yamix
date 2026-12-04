import { CUSTOM_LISTENER_ID } from "./listeners";

/** 画像に入れる文字の折り返し。行数の上限を超えたら「…」で切る */
export function wrapText(text: string, charsPerLine: number, maxLines: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    const chars = Array.from(paragraph);
    if (chars.length === 0) lines.push("");
    for (let i = 0; i < chars.length; i += charsPerLine) {
      lines.push(chars.slice(i, i + charsPerLine).join(""));
    }
  }
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const last = Array.from(kept[maxLines - 1]);
  kept[maxLines - 1] = last.slice(0, Math.max(0, charsPerLine - 1)).join("") + "…";
  return kept;
}

/** 画像に載せる URL。本文は URL に載せない */
export function shareUrl(origin: string, listenerId: string): string {
  return listenerId === CUSTOM_LISTENER_ID ? origin : `${origin}/c/${listenerId}`;
}
