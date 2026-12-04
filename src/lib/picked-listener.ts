/**
 * 「プロンプトをさがす」で選んだプロンプトを、ホームの相談フォームへ引き継ぐ。
 * sessionStorage に置いて、ホームが 1 回だけ取り出す。
 */
export const PICKED_LISTENER_KEY = "yamix_picked_listener";

export function takePickedListener(): string | undefined {
  if (typeof window === "undefined") return undefined;
  const value = sessionStorage.getItem(PICKED_LISTENER_KEY);
  if (value === null) return undefined;
  sessionStorage.removeItem(PICKED_LISTENER_KEY);
  return value;
}
