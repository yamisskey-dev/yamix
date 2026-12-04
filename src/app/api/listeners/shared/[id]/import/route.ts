import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { authenticateRequest, ErrorResponses } from "@/lib/api-helpers";
import { loadCustomListeners, saveCustomListeners } from "@/lib/custom-listener-store";
import { validateListeners, CUSTOM_LISTENER_MAX_COUNT } from "@/lib/custom-listener";

// POST /api/listeners/shared/[id]/import - みんなのプロンプトを、自分のプロンプトとして取り込む（写しを持つ）
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;
  const { id } = await params;

  try {
    const shared = await prisma.sharedListener.findUnique({
      where: { id },
      select: { name: true, content: true, avatar: true, isHidden: true, authorId: true },
    });
    if (!shared || (shared.isHidden && shared.authorId !== payload.userId)) {
      return NextResponse.json({ error: "プロンプトが見つかりません" }, { status: 404 });
    }

    const custom = await loadCustomListeners(payload.userId);
    if (custom.length >= CUSTOM_LISTENER_MAX_COUNT) {
      return NextResponse.json({ error: `プロンプトは ${CUSTOM_LISTENER_MAX_COUNT} 個までです` }, { status: 400 });
    }

    const entry = {
      id: `c_${randomUUID()}`,
      name: shared.name,
      prompt: shared.content,
      ...(shared.avatar ? { avatar: shared.avatar } : {}),
    };
    const result = validateListeners([...custom, entry]);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

    await saveCustomListeners(payload.userId, result.listeners);
    if (shared.authorId !== payload.userId) {
      await prisma.sharedListener.update({ where: { id }, data: { importCount: { increment: 1 } } });
    }
    return NextResponse.json({ listener: result.listeners[result.listeners.length - 1] }, { status: 201 });
  } catch (error) {
    logger.error("Import shared listener error", { userId: payload.userId }, error);
    return ErrorResponses.internalError();
  }
}
