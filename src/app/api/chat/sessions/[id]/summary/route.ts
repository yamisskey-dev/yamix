import { NextRequest, NextResponse } from "next/server";
import { countEvent } from "@/lib/metrics";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { authenticateRequest, ErrorResponses } from "@/lib/api-helpers";
import { yamiiClient } from "@/lib/yamii-client";
import { encryptMessage, safeDecryptMessage } from "@/lib/encryption";
import { startOfEconomyDay } from "@/lib/economy";
import { isLlmAvailable, LLM_UNAVAILABLE_BODY } from "@/lib/llm-budget";
import { getListener } from "@/lib/listeners";
import { isCrisisFlagActive } from "@/lib/crisis-flag";
import { DAILY_SUMMARY_LIMIT, findOwnAiSession } from "@/lib/room";
import { sanitizeAssistantText } from "@/lib/output-filter";
import type { ConversationMessage } from "@/types";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// POST /api/chat/sessions/[id]/summary - 今日のまとめ（自由に話した内容をプロンプトが整える）
// YAMI は引かない。代わりに 1 日の回数に上限を置く。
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

    const today = startOfEconomyDay();
    const usedToday = await prisma.chatMessage.count({
      where: { sessionId: id, kind: "SUMMARY", createdAt: { gte: today } },
    });
    if (usedToday >= DAILY_SUMMARY_LIMIT) {
      return NextResponse.json(
        { error: "今日のまとめは、もうできあがっています。また明日。" },
        { status: 429 }
      );
    }

    // 危機と判定された発話、まとめ・区切りは入力から外す
    const messages = await prisma.chatMessage.findMany({
      where: { sessionId: id, kind: { in: ["NORMAL", "EXEMPT"] }, isCrisis: false, createdAt: { gte: today } },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { role: true, content: true },
    });
    if (!messages.some((m) => m.role === "USER")) {
      return NextResponse.json({ error: "今日はまだ、まとめるほど話していないみたい。" }, { status: 400 });
    }

    if (!(await isLlmAvailable())) {
      return NextResponse.json(LLM_UNAVAILABLE_BODY, { status: 503 });
    }

    // 危機フラグ中はプロンプトの口調を載せない
    const crisisFlag = await isCrisisFlagActive(payload.userId);
    const profile = await prisma.profile.findUnique({ where: { userId: payload.userId }, select: { listenerId: true } });
    const persona = crisisFlag ? undefined : getListener(room.listenerId ?? profile?.listenerId)?.persona;

    let summary: string;
    try {
      summary = await yamiiClient.summarizeDay(
        messages.reverse().map((m) => ({
          role: m.role === "USER" ? "user" : "assistant",
          content: safeDecryptMessage(m.content, payload.userId),
        })) as ConversationMessage[],
        persona
      );
    } catch (error) {
      logger.error("Summarize day error", { sessionId: id }, error);
      return NextResponse.json(
        { error: "いまはまとめられませんでした。少ししてからもう一度どうぞ。" },
        { status: 503 }
      );
    }

    const content = sanitizeAssistantText(summary).text;
    const message = await prisma.chatMessage.create({
      data: {
        sessionId: id,
        role: "ASSISTANT",
        kind: "SUMMARY",
        content: encryptMessage(content, payload.userId),
      },
    });

    void countEvent("summary");
    return NextResponse.json({ message: { ...message, content } });
  } catch (error) {
    logger.error("Summary error", { sessionId: id }, error);
    return ErrorResponses.internalError();
  }
}
