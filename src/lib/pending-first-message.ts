/**
 * ランディングで書いた 1 通を、ログイン（Misskey への往復）のあとまで持ち越す。
 * sessionStorage に置くので、タブを閉じれば消える。サーバーには送らない。
 */
export const PENDING_FIRST_MESSAGE_KEY = "yamix_pending_first_message";

/** 取り出して消す（1 回だけ使う） */
export function takePendingFirstMessage(): string | null {
  const value = sessionStorage.getItem(PENDING_FIRST_MESSAGE_KEY);
  if (value !== null) sessionStorage.removeItem(PENDING_FIRST_MESSAGE_KEY);
  return value;
}
