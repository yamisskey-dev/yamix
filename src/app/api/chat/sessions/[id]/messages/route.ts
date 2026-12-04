import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { parseSSEJsonStream } from "@/lib/sse-parser";
import { yamiiClient } from "@/lib/yamii-client";
import type { ConversationMessage } from "@/types";
import { checkRateLimit, RateLimits } from "@/lib/rate-limit";
import { sendMessageSchema, validateBody } from "@/lib/validation";
import { encryptMessage, safeDecryptMessage } from "@/lib/encryption";
import { notifyDirectedRequest } from "@/lib/notifications";
import { checkCrisisKeywords } from "@/lib/crisis";
import type { JWTPayload } from "@/lib/jwt";
import { authenticateRequest, parseJsonBody, ErrorResponses } from "@/lib/api-helpers";
import { updateSessionSummaryIfNeeded } from "@/lib/conversation-memory";
import { QUERY_LIMITS, PrismaMessage, hasMentionYamii, removeMentionYamii } from "@/lib/constants";
import { getEconomyConfig, processDailyEconomy, spendYami, InsufficientYamiError } from "@/lib/economy";
import { isCrisisFlagActive } from "@/lib/crisis-flag";
import { resolveListenerContext } from "@/lib/listeners";
import { isLlmAvailable, LLM_UNAVAILABLE_BODY } from "@/lib/llm-budget";

const INSUFFICIENT_YAMI_BODY = { error: "YAMIが足りません。明日のBI付与をお待ちください。" };

interface RouteParams {
  params: Promise<{ id: string }>;
}

interface SessionData {
  id: string;
  userId: string;
  consultType: string;
  isAnonymous: boolean;
  contextSummary: string | null;
  listenerId: string | null;
  messages: PrismaMessage[];
  _count: { targets: number; messages: number };
}

// ============================================
// Shared: Save user message + deduct wallet
// ============================================
async function saveUserMessageAndDeduct(opts: {
  sessionId: string;
  userId: string;
  userMessage: string;
  consultCost: number;
  txType: "CONSULT_AI" | "CONSULT_HUMAN";
  isFirstMessage: boolean;
  generatedTitle: string | null;
  isCrisis: boolean;
  shouldHide: boolean;
}) {
  const { sessionId, userId, userMessage, consultCost, txType, isFirstMessage, generatedTitle, isCrisis, shouldHide } = opts;
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const wallet = await tx.wallet.findUnique({ where: { userId } });
    if (!wallet) throw new Error("Wallet not found");

    // YAMI消費は環境を問わず必ず行う（NODE_ENV の立て忘れで経済が無効化されるのを防ぐ）
    await spendYami(tx, wallet.id, consultCost, txType);

    // サーバーサイド暗号化を適用
    const content = encryptMessage(userMessage, userId);

    const userMsg = await tx.chatMessage.create({
      data: {
        sessionId,
        role: "USER",
        content,
        isCrisis,
        isHidden: shouldHide,
      },
    });

    const sessionUpdate: Record<string, unknown> = { updatedAt: now };
    if (isFirstMessage && generatedTitle) sessionUpdate.title = generatedTitle;
    if (shouldHide) { sessionUpdate.consultType = "PRIVATE"; }
    await tx.chatSession.update({ where: { id: sessionId }, data: sessionUpdate });

    return { userMsgId: userMsg.id, userMsg };
  });
}

// ============================================
// Shared: Notify directed targets on first message
// ============================================
async function notifyTargetsIfNeeded(
  session: SessionData,
  sessionId: string,
  isFirstMessage: boolean,
  userHandle: string,
  shouldHide: boolean
) {
  if (!isFirstMessage || session.consultType !== "DIRECTED" || shouldHide) return;

  const targets = await prisma.chatSessionTarget.findMany({
    where: { sessionId },
    select: { userId: true },
  });
  if (targets.length > 0) {
    await notifyDirectedRequest(targets.map((t) => t.userId), userHandle, sessionId, session.isAnonymous);
  }
}

// ============================================
// Shared: Delete notifications on crisis privatization
// ============================================
async function deleteNotificationsOnPrivatize(sessionId: string, ownerId: string) {
  await prisma.notification.deleteMany({
    where: { linkUrl: { contains: `/main/chat/${sessionId}` }, userId: { not: ownerId } },
  });
}

// ============================================
// Streaming path: AI response via SSE
// ============================================
async function handleStreamingResponse(opts: {
  sessionId: string;
  userMessage: string;
  payload: JWTPayload;
  session: SessionData;
  existingMessages: ConversationMessage[];
  consultCost: number;
  isFirstMessage: boolean;
  generatedTitle: string | null;
  useCustomPrompt: boolean;
  persona: string | undefined;
}): Promise<Response> {
  const { sessionId, userMessage, payload, session, existingMessages, consultCost, isFirstMessage, generatedTitle, useCustomPrompt, persona } = opts;

  const messageForYamii = hasMentionYamii(userMessage)
    ? removeMentionYamii(userMessage)
    : userMessage;

  // 会話メモリ: 履歴ウィンドウから溢れた過去分の要約（あれば復号して渡す）
  const contextSummary = session.contextSummary
    ? safeDecryptMessage(session.contextSummary, payload.userId)
    : undefined;

  // Connect to Yamii SSE stream first (接続に失敗した場合は保存も課金もしない)
  let yamiiStreamResponse: Response;
  try {
    yamiiStreamResponse = await yamiiClient.sendCounselingMessageStream(
      messageForYamii,
      payload.userId,
      { sessionId, conversationHistory: existingMessages, contextSummary, useCustomPrompt, persona }
    );
  } catch (error) {
    logger.error("Yamii API stream error", { sessionId }, error);
    return NextResponse.json(
      { error: "AIサーバーに接続できません。しばらくしてからもう一度お試しください。" },
      { status: 503 }
    );
  }

  const yamiiBody = yamiiStreamResponse.body;
  if (!yamiiBody) {
    return NextResponse.json({ error: "No stream body from Yamii" }, { status: 503 });
  }

  // Save user message and deduct cost
  let userMsgId: string;
  try {
    ({ userMsgId } = await saveUserMessageAndDeduct({
      sessionId,
      userId: payload.userId,
      userMessage,
      consultCost,
      txType: "CONSULT_AI",
      isFirstMessage,
      generatedTitle,
      isCrisis: false,
      shouldHide: false,
    }));
  } catch (error) {
    // 接続済みの yamii ストリームは読まずに閉じる（応答を生成させない）
    await yamiiBody.cancel();
    if (error instanceof InsufficientYamiError) {
      return NextResponse.json(INSUFFICIENT_YAMI_BODY, { status: 400 });
    }
    throw error;
  }

  await notifyTargetsIfNeeded(session, sessionId, isFirstMessage, payload.sub, false);

  // Proxy SSE stream with post-stream DB saves
  const encoder = new TextEncoder();
  let fullResponse = "";
  let assistantSaved = false;
  // クライアント切断後も Yamii の応答は読み切って DB に保存する（課金済みのため）
  let clientGone = false;

  const persistAssistantMessage = async (isCrisis: boolean) => {
    // DIRECTED with no targets = self-only post (skip crisis detection like PRIVATE)
    const isPublicType = session.consultType === "PUBLIC" || (session.consultType === "DIRECTED" && session._count.targets > 0);

    // 5-flag system: increment crisisCount, only privatize on 5th detection
    let shouldHide = false;
    if (isCrisis && isPublicType) {
      const updatedSession = await prisma.chatSession.update({
        where: { id: sessionId },
        data: { crisisCount: { increment: 1 } },
      });
      shouldHide = updatedSession.crisisCount >= 5;
    }

    const encryptedContent = encryptMessage(fullResponse, payload.userId);
    const assistantMsg = await prisma.chatMessage.create({
      data: { sessionId, role: "ASSISTANT", content: encryptedContent, isCrisis, isHidden: shouldHide },
    });

    if (isCrisis) {
      await prisma.chatMessage.update({ where: { id: userMsgId }, data: { isCrisis: true, isHidden: shouldHide } });

      // 判定は直近の本人の発話を合わせて行っているので、窓に入った発話にも印を付ける
      // （後で要約や記憶の入力から外すため）
      const windowMessages = await prisma.chatMessage.findMany({
        where: { sessionId, role: "USER", responderId: null, id: { not: userMsgId } },
        orderBy: { createdAt: "desc" },
        take: QUERY_LIMITS.CRISIS_WINDOW_USER_MESSAGES,
        select: { id: true },
      });
      await prisma.chatMessage.updateMany({
        where: { id: { in: windowMessages.map((m) => m.id) } },
        data: { isCrisis: true },
      });
    }

    if (shouldHide) {
      await prisma.chatSession.update({ where: { id: sessionId }, data: { consultType: "PRIVATE" } });
      await deleteNotificationsOnPrivatize(sessionId, payload.userId);
    }

    assistantSaved = true;

    // 会話メモリ: 必要なら古いメッセージの要約を更新（応答をブロックしない）
    void updateSessionSummaryIfNeeded(sessionId, payload.userId);

    return { assistantMsg, shouldHide };
  };

  const stream = new ReadableStream({
    async start(controller) {
      const safeEnqueue = (event: Record<string, unknown>) => {
        if (clientGone) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          clientGone = true;
        }
      };

      safeEnqueue({ type: "init", userMessageId: userMsgId, sessionTitle: generatedTitle });

      try {
        for await (const data of parseSSEJsonStream<{
          chunk?: string;
          done?: boolean;
          is_crisis?: boolean;
          error?: string;
        }>(yamiiBody)) {
          if (data.chunk) {
            fullResponse += data.chunk;
            safeEnqueue({ type: "chunk", chunk: data.chunk });
          } else if (data.done) {
            const isCrisis = data.is_crisis || false;
            const { assistantMsg, shouldHide } = await persistAssistantMessage(isCrisis);
            safeEnqueue({
              type: "done",
              assistantMessageId: assistantMsg.id,
              isCrisis,
              sessionPrivatized: shouldHide,
            });
          } else if (data.error) {
            safeEnqueue({ type: "error", error: data.error });
          }
        }
      } catch (error) {
        logger.error("Stream processing error", { sessionId }, error);
        safeEnqueue({ type: "error", error: "ストリーム処理中にエラーが発生しました" });
      } finally {
        // done イベントを受け取れずに終了した場合も、受信済みの部分応答を保存する
        if (!assistantSaved && fullResponse) {
          try {
            await persistAssistantMessage(false);
            logger.warn("Stream ended without done event; saved partial response", { sessionId });
          } catch (error) {
            logger.error("Failed to persist partial assistant response", { sessionId }, error);
          }
        }
        try {
          controller.close();
        } catch {
          // クライアント切断済みの場合は close できないが問題ない
        }
      }
    },
    cancel() {
      // クライアント切断。start 側のループは継続し、Yamii の応答を保存し切る
      clientGone = true;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

// ============================================
// Non-streaming path: moderation + JSON response
// ============================================
async function handleNonStreamingResponse(opts: {
  sessionId: string;
  userMessage: string;
  payload: JWTPayload;
  session: SessionData;
  consultCost: number;
  isFirstMessage: boolean;
  generatedTitle: string | null;
}): Promise<NextResponse> {
  const { sessionId, userMessage, payload, session, consultCost, isFirstMessage, generatedTitle } = opts;

  // Moderation check (skip for DIRECTED with no targets = self-only post)
  const isPublicType = session.consultType === "PUBLIC" || (session.consultType === "DIRECTED" && session._count.targets > 0);
  let moderationCrisis = false;
  if (isPublicType) {
    try {
      // 検出専用の口を使う（応答を生成しない。本人の設定も載らない）
      moderationCrisis = await yamiiClient.detectCrisis(userMessage);
    } catch {
      moderationCrisis = checkCrisisKeywords(userMessage);
    }
  }

  // 5-flag system: increment crisisCount, only privatize on 5th detection
  let shouldHide = false;
  if (moderationCrisis && isPublicType) {
    const updatedSession = await prisma.chatSession.update({
      where: { id: sessionId },
      data: { crisisCount: { increment: 1 } },
    });
    shouldHide = updatedSession.crisisCount >= 5;
  }

  let userMsg;
  try {
    ({ userMsg } = await saveUserMessageAndDeduct({
      sessionId,
      userId: payload.userId,
      userMessage,
      consultCost,
      txType: "CONSULT_HUMAN",
      isFirstMessage,
      generatedTitle,
      isCrisis: moderationCrisis,
      shouldHide,
    }));
  } catch (error) {
    if (error instanceof InsufficientYamiError) {
      return NextResponse.json(INSUFFICIENT_YAMI_BODY, { status: 400 });
    }
    throw error;
  }

  await notifyTargetsIfNeeded(session, sessionId, isFirstMessage, payload.sub, shouldHide);

  if (shouldHide) {
    await deleteNotificationsOnPrivatize(sessionId, payload.userId);
  }

  return NextResponse.json({
    userMessage: { ...userMsg, content: userMessage },
    assistantMessage: null,
    response: null,
    isCrisis: moderationCrisis,
    sessionTitle: generatedTitle,
    sessionPrivatized: shouldHide,
  });
}

// ============================================
// POST /api/chat/sessions/[id]/messages
// ============================================
export async function POST(req: NextRequest, { params }: RouteParams) {
  const authResult = await authenticateRequest(req);
  if ("error" in authResult) return authResult.error;
  const { payload } = authResult;

  const rateLimitKey = `message:${payload.userId}`;
  if (checkRateLimit(rateLimitKey, RateLimits.MESSAGE_SEND)) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please slow down." },
      { status: 429 }
    );
  }

  const { id: sessionId } = await params;

  const bodyResult = await parseJsonBody(req);
  if ("error" in bodyResult) return bodyResult.error;
  const body = bodyResult.data;

  const validation = validateBody(sendMessageSchema, body);
  if (!validation.success) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const userMessage = validation.data.message.trim();

  try {
    // Load session with recent messages and target count
    const session = await prisma.chatSession.findUnique({
      where: { id: sessionId },
      include: {
        // 直近の N 件を取る（古い順に並べ直して使う）
        messages: { orderBy: { createdAt: "desc" }, take: QUERY_LIMITS.RECENT_MESSAGES },
        _count: { select: { targets: true, messages: true } },
      },
    });

    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }
    if (session.userId !== payload.userId) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 });
    }

    // これまでの相談（聞き手の部屋になる前の PRIVATE セッション）は読み取り専用
    if (session.consultType === "PRIVATE" && !session.listenerId) {
      return NextResponse.json(
        { error: "これまでの相談は読み取り専用です。聞き手の部屋で続きを話せます。" },
        { status: 403 }
      );
    }

    const isFirstMessage = session._count.messages === 0;
    const existingMessages = session.messages.reverse().map((m: PrismaMessage) => ({
      role: m.role === "USER" ? "user" : "assistant",
      content: safeDecryptMessage(m.content, payload.userId),
    })) as ConversationMessage[];

    // Wallet balance check
    const economyConfig = await getEconomyConfig();
    const consultCost = session.consultType === "PUBLIC"
      ? economyConfig.publicConsultCost
      : session.consultType === "DIRECTED"
        ? economyConfig.directedConsultCost
        : economyConfig.privateConsultCost;

    // 残高チェックは環境を問わず必ず行う
    const wallet = await prisma.wallet.findUnique({ where: { userId: payload.userId } });
    if (!wallet) {
      return NextResponse.json({ error: "ウォレットが見つかりません" }, { status: 400 });
    }
    // 付与と減衰は残高画面を開かなくても、送信のたびに日付を見て実行する
    const { finalBalance } = await processDailyEconomy(wallet.id);
    if (finalBalance < consultCost) {
      return NextResponse.json(INSUFFICIENT_YAMI_BODY, { status: 400 });
    }

    // Route to streaming or non-streaming handler
    const shouldCallYamii =
      session.consultType === "PRIVATE" ||
      ((session.consultType === "PUBLIC" || session.consultType === "DIRECTED") && hasMentionYamii(userMessage));

    if (shouldCallYamii && !(await isLlmAvailable())) {
      return NextResponse.json(LLM_UNAVAILABLE_BODY, { status: 503 });
    }

    // Generate title for first message（部屋は聞き手の名前がタイトルなので作らない）
    const generatedTitle = isFirstMessage && !session.listenerId
      ? await yamiiClient.generateTitle(userMessage)
      : null;

    if (shouldCallYamii) {
      // 聞き手の設定文と本人のカスタムプロンプトを載せるのは、聞き手の部屋
      // （PRIVATE の本人セッション）で、危機フラグが立っていないときだけ
      const { persona, useCustomPrompt } = resolveListenerContext(
        session.consultType === "PRIVATE" ? session.listenerId : null,
        await isCrisisFlagActive(payload.userId)
      );

      return handleStreamingResponse({
        sessionId, userMessage, payload, session, existingMessages,
        consultCost, isFirstMessage, generatedTitle, useCustomPrompt, persona,
      });
    }

    return handleNonStreamingResponse({
      sessionId, userMessage, payload, session,
      consultCost, isFirstMessage, generatedTitle,
    });
  } catch (error) {
    logger.error("Send message error", { sessionId }, error);
    return ErrorResponses.internalError();
  }
}
