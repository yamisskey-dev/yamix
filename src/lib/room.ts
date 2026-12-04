import { prisma } from "./prisma";
import { startOfEconomyDay } from "./economy";

/** 「まとめて」を 1 日に実行できる回数 */
export const DAILY_SUMMARY_LIMIT = 3;

/** 今日、げんき切れの免除として応答した通数（部屋をまたいで数える） */
export function countExemptToday(userId: string): Promise<number> {
  return prisma.chatMessage.count({
    where: {
      role: "USER",
      kind: "EXEMPT",
      createdAt: { gte: startOfEconomyDay() },
      session: { userId },
    },
  });
}

/**
 * 本人の部屋を取得する。部屋でない、または他人のものなら null。
 * 聞き手は本人の PRIVATE セッションにだけ現れる。
 */
export async function findOwnRoom(sessionId: string, userId: string) {
  const session = await prisma.chatSession.findUnique({
    where: { id: sessionId },
    select: { id: true, userId: true, listenerId: true, consultType: true, contextSummary: true },
  });
  if (!session || session.userId !== userId) return null;
  if (!session.listenerId || session.consultType !== "PRIVATE") return null;
  return session;
}
