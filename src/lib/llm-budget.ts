import { prisma } from "./prisma";
import { startOfEconomyDay } from "./economy";

/** 1 日に生成してよい AI 応答の数（全利用者の合計）の既定値 */
const DEFAULT_DAILY_RESPONSE_BUDGET = 5000;

export function getDailyResponseBudget(): number {
  const raw = process.env.LLM_DAILY_RESPONSE_BUDGET;
  if (raw === undefined || raw === "") return DEFAULT_DAILY_RESPONSE_BUDGET;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_DAILY_RESPONSE_BUDGET;
}

/**
 * LLM 費用の全体上限。今日の AI 応答数が予算に達していたら false。
 * LLM_DAILY_RESPONSE_BUDGET=0 で即時停止（停止スイッチ）。
 * 危機時も例外にしない。止まっている間は UI が窓口を静的に表示する。
 */
export async function isLlmAvailable(): Promise<boolean> {
  const budget = getDailyResponseBudget();
  if (budget === 0) return false;

  const usedToday = await prisma.chatMessage.count({
    where: {
      role: "ASSISTANT",
      responderId: null,
      kind: { not: "DIVIDER" },
      createdAt: { gte: startOfEconomyDay() },
    },
  });
  return usedToday < budget;
}

export const LLM_UNAVAILABLE_BODY = {
  error: "いまは AI が休んでいます。時間をおいてもう一度お試しください。",
  llmUnavailable: true,
} as const;
