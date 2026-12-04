import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { authenticateRequest, ErrorResponses } from "@/lib/api-helpers";
import { safeDecryptMessage } from "@/lib/encryption";
import { findOwnAiSession } from "@/lib/room";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// GET /api/chat/sessions/[id]/memory - プロンプトが覚えていること（会話の要約）を本人に見せる
export async function GET(req: NextRequest, { params }: RouteParams) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;
  const { id } = await params;

  try {
    const room = await findOwnAiSession(id, payload.userId);
    if (!room) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }
    return NextResponse.json({
      summary: room.contextSummary ? safeDecryptMessage(room.contextSummary, payload.userId) : null,
    });
  } catch (error) {
    logger.error("Get memory error", { sessionId: id }, error);
    return ErrorResponses.internalError();
  }
}

// DELETE /api/chat/sessions/[id]/memory - 覚えていることを消す
// 消した時点までの会話は、あとから覚え直さない（summarizedCount を現在の件数まで進める）
export async function DELETE(req: NextRequest, { params }: RouteParams) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;
  const { id } = await params;

  try {
    const room = await findOwnAiSession(id, payload.userId);
    if (!room) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    const messageCount = await prisma.chatMessage.count({ where: { sessionId: id } });
    await prisma.chatSession.update({
      where: { id },
      data: { contextSummary: null, summarizedCount: messageCount },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Delete memory error", { sessionId: id }, error);
    return ErrorResponses.internalError();
  }
}
