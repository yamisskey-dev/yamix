import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateRequest } from "@/lib/api-helpers";

// DELETE /api/listeners/shared/[id] - 共有をやめる（作者だけ。取り込み済みの写しは残る）
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;
  const { id } = await params;

  const { count } = await prisma.sharedListener.deleteMany({ where: { id, authorId: payload.userId } });
  if (count === 0) return NextResponse.json({ error: "プロンプトが見つかりません" }, { status: 404 });
  return NextResponse.json({ success: true });
}
