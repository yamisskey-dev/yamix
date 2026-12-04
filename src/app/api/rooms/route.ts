import { NextRequest, NextResponse } from "next/server";
import { countEvent } from "@/lib/metrics";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { authenticateRequest, parseJsonBody, ErrorResponses } from "@/lib/api-helpers";
import { getListener, isListenerId } from "@/lib/listeners";

// GET /api/rooms - いま選んでいる聞き手と、自分の部屋の一覧
export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;

  try {
    const [profile, rooms] = await Promise.all([
      prisma.profile.findUnique({
        where: { userId: payload.userId },
        select: { listenerId: true },
      }),
      prisma.chatSession.findMany({
        where: { userId: payload.userId, listenerId: { not: null } },
        select: { id: true, listenerId: true, updatedAt: true },
        orderBy: { updatedAt: "desc" },
      }),
    ]);

    return NextResponse.json({
      listenerId: isListenerId(profile?.listenerId) ? profile.listenerId : null,
      rooms: rooms.filter((r) => isListenerId(r.listenerId)),
    });
  } catch (error) {
    logger.error("Get rooms error:", {}, error);
    return ErrorResponses.internalError();
  }
}

// POST /api/rooms - 聞き手を選ぶ。その聞き手との部屋がなければ作る（聞き手ごとに 1 本）
export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;

  const bodyResult = await parseJsonBody<{ listenerId?: unknown }>(req);
  if ("error" in bodyResult) return bodyResult.error;
  const { listenerId } = bodyResult.data;

  if (!isListenerId(listenerId)) {
    return NextResponse.json({ error: "聞き手が見つかりません" }, { status: 400 });
  }

  try {
    const [room] = await prisma.$transaction([
      // 部屋は PRIVATE 固定。タイトルは聞き手の名前
      prisma.chatSession.upsert({
        where: { userId_listenerId: { userId: payload.userId, listenerId } },
        update: {},
        create: {
          userId: payload.userId,
          listenerId,
          consultType: "PRIVATE",
          title: getListener(listenerId)?.name,
        },
        select: { id: true, listenerId: true },
      }),
      prisma.profile.update({
        where: { userId: payload.userId },
        data: { listenerId },
      }),
    ]);

    void countEvent("listener_select");
    return NextResponse.json({ sessionId: room.id, listenerId: room.listenerId });
  } catch (error) {
    logger.error("Select listener error:", {}, error);
    return ErrorResponses.internalError();
  }
}
