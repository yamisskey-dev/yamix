/**
 * Misskey のサーバー名と MiAuth の URL。ログイン画面（ブラウザ）とログイン API（サーバー）の両方で使う。
 */

const HOST_RE = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;

/**
 * 利用者が入れた文字列からサーバーのドメインを取り出す。
 * ドメイン、URL、@user@host のどれでもよい。公開ドメイン名の形でなければ null
 */
export function parseMisskeyHost(input: string): string | null {
  const host = input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/^.*@/, "");
  return HOST_RE.test(host) ? host : null;
}

/** 前に使ったサーバー（ブラウザに覚えておく）。新しいものを先頭に 3 つまで */
export function rememberHost(hosts: string[], host: string): string[] {
  return [host, ...hosts.filter((h) => h !== host)].slice(0, 3);
}

const SESSION_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** MiAuth の session ID（こちらで発行した UUID）の形か */
export function isMiAuthSession(value: unknown): value is string {
  return typeof value === "string" && SESSION_RE.test(value);
}

/** Misskey の許可画面の URL。求めるのはアカウント情報の読み取りだけ */
export function buildMiAuthUrl(host: string, session: string, webUrl: string): string {
  const url = new URL(`https://${host}/miauth/${session}`);
  url.searchParams.set("name", "Yamix");
  url.searchParams.set("icon", `${webUrl}/icons/icon-512x512.png`);
  url.searchParams.set("callback", `${webUrl}/api/auth/callback`);
  url.searchParams.set("permission", "read:account");
  return url.toString();
}

const LOGIN_ERRORS: Record<string, string> = {
  state: "ログインの手続きを確認できませんでした。もう一度お試しください。",
  expired: "時間が経ちすぎました。もう一度お試しください。",
  denied: "Misskey 側で許可されませんでした。",
  user: "Misskey から受け取ったアカウント情報が正しくありませんでした。",
  failed: "ログインに失敗しました。もう一度お試しください。",
};

/** callback が ?error= で返したコードを、画面に出す文にする */
export function loginErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  return LOGIN_ERRORS[code] ?? LOGIN_ERRORS.failed;
}
