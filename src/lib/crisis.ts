/**
 * 危機キーワード検出ユーティリティ
 * yamii の危機検出が使えないときのフォールバック用
 *
 * 語彙の正本は yamii（yamii/domain/services/emotion.py の _crisis_keywords）。
 * ここは同じ内容の写しで、yamii/tests/test_crisis_detection.py が一致を検査する。
 * 照合は小文字化した発話に対して行うので、英字は小文字で書く。
 */

const CRISIS_KEYWORDS = [
  "死にたい", "消えたい", "自殺", "生きる意味がない", "もう限界",
  "自分を傷つけ", "生きていく意味", "死んだ方がマシ", "終わりにしたい", "死のう",
  "死ぬしかない", "生きていたくない", "いなくなりたい", "殺して", "しにたい",
  "きえたい", "首を吊", "首吊", "飛び降り", "リスカ",
  "リストカット", "遺書", "odした", "odして", "オーバードーズ",
  "薬を全部飲", "薬を大量",
];

export function checkCrisisKeywords(message: string): boolean {
  const lower = message.toLowerCase();
  return CRISIS_KEYWORDS.some((kw) => lower.includes(kw));
}
