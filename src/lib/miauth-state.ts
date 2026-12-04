/**
 * MiAuth の途中の状態（ログイン開始から callback まで）
 */

/** 許可画面で迷っても間に合う長さ */
export const MIAUTH_TTL_SECONDS = 600;

export const MIAUTH_COOKIE = "yamix-miauth";

export function miAuthStateKey(session: string): string {
  return `login/miauth/${session}`;
}

const secure = () => (process.env.NODE_ENV === "production" ? "; Secure" : "");

/** 始めたブラウザに session ID を持たせる。Misskey から戻る遷移（GET）で届くよう SameSite=Lax */
export function createMiAuthCookie(session: string): string {
  return `${MIAUTH_COOKIE}=${session}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=${MIAUTH_TTL_SECONDS}${secure()}`;
}

export function clearMiAuthCookie(): string {
  return `${MIAUTH_COOKIE}=; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=0${secure()}`;
}
