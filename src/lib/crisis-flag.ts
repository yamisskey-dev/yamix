import { prisma } from "./prisma";

/** 危機フラグが続く時間 */
const CRISIS_FLAG_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * 危機フラグ: 本人の PRIVATE セッション全体で、直近 24 時間以内に
 * 危機と判定された本人の発話があるか。
 * 保存はせず、ChatMessage.isCrisis から毎回導出する。
 */
export async function isCrisisFlagActive(userId: string): Promise<boolean> {
  const recent = await prisma.chatMessage.findFirst({
    where: {
      role: "USER",
      isCrisis: true,
      responderId: null,
      createdAt: { gte: new Date(Date.now() - CRISIS_FLAG_WINDOW_MS) },
      session: { userId, consultType: "PRIVATE" },
    },
    select: { id: true },
  });
  return recent !== null;
}
