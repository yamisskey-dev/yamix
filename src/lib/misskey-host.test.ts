import { describe, it, expect } from "vitest";
import { parseMisskeyHost, rememberHost, buildMiAuthUrl, isMiAuthSession, loginErrorMessage } from "./misskey-host";

describe("parseMisskeyHost", () => {
  it("ドメイン、URL、ハンドルのどれからでもサーバー名を取り出す", () => {
    expect(parseMisskeyHost("yami.ski")).toBe("yami.ski");
    expect(parseMisskeyHost("  Misskey.IO ")).toBe("misskey.io");
    expect(parseMisskeyHost("https://misskey.io/@someone")).toBe("misskey.io");
    expect(parseMisskeyHost("@someone@yami.ski")).toBe("yami.ski");
  });

  it("公開ドメイン名の形でなければ null を返す", () => {
    expect(parseMisskeyHost("")).toBeNull();
    expect(parseMisskeyHost("localhost")).toBeNull();
    expect(parseMisskeyHost("127.0.0.1")).toBeNull();
    expect(parseMisskeyHost("misskey.io:8080")).toBeNull();
    expect(parseMisskeyHost("exa mple.com")).toBeNull();
    expect(parseMisskeyHost("evil.example?x=.io")).toBeNull();
  });
});

describe("rememberHost", () => {
  it("新しいものを先頭に、重複なしで 3 つまで覚える", () => {
    expect(rememberHost(["a.example", "b.example"], "b.example")).toEqual(["b.example", "a.example"]);
    expect(rememberHost(["a.example", "b.example", "c.example"], "d.example")).toEqual([
      "d.example",
      "a.example",
      "b.example",
    ]);
  });
});

describe("buildMiAuthUrl", () => {
  it("読み取りだけの権限で、戻り先とアイコンを付けた許可画面の URL を作る", () => {
    const url = new URL(buildMiAuthUrl("yami.ski", "11111111-2222-3333-4444-555555555555", "https://mix.yami.ski"));
    expect(url.origin + url.pathname).toBe("https://yami.ski/miauth/11111111-2222-3333-4444-555555555555");
    expect(url.searchParams.get("name")).toBe("Yamix");
    expect(url.searchParams.get("permission")).toBe("read:account");
    expect(url.searchParams.get("callback")).toBe("https://mix.yami.ski/api/auth/callback");
    expect(url.searchParams.get("icon")).toBe("https://mix.yami.ski/icons/icon-512x512.png");
  });
});

describe("isMiAuthSession", () => {
  it("UUID の形だけを通す", () => {
    expect(isMiAuthSession("11111111-2222-3333-4444-555555555555")).toBe(true);
    expect(isMiAuthSession("../../x")).toBe(false);
    expect(isMiAuthSession(null)).toBe(false);
  });
});

describe("loginErrorMessage", () => {
  it("知っているコードは文にし、知らないコードは一般的な文にする", () => {
    expect(loginErrorMessage("denied")).toContain("許可");
    expect(loginErrorMessage("<script>")).toBe(loginErrorMessage("failed"));
    expect(loginErrorMessage(null)).toBeNull();
  });
});
