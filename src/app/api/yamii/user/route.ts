import { NextRequest, NextResponse } from "next/server";
import { loadCustomListenerText, saveCustomListenerText } from "@/lib/custom-listener-store";
import { yamiiClient } from "@/lib/yamii-client";
import { logger } from "@/lib/logger";
import { authenticateRequest, parseJsonBody } from "@/lib/api-helpers";
import { validateBody, updateYamiiProfileSchema } from "@/lib/validation";

// うちの子の設定文は Yamix の DB に暗号化して置く（src/lib/custom-listener-store.ts）
export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;

  try {
    const explicit_profile = await loadCustomListenerText(payload.userId);
    return NextResponse.json({ user_id: payload.userId, explicit_profile });
  } catch (error) {
    logger.error("Failed to load custom listener:", {}, error);
    return NextResponse.json({ error: "Failed to load profile" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;

  const bodyResult = await parseJsonBody<unknown>(req);
  if ("error" in bodyResult) return bodyResult.error;

  const validation = validateBody(updateYamiiProfileSchema, bodyResult.data);
  if (!validation.success) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const { explicit_profile } = validation.data;

  try {
    if (explicit_profile !== undefined) {
      // 先に読んで、yamii に残っている平文があれば引き取って消しておく
      await loadCustomListenerText(payload.userId);
      await saveCustomListenerText(payload.userId, explicit_profile);
    }
    return NextResponse.json({ message: "User updated successfully", user_id: payload.userId });
  } catch (error) {
    logger.error("Failed to save custom listener:", {}, error);
    return NextResponse.json(
      { error: "Failed to update profile" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;

  try {
    const result = await yamiiClient.deleteUserData(payload.userId);
    await saveCustomListenerText(payload.userId, "");
    return NextResponse.json(result);
  } catch (error) {
    logger.error("Failed to delete yamii user data:", {}, error);
    return NextResponse.json(
      { error: "Failed to delete data" },
      { status: 500 }
    );
  }
}
