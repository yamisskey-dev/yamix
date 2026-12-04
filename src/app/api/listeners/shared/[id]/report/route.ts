import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { authenticateRequest, ErrorResponses } from "@/lib/api-helpers";
import { SHARED_REPORTS_TO_HIDE } from "@/lib/shared-listener";

// POST /api/listeners/shared/[id]/report - 通報する（1 人 1 回。一定数で一覧から外す）
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;
  const { id } = await params;

  try {
    const shared = await prisma.sharedListener.findUnique({ where: { id }, select: { id: true } });
    if (!shared) return NextResponse.json({ error: "プロンプトが見つかりません" }, { status: 404 });

    await prisma.sharedListenerReport.upsert({
      where: { listenerId_reporterId: { listenerId: id, reporterId: payload.userId } },
      update: {},
      create: { listenerId: id, reporterId: payload.userId },
    });
    const reports = await prisma.sharedListenerReport.count({ where: { listenerId: id } });
    if (reports >= SHARED_REPORTS_TO_HIDE) {
      await prisma.sharedListener.update({ where: { id }, data: { isHidden: true } });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Report shared listener error", { userId: payload.userId }, error);
    return ErrorResponses.internalError();
  }
}
