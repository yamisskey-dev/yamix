import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { authenticateRequest, parseJsonBody, ErrorResponses } from "@/lib/api-helpers";
import { loadCustomListeners, saveCustomListeners } from "@/lib/custom-listener-store";
import { validateListeners } from "@/lib/custom-listener";
import { isListenerId } from "@/lib/listeners";

// GET /api/listeners - 自作のプロンプトの一覧と、既定のプロンプト
export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;

  try {
    // 先に読む（未移行なら、ここで yamii から引き取って既定のプロンプトも決まる）
    const custom = await loadCustomListeners(payload.userId);
    const profile = await prisma.profile.findUnique({
      where: { userId: payload.userId },
      select: { listenerId: true },
    });
    return NextResponse.json({ defaultListenerId: profile?.listenerId ?? null, custom });
  } catch (error) {
    logger.error("Get listeners error", { userId: payload.userId }, error);
    return ErrorResponses.internalError();
  }
}

// PATCH /api/listeners - 自作のプロンプトの一覧と既定のプロンプトを保存する（渡した項目だけ）
export async function PATCH(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;

  const bodyResult = await parseJsonBody<{ custom?: unknown; defaultListenerId?: unknown }>(req);
  if ("error" in bodyResult) return bodyResult.error;
  const body = bodyResult.data;

  try {
    let custom = await loadCustomListeners(payload.userId);
    if (body.custom !== undefined) {
      const result = validateListeners(body.custom);
      if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
      custom = result.listeners;
    }

    const profile = await prisma.profile.findUnique({
      where: { userId: payload.userId },
      select: { listenerId: true },
    });
    let defaultListenerId = body.defaultListenerId === undefined ? (profile?.listenerId ?? null) : body.defaultListenerId;
    if (defaultListenerId !== null && typeof defaultListenerId !== "string") {
      return NextResponse.json({ error: "既定のプロンプトが正しくありません" }, { status: 400 });
    }
    // 消したプロンプトが既定のままにならないようにする
    if (defaultListenerId && !isListenerId(defaultListenerId) && !custom.some((c) => c.id === defaultListenerId)) {
      if (body.defaultListenerId !== undefined) {
        return NextResponse.json({ error: "既定のプロンプトが見つかりません" }, { status: 400 });
      }
      defaultListenerId = null;
    }

    await saveCustomListeners(payload.userId, custom, { listenerId: defaultListenerId });
    return NextResponse.json({ defaultListenerId, custom });
  } catch (error) {
    logger.error("Save listeners error", { userId: payload.userId }, error);
    return ErrorResponses.internalError();
  }
}
