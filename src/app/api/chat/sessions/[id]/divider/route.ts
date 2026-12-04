import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { authenticateRequest, ErrorResponses } from "@/lib/api-helpers";
import { encryptMessage } from "@/lib/encryption";
import { findOwnAiSession } from "@/lib/room";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// POST /api/chat/sessions/[id]/divider - 部屋の中に話題の区切りを入れる
// （話題ごとに新しい部屋を作らせないための操作。AI は呼ばない）
export async function POST(req: NextRequest, { params }: RouteParams) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;
  const { id } = await params;

  try {
    const room = await findOwnAiSession(id, payload.userId);
    if (!room) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    // 区切りが連続しないようにする
    const last = await prisma.chatMessage.findFirst({
      where: { sessionId: id },
      orderBy: { createdAt: "desc" },
      select: { kind: true },
    });
    if (!last || last.kind === "DIVIDER") {
      return NextResponse.json({ error: "ここにはもう区切りがあります" }, { status: 400 });
    }

    const message = await prisma.chatMessage.create({
      data: {
        sessionId: id,
        role: "ASSISTANT",
        kind: "DIVIDER",
        content: encryptMessage("", payload.userId),
      },
    });

    return NextResponse.json({ message: { ...message, content: "" } });
  } catch (error) {
    logger.error("Divider error", { sessionId: id }, error);
    return ErrorResponses.internalError();
  }
}
