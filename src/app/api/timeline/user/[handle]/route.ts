import { NextRequest, NextResponse } from "next/server";
import { HUMAN_CONSULT_ENABLED } from "@/lib/features";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { optionalAuth, ErrorResponses } from "@/lib/api-helpers";
import type { TimelineConsultation, TimelineResponse } from "@/types";
import { safeDecryptMessage } from "@/lib/encryption";
import { parseLimit } from "@/lib/validation";
import { toPublicUserRef, paginate } from "@/lib/api-format";

// Prisma結果の型
interface PrismaUser {
  id: string;
  handle: string;
  profile: { displayName: string | null; avatarUrl: string | null } | null;
}

interface PrismaSessionWithMessages {
  id: string;
  title: string | null;
  consultType: "PRIVATE" | "PUBLIC";
  isAnonymous: boolean;
  createdAt: Date;
  messages: Array<{
    role: string;
    content: string;
  }>;
}

interface RouteParams {
  params: Promise<{ handle: string }>;
}

// GET /api/timeline/user/[handle] - Get user's consultations (public only, or all if viewing own profile)
export async function GET(req: NextRequest, { params }: RouteParams) {
  // 人間相談を隠している間は止める（データは消さない）
  if (!HUMAN_CONSULT_ENABLED) {
    return NextResponse.json({ error: "この機能はいま止めています" }, { status: 403 });
  }
  const { handle } = await params;
  const decodedHandle = decodeURIComponent(handle);

  const { searchParams } = new URL(req.url);
  const limit = parseLimit(searchParams.get("limit"));
  const cursor = searchParams.get("cursor");

  try {
    // Check if the viewer is authenticated and viewing their own profile
    const payload = await optionalAuth(req);
    const currentUserId = payload?.userId ?? null;

    // Find user by handle
    const user = await prisma.user.findUnique({
      where: { handle: decodedHandle },
      include: { profile: true },
    }) as PrismaUser | null;

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Check if viewing own profile
    const isOwnProfile = currentUserId === user.id;

    // Get user's sessions (public only, or all if own profile)
    const sessions = await prisma.chatSession.findMany({
      where: {
        userId: user.id,
        ...(isOwnProfile ? {} : { consultType: "PUBLIC", isAnonymous: false }), // 公開相談のみ、かつ匿名でない（自分のプロフィールでは全て表示）
      },
      orderBy: { createdAt: "desc" },
      take: limit + 1,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
      select: {
        id: true,
        consultType: true,
        isAnonymous: true,
        createdAt: true,
        messages: {
          orderBy: { createdAt: "asc" },
          take: 2,
          select: {
            role: true,
            content: true,
          },
        },
      },
    }) as PrismaSessionWithMessages[];

    const { items, hasMore, nextCursor } = paginate(sessions, limit);

    const consultations: TimelineConsultation[] = items
      .filter((s) => s.messages.length >= 1) // PUBLIC相談は質問のみでもOK
      .map((s) => {
        const userMsg = s.messages.find((m) => m.role === "USER");
        const assistantMsg = s.messages.find((m) => m.role === "ASSISTANT");

        // Decrypt message content (backwards compatible)
        const question = userMsg?.content
          ? safeDecryptMessage(userMsg.content, user.id)
          : "";
        const answer = assistantMsg?.content
          ? safeDecryptMessage(assistantMsg.content, user.id)
          : null;

        return {
          id: s.id,
          sessionId: s.id,
          title: s.title || null,
          question,
          answer, // PUBLIC相談ではnullの場合あり
          consultType: s.consultType,
          isAnonymous: s.isAnonymous,
          user: s.isAnonymous ? null : toPublicUserRef(user), // 匿名の場合はnull
          replyCount: 0,
          replies: [],
          createdAt: s.createdAt,
        };
      });

    const response: TimelineResponse = {
      consultations,
      hasMore,
      nextCursor,
    };

    return NextResponse.json({
      ...response,
      user: { id: user.id, ...toPublicUserRef(user) },
    });
  } catch (error) {
    logger.error("Get user timeline error", { handle: decodedHandle }, error);
    return ErrorResponses.internalError();
  }
}
