import { NextRequest, NextResponse } from "next/server";
import { isMiAuthSession } from "@/lib/misskey-host";
import { MIAUTH_COOKIE, miAuthStateKey, clearMiAuthCookie } from "@/lib/miauth-state";
import { countEvent } from "@/lib/metrics";
import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { RedisService } from "@/lib/redis";
import { logger } from "@/lib/logger";
import { createJWT, createTokenCookie } from "@/lib/jwt";
import { getEconomyConfig } from "@/lib/economy";
import { validateExternalHost } from "@/lib/ssrf-protection";

// Generate an ETH-style address (0x + 40 hex chars)
function generateAddress(): string {
  return "0x" + randomBytes(20).toString("hex");
}

const WEB_URL = process.env.WEB_URL || "http://localhost:3000";

interface MiAuthCheck {
  ok?: boolean;
  user?: {
    username?: unknown;
    name?: unknown;
    avatarUrl?: unknown;
  };
}

interface MisskeyUser {
  username: string;
  name?: string;
  avatarUrl?: string;
}

// 失敗は理由のコードを付けてログイン画面へ戻す（文にするのは画面側）
function fail(code: string): NextResponse {
  const response = NextResponse.redirect(`${WEB_URL}/?error=${code}`, 303);
  response.headers.append("Set-Cookie", clearMiAuthCookie());
  return response;
}

// GET /api/auth/callback?session=... - Misskey の許可画面から戻る
export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get("session");
  if (!isMiAuthSession(sessionId)) return fail("state");

  // SECURITY: ログインを始めたブラウザか確かめる。
  // これがないと、他人が自分のアカウントで許可した URL を踏ませて、その人としてログインさせられる
  if (req.cookies.get(MIAUTH_COOKIE)?.value !== sessionId) return fail("state");

  try {
    // 一度だけ使える（取り出したらすぐ消す）
    const stored = await RedisService.get(miAuthStateKey(sessionId));
    if (!stored) return fail("expired");
    await RedisService.delete(miAuthStateKey(sessionId));
    const { host, instanceType }: { host: string; instanceType: string } = JSON.parse(stored);

    // SECURITY: SSRF 対策。開始時にも検証しているが、名前解決の結果は変わりうるので送る直前にもう一度
    const hostValidation = await validateExternalHost(host, { skipDNSCheck: false });
    if (!hostValidation.valid) {
      logger.warn("SSRF attempt detected", { host, error: hostValidation.error });
      return fail("failed");
    }

    // Misskey はトークンを一度しか返さないので、必ずこちらのサーバーから確かめる
    const checkRes = await fetch(`https://${host}/api/miauth/${sessionId}/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "Yamix (MiAuth)" },
      body: "{}",
      // SECURITY: タイムアウトとリダイレクト禁止（SSRF 拡大とリソース占有を防ぐ）
      signal: AbortSignal.timeout(5000),
      redirect: "error",
    });
    if (!checkRes.ok) {
      logger.error("MiAuth check failed", { host, status: checkRes.status });
      return fail("failed");
    }
    // 受け取ったアクセストークンは使わないので、保存しない
    const check: MiAuthCheck = await checkRes.json();
    if (!check.ok || !check.user) return fail("denied");

    const username = check.user.username;
    if (typeof username !== "string" || !/^\w{1,64}$/.test(username)) return fail("user");
    const misskeyUser: MisskeyUser = {
      username,
      name: typeof check.user.name === "string" ? check.user.name : undefined,
      avatarUrl: typeof check.user.avatarUrl === "string" ? check.user.avatarUrl : undefined,
    };

    // Create user handle
    const handle = `@${misskeyUser.username}@${host}`;
    const now = new Date();
    const { initialBalance } = await getEconomyConfig();

    const result = await prisma.$transaction(async (tx) => {
      const server = await tx.server.upsert({
        where: { instances: host },
        update: { instanceType },
        create: { instances: host, instanceType },
        select: { id: true },
      });

      const user = await tx.user.upsert({
        where: { handle },
        update: { updatedAt: now },
        create: {
          handle,
          account: misskeyUser.username,
          hostName: host,
          serverId: server.id,
        },
        include: { wallet: true },
      });

      await tx.profile.upsert({
        where: { userId: user.id },
        update: {
          displayName: misskeyUser.name || misskeyUser.username,
          avatarUrl: misskeyUser.avatarUrl,
          updatedAt: now,
        },
        create: {
          userId: user.id,
          displayName: misskeyUser.name || misskeyUser.username,
          avatarUrl: misskeyUser.avatarUrl,
        },
      });

      let wallet = user.wallet;
      if (!wallet) {
        wallet = await tx.wallet.create({
          data: {
            address: generateAddress(),
            balance: initialBalance,
            walletType: "HUMAN",
            userId: user.id,
          },
        });
      }

      return { user, wallet };
    });
    void countEvent("login");

    const userId = result.user.id;
    const walletId = result.wallet.id;

    // Create JWT with walletId included
    const jwt = await createJWT({
      sub: handle,
      userId,
      walletId,
      hostName: host,
    });

    const response = NextResponse.redirect(`${WEB_URL}/main`, 303);
    response.headers.append("Set-Cookie", createTokenCookie(jwt));
    response.headers.append("Set-Cookie", clearMiAuthCookie());
    return response;
  } catch (error) {
    logger.error("Callback error:", {}, error);
    return fail("failed");
  }
}
