import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { RedisService } from "@/lib/redis";
import { detectInstance, isMisskeyLike } from "@/lib/detect-instance";
import { logger } from "@/lib/logger";
import { parseJsonBody, ErrorResponses } from "@/lib/api-helpers";
import { checkRateLimit, RateLimits } from "@/lib/rate-limit";
import { validateExternalHost } from "@/lib/ssrf-protection";
import { buildMiAuthUrl, parseMisskeyHost } from "@/lib/misskey-host";
import { MIAUTH_TTL_SECONDS, miAuthStateKey, createMiAuthCookie } from "@/lib/miauth-state";

const WEB_URL = process.env.WEB_URL || "http://localhost:3000";

// POST /api/auth/misskey-login - MiAuth を始める
// session ID はこちらで発行し、サーバー名と一緒に 10 分だけ覚えておく。
// 同じ ID を cookie にも入れ、始めたブラウザでしか完了できないようにする。
export async function POST(req: NextRequest) {
  // 未認証エンドポイントなので IP 単位でレート制限（外部 fetch の踏み台化を防ぐ）
  const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (checkRateLimit(`misskey-login:${clientIp}`, RateLimits.AUTH)) {
    return NextResponse.json({ error: "試行回数が多すぎます。少し待ってからお試しください。" }, { status: 429 });
  }

  const bodyResult = await parseJsonBody<{ host?: unknown }>(req);
  if ("error" in bodyResult) return bodyResult.error;

  const host = typeof bodyResult.data.host === "string" ? parseMisskeyHost(bodyResult.data.host) : null;
  if (!host) {
    return NextResponse.json(
      { error: "サーバー名が正しくありません。misskey.io のようなドメインか、@you@misskey.io を入れてください。" },
      { status: 400 }
    );
  }

  // SSRF 対策: 外部 fetch の前にホストを検証
  const hostValidation = await validateExternalHost(host, { skipDNSCheck: false });
  if (!hostValidation.valid) {
    return NextResponse.json({ error: "このサーバーにはつなげません。" }, { status: 400 });
  }

  try {
    // 許可画面へ送る前に、Misskey（とその派生）か確かめる。違えば飛んだ先で 404 になるだけなので
    const instanceType = await detectInstance(host);
    if (!instanceType || !isMisskeyLike(instanceType)) {
      return NextResponse.json(
        { error: `${host} は Misskey のサーバーとして応答しませんでした。綴りを確かめてください。` },
        { status: 400 }
      );
    }

    const session = randomUUID();
    await RedisService.setWithExpiry(miAuthStateKey(session), JSON.stringify({ host, instanceType }), MIAUTH_TTL_SECONDS);

    logger.info("Started MiAuth", { host });

    const response = NextResponse.json({ url: buildMiAuthUrl(host, session, WEB_URL), host });
    response.headers.set("Set-Cookie", createMiAuthCookie(session));
    return response;
  } catch (error) {
    logger.error("Misskey login error:", {}, error);
    return ErrorResponses.internalError();
  }
}
