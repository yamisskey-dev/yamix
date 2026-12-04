import { prisma } from "./prisma";
import { startOfEconomyDay } from "./economy";

/** 「まとめて」を 1 日に実行できる回数 */
export const DAILY_SUMMARY_LIMIT = 3;

/** 今日、げんき切れの免除として応答した通数（相談をまたいで数える） */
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
 * 本人の AI 相談（PRIVATE のセッション）を取得する。他人のもの、公開・指名の相談なら null。
 * まとめ・区切り・覚えていることは、本人の AI 相談でだけ使える。
 */
export async function findOwnAiSession(sessionId: string, userId: string) {
  const session = await prisma.chatSession.findUnique({
    where: { id: sessionId },
    select: { id: true, userId: true, listenerId: true, consultType: true, contextSummary: true },
  });
  if (!session || session.userId !== userId) return null;
  if (session.consultType !== "PRIVATE") return null;
  return session;
}
