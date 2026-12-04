import { NextRequest, NextResponse } from "next/server";
import { saveCustomListeners } from "@/lib/custom-listener-store";
import { yamiiClient } from "@/lib/yamii-client";
import { logger } from "@/lib/logger";
import { authenticateRequest } from "@/lib/api-helpers";

// 自作のプロンプト（カスタムプロンプト）の取得と保存は /api/listeners に移した。
// ここは AI 側のデータの削除だけ
export async function DELETE(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;

  try {
    const result = await yamiiClient.deleteUserData(payload.userId);
    await saveCustomListeners(payload.userId, [], { listenerId: null });
    return NextResponse.json(result);
  } catch (error) {
    logger.error("Failed to delete yamii user data:", {}, error);
    return NextResponse.json(
      { error: "Failed to delete data" },
      { status: 500 }
    );
  }
}
