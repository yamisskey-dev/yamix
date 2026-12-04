import { NextRequest, NextResponse } from "next/server";
import { HUMAN_CONSULT_ENABLED } from "@/lib/features";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import type { TimelineConsultation, TimelineResponse, TimelineReply } from "@/types";
import { parseLimit } from "@/lib/validation";
import { safeDecryptMessage } from "@/lib/encryption";
import { toPublicUserRef, paginate } from "@/lib/api-format";

// Disable caching for this route
export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Prismaセッション結果の型
interface PrismaSessionWithMessages {
  id: string;
  title: string | null;
  consultType: "PRIVATE" | "PUBLIC";
  isAnonymous: boolean;
  createdAt: Date;
  user: {
    id: string;
    handle: string;
    profile: { displayName: string | null; avatarUrl: string | null } | null;
  };
  messages: Array<{
    id: string;
    role: string;
    content: string;
    createdAt: Date;
    responder: {
      id: string;
      handle: string;
      profile: { displayName: string | null; avatarUrl: string | null } | null;
    } | null;
  }>;
}

// GET /api/timeline - Get public consultations for timeline
export async function GET(req: NextRequest) {
  // 人間相談を隠している間は止める（データは消さない）
  if (!HUMAN_CONSULT_ENABLED) {
    return NextResponse.json({ error: "この機能はいま止めています" }, { status: 403 });
  }
  const { searchParams } = new URL(req.url);
  const limit = parseLimit(searchParams.get("limit"));
  const cursor = searchParams.get("cursor");

  try {
    // Get public sessions with all messages (for reply tree)
    const sessions = await prisma.chatSession.findMany({
      where: { consultType: "PUBLIC" }, // 公開相談のみ
      orderBy: { createdAt: "desc" },
      take: limit + 1,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
      select: {
        id: true,
        title: true,
        consultType: true,
        isAnonymous: true,
        createdAt: true,
        user: {
          include: {
            profile: true,
          },
        },
        messages: {
          orderBy: { createdAt: "asc" },
          take: 10,
          include: {
            responder: {
              include: {
                profile: true,
              },
            },
          },
        },
      },
    });

    const { items, hasMore, nextCursor } = paginate(
      sessions as PrismaSessionWithMessages[],
      limit
    );

    const consultations: TimelineConsultation[] = items
      .filter((s) => s.messages.length >= 1) // PUBLIC相談は質問のみでもOK
      .map((s) => {
        const ownerId = s.user.id;
        const userMsg = s.messages.find((m) => m.role === "USER");
        const firstAssistantMsg = s.messages.find((m) => m.role === "ASSISTANT");

        // All assistant messages as replies
        const allReplies: TimelineReply[] = s.messages
          .filter((m) => m.role === "ASSISTANT")
          .map((m) => ({
            id: m.id,
            content: safeDecryptMessage(m.content, ownerId),
            createdAt: m.createdAt,
            responder: m.responder
              ? { id: m.responder.id, ...toPublicUserRef(m.responder) }
              : null,
          }));

        return {
          id: s.id,
          sessionId: s.id,
          title: s.title || null,
          question: userMsg ? safeDecryptMessage(userMsg.content, ownerId) : "",
          answer: firstAssistantMsg ? safeDecryptMessage(firstAssistantMsg.content, ownerId) : null,
          consultType: s.consultType,
          isAnonymous: s.isAnonymous,
          user: s.isAnonymous ? null : toPublicUserRef(s.user), // 匿名の場合はnull
          replyCount: allReplies.length,
          replies: allReplies,
          createdAt: s.createdAt,
        };
      });

    const response: TimelineResponse = {
      consultations,
      hasMore,
      nextCursor,
    };

    return NextResponse.json(response);
  } catch (error) {
    logger.error("Get timeline error", {}, error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
