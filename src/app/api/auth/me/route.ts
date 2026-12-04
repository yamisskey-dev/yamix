import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { authenticateRequest, parseJsonBody, ErrorResponses } from "@/lib/api-helpers";
import { yamiiClient } from "@/lib/yamii-client";
import { createLogoutCookie } from "@/lib/jwt";

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;

  try {
    let user: {
      id: string;
      handle: string;
      account: string;
      hostName: string;
      ethAddress: string | null;
    } | null = null;
    let profile: {
      displayName: string | null;
      avatarUrl: string | null;
    } | null = null;

    const dbUser = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: { profile: true },
    });

    if (dbUser) {
      user = dbUser;
      profile = dbUser.profile;
    }

    if (!user) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      id: user.id,
      handle: user.handle,
      account: user.account,
      hostName: user.hostName,
      displayName: profile?.displayName,
      avatarUrl: profile?.avatarUrl,
      ethAddress: user.ethAddress,
      allowDirectedConsult: (profile as { allowDirectedConsult?: boolean })?.allowDirectedConsult ?? false,
    });
  } catch (error) {
    logger.error("Get profile error:", {}, error);
    return ErrorResponses.internalError();
  }
}

// DELETE /api/auth/me - アカウントと本人のデータをすべて削除する
export async function DELETE(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;

  try {
    // yamii 側のデータ（カスタムプロンプト）を先に消す。
    // 失敗したら Yamix 側も消さず、やり直せるようにする（片方だけ残さない）
    try {
      await yamiiClient.deleteUserData(payload.userId);
    } catch (error) {
      const notFound = error instanceof Error && error.message.includes("Yamii API Error: 404");
      if (!notFound) {
        logger.error("Delete account: yamii deletion failed", {}, error);
        return NextResponse.json(
          { error: "削除できませんでした。時間をおいてもう一度お試しください。" },
          { status: 502 }
        );
      }
    }

    await prisma.$transaction([
      // 他人の相談への回答は、responderId が外れると AI の応答に見えてしまうので消す
      prisma.chatMessage.deleteMany({ where: { responderId: payload.userId } }),
      // 相談・ウォレット・通知・ブックマーク・ブロックは User への Cascade で消える
      prisma.user.delete({ where: { id: payload.userId } }),
    ]);

    const response = NextResponse.json({ success: true });
    response.headers.set("Set-Cookie", createLogoutCookie());
    return response;
  } catch (error) {
    logger.error("Delete account error:", {}, error);
    return ErrorResponses.internalError();
  }
}

// PATCH /api/auth/me - Update profile settings
export async function PATCH(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;

  const bodyResult = await parseJsonBody<{ allowDirectedConsult?: boolean }>(req);
  if ("error" in bodyResult) return bodyResult.error;
  const body = bodyResult.data;

  try {
    await prisma.profile.update({
      where: { userId: payload.userId },
      data: {
        ...(body.allowDirectedConsult !== undefined && { allowDirectedConsult: body.allowDirectedConsult }),
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Update profile error", {}, error);
    return ErrorResponses.internalError();
  }
}
