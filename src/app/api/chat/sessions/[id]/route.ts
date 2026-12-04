import { NextRequest, NextResponse } from "next/server";
import { HUMAN_CONSULT_ENABLED } from "@/lib/features";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { safeDecryptMessage } from "@/lib/encryption";
import { authenticateRequest, parseJsonBody, ErrorResponses } from "@/lib/api-helpers";
import { QUERY_LIMITS } from "@/lib/constants";
import { validateBody, updateChatSessionSchema } from "@/lib/validation";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// GET /api/chat/sessions/[id] - Get session with messages
export async function GET(req: NextRequest, { params }: RouteParams) {
  const authResult = await authenticateRequest(req);
  if ("error" in authResult) return authResult.error;
  const { payload } = authResult;

  const { id } = await params;

  // 最新から MAX_MESSAGES_PER_SESSION 件を返す。?before=<messageId> でそれより古い分を読む
  const before = req.nextUrl.searchParams.get("before");
  const pageSize = QUERY_LIMITS.MAX_MESSAGES_PER_SESSION;

  try {
    const session = await prisma.chatSession.findUnique({
      where: { id },
      include: {
        user: {
          include: {
            profile: true,
          },
        },
        messages: {
          orderBy: { createdAt: "desc" },
          // 1 件多く取り、さらに古い分があるかを見る
          take: pageSize + 1,
          ...(before ? { cursor: { id: before }, skip: 1 } : {}),
          include: {
            responder: {
              include: {
                profile: true,
              },
            },
          },
        },
        targets: {
          include: {
            user: {
              include: {
                profile: true,
              },
            },
          },
        },
      },
    });

    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    // Check authorization: owner, PUBLIC viewers, or DIRECTED targets
    const isOwner = session.userId === payload.userId;
    const isPublic = session.consultType === "PUBLIC";

    // 人間相談を隠している間、公開・指名の相談は持ち主だけが読める
    if (!isOwner && !HUMAN_CONSULT_ENABLED) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    if (!isOwner && !isPublic) {
      // DIRECTED: allow target users
      if (session.consultType === "DIRECTED") {
        const isTarget = await prisma.chatSessionTarget.findUnique({
          where: {
            sessionId_userId: {
              sessionId: id,
              userId: payload.userId,
            },
          },
        });
        if (!isTarget) {
          return NextResponse.json({ error: "Not authorized" }, { status: 403 });
        }
      } else {
        return NextResponse.json({ error: "Not authorized" }, { status: 403 });
      }
    }

    const hasMoreMessages = session.messages.length > pageSize;
    const pageMessages = session.messages.slice(0, pageSize).reverse();

    // Format response with user info (decrypt messages for client)
    return NextResponse.json({
      ...session,
      hasMoreMessages,
      user: {
        id: session.user.id,
        handle: session.user.handle,
        displayName: session.user.profile?.displayName || null,
        avatarUrl: session.user.profile?.avatarUrl || null,
      },
      messages: pageMessages
        .filter((m) => isOwner || !m.isHidden) // Hide moderated messages from non-owners
        .map((m) => ({
          ...m,
          content: safeDecryptMessage(m.content, session.userId),
          responder: m.responder ? {
            id: m.responder.id,
            handle: m.responder.handle,
            displayName: m.responder.profile?.displayName || null,
            avatarUrl: m.responder.profile?.avatarUrl || null,
          } : null,
        })),
      targets: session.consultType === "DIRECTED" ? session.targets.map((t) => ({
        userId: t.userId,
        handle: t.user.handle,
        displayName: t.user.profile?.displayName || null,
      })) : undefined,
    });
  } catch (error) {
    logger.error("Get chat session error", { sessionId: id }, error);
    return ErrorResponses.internalError();
  }
}

// PATCH /api/chat/sessions/[id] - Update session
// title と consultType が更新可能（isAnonymousは作成時のみ設定可能）
export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const authResult = await authenticateRequest(req);
  if ("error" in authResult) return authResult.error;
  const { payload } = authResult;

  const { id } = await params;

  const bodyResult = await parseJsonBody<unknown>(req);
  if ("error" in bodyResult) return bodyResult.error;

  const validation = validateBody(updateChatSessionSchema, bodyResult.data);
  if (!validation.success) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const body = validation.data;

  // タイトルまたはconsultTypeが指定されているか確認
  if (body.title === undefined && body.consultType === undefined) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  try {
    const session = await prisma.chatSession.findUnique({
      where: { id },
    });

    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    if (session.userId !== payload.userId) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 });
    }

    // 聞き手の部屋は PRIVATE 固定で、タイトル（聞き手の名前）も変えない
    if (session.listenerId) {
      return NextResponse.json({ error: "聞き手の部屋は変更できません" }, { status: 403 });
    }

    const updateData: { title?: string; consultType?: "PRIVATE" | "PUBLIC"; updatedAt: Date } = {
      updatedAt: new Date(),
    };

    if (body.title !== undefined) {
      updateData.title = body.title;
    }

    if (body.consultType !== undefined && body.consultType !== "PRIVATE" && !HUMAN_CONSULT_ENABLED) {
      return NextResponse.json({ error: "この機能はいま止めています" }, { status: 403 });
    }

    if (body.consultType !== undefined) {
      // crisis非公開化されたセッションは再公開禁止
      if (body.consultType !== "PRIVATE") {
        const hasCrisis = await prisma.chatMessage.findFirst({
          where: { sessionId: id, isCrisis: true },
          select: { id: true },
        });
        if (hasCrisis) {
          return NextResponse.json(
            { error: "安全上の理由により、この相談は非公開から変更できません" },
            { status: 403 }
          );
        }
      }
      updateData.consultType = body.consultType;
    }

    const updated = await prisma.chatSession.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json(updated);
  } catch (error) {
    logger.error("Update chat session error", { sessionId: id }, error);
    return ErrorResponses.internalError();
  }
}

// DELETE /api/chat/sessions/[id] - Delete session
export async function DELETE(req: NextRequest, { params }: RouteParams) {
  const authResult = await authenticateRequest(req);
  if ("error" in authResult) return authResult.error;
  const { payload } = authResult;

  const { id } = await params;

  try {
    const session = await prisma.chatSession.findUnique({
      where: { id },
    });

    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    if (session.userId !== payload.userId) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 });
    }

    await prisma.chatSession.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Delete chat session error", { sessionId: id }, error);
    return ErrorResponses.internalError();
  }
}
