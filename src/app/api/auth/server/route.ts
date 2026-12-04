import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, RateLimits } from "@/lib/rate-limit";
import { validateExternalHost } from "@/lib/ssrf-protection";
import { parseMisskeyHost } from "@/lib/misskey-host";

// GET /api/auth/server?host= - ログイン前に、サーバーの名前とアイコンを確かめる
export async function GET(req: NextRequest) {
  // 未認証で外部へ fetch するので IP 単位でレート制限
  const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (checkRateLimit(`auth-server:${clientIp}`, RateLimits.MESSAGE_SEND)) {
    return NextResponse.json({ error: "しばらくしてからもう一度お試しください" }, { status: 429 });
  }

  const host = parseMisskeyHost(req.nextUrl.searchParams.get("host") ?? "");
  if (!host || !(await validateExternalHost(host, { skipDNSCheck: false })).valid) {
    return NextResponse.json({ error: "サーバー名が正しくありません" }, { status: 400 });
  }

  try {
    const res = await fetch(`https://${host}/api/meta`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "Yamix (MiAuth)" },
      body: JSON.stringify({ detail: false }),
      // SECURITY: タイムアウトとリダイレクト禁止
      signal: AbortSignal.timeout(5000),
      redirect: "error",
    });
    const meta: { version?: unknown; name?: unknown; iconUrl?: unknown } | null = res.ok ? await res.json() : null;
    if (typeof meta?.version !== "string") {
      return NextResponse.json({ error: "Misskey のサーバーとして応答しませんでした" }, { status: 404 });
    }
    // アイコンは外部が返す値。https の URL だけ通す
    const iconUrl =
      typeof meta.iconUrl === "string" && /^https:\/\/[^\s"'<>]{1,500}$/.test(meta.iconUrl) ? meta.iconUrl : null;
    return NextResponse.json({
      host,
      name: typeof meta.name === "string" && meta.name ? meta.name.slice(0, 60) : host,
      iconUrl,
    });
  } catch {
    return NextResponse.json({ error: "Misskey のサーバーとして応答しませんでした" }, { status: 404 });
  }
}
