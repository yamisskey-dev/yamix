/**
 * 今日のげんき: YAMI を「プロンプトとあと何通話せるか」として見せる。
 * 依存の上限はこの 1 日の通数で、付与量＝上限＝初期残高にして毎朝満タンに戻す。
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** げんきが切れた状態で、危機の免除として応答する通数の上限（1 日あたり） */
export const EXEMPT_REPLY_LIMIT = 5;

/**
 * げんきが切れているときに届いた発話をどう扱うか。
 * - 危機と判定されたら、その発話とその後の数通までは応答する
 * - 免除枠を使い切ったら、次に回復するまで窓口の静的表示に落とす
 *   （危機語を使えば長く話せる、という学習を作らない）
 */
export function decideWhenOutOfGenki(input: {
  crisisNow: boolean;
  exemptUsedToday: number;
}): "exempt" | "blocked" {
  if (input.exemptUsedToday >= EXEMPT_REPLY_LIMIT) return "blocked";
  return input.crisisNow || input.exemptUsedToday > 0 ? "exempt" : "blocked";
}

/** 次にげんきが戻る時刻（次の JST 0 時） */
export function nextRefillAt(now: Date = new Date()): Date {
  const jst = now.getTime() + JST_OFFSET_MS;
  return new Date(jst - (jst % DAY_MS) + DAY_MS - JST_OFFSET_MS);
}

export function toGenki(
  balance: number,
  costPerMessage: number,
  maxBalance: number
): { remaining: number; max: number } {
  const cost = Math.max(1, costPerMessage);
  return {
    remaining: Math.floor(Math.min(balance, maxBalance) / cost),
    max: Math.floor(maxBalance / cost),
  };
}

/** 日次の付与で残高に足す量（上限を超えていれば負になり、上限へ丸める） */
export function refillDelta(balance: number, grant: number, maxBalance: number): number {
  return Math.min(balance + grant, maxBalance) - balance;
}
