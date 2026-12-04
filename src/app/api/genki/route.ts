import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { authenticateRequest, ErrorResponses } from "@/lib/api-helpers";
import { getEconomyConfig, processDailyEconomy } from "@/lib/economy";
import { nextRefillAt, toGenki } from "@/lib/genki";
import { isCrisisFlagActive } from "@/lib/crisis-flag";

// GET /api/genki - 今日のげんき（プロンプトとあと何通話せるか）
export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;

  try {
    const wallet = await prisma.wallet.findUnique({ where: { userId: payload.userId } });
    if (!wallet) {
      return NextResponse.json({ error: "Wallet not found" }, { status: 404 });
    }

    const [{ finalBalance }, config] = await Promise.all([
      processDailyEconomy(wallet.id),
      getEconomyConfig(),
    ]);

    return NextResponse.json({
      ...toGenki(finalBalance, config.privateConsultCost, config.maxBalance),
      nextRefillAt: nextRefillAt().toISOString(),
      // 危機フラグ中は画像の書き出しを出さない
      canExport: !(await isCrisisFlagActive(payload.userId)),
    });
  } catch (error) {
    logger.error("Get genki error:", {}, error);
    return ErrorResponses.internalError();
  }
}
