import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { authenticateRequest, parseJsonBody, ErrorResponses } from "@/lib/api-helpers";
import { checkRateLimit, RateLimits } from "@/lib/rate-limit";
import { loadCustomListeners } from "@/lib/custom-listener-store";
import { checkShareable } from "@/lib/shared-listener";

const PAGE_SIZE = 50;

// GET /api/listeners/shared - みんなのプロンプト（取り込まれた数の多い順）
export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;

  try {
    const rows = await prisma.sharedListener.findMany({
      // 通報で外れたものは、作者本人にだけ見える
      where: { OR: [{ isHidden: false }, { authorId: payload.userId }] },
      orderBy: [{ importCount: "desc" }, { createdAt: "desc" }],
      take: PAGE_SIZE,
      select: {
        id: true, name: true, description: true, content: true, avatar: true, importCount: true,
        isHidden: true, authorId: true, createdAt: true,
        author: { select: { handle: true } },
      },
    });
    return NextResponse.json({
      listeners: rows.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        prompt: r.content,
        avatar: r.avatar,
        importCount: r.importCount,
        isHidden: r.isHidden,
        isMine: r.authorId === payload.userId,
        authorHandle: r.author.handle,
        createdAt: r.createdAt,
      })),
    });
  } catch (error) {
    logger.error("Get shared listeners error", { userId: payload.userId }, error);
    return ErrorResponses.internalError();
  }
}

// POST /api/listeners/shared - 自作のプロンプトを共有する（いまの内容の写しを公開する）
export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;

  if (checkRateLimit(`listener-share:${payload.userId}`, RateLimits.CHAT_CREATE)) {
    return NextResponse.json({ error: "しばらくしてからもう一度お試しください" }, { status: 429 });
  }

  const bodyResult = await parseJsonBody<{ listenerId?: unknown; description?: unknown }>(req);
  if ("error" in bodyResult) return bodyResult.error;
  const { listenerId } = bodyResult.data;
  const description = typeof bodyResult.data.description === "string" ? bodyResult.data.description.trim() : "";

  try {
    const entry = (await loadCustomListeners(payload.userId)).find((c) => c.id === listenerId);
    if (!entry) return NextResponse.json({ error: "プロンプトが見つかりません" }, { status: 404 });

    const check = checkShareable(entry, description);
    if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });

    const shared = await prisma.sharedListener.create({
      data: {
        authorId: payload.userId,
        name: entry.name.trim(),
        description,
        content: entry.prompt,
        avatar: entry.avatar ?? null,
      },
      select: { id: true },
    });
    return NextResponse.json({ id: shared.id }, { status: 201 });
  } catch (error) {
    logger.error("Share listener error", { userId: payload.userId }, error);
    return ErrorResponses.internalError();
  }
}
