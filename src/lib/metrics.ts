import { prisma } from "./prisma";
import { logger } from "./logger";
import { startOfEconomyDay } from "./economy";

/**
 * 計測。会話の中身は使わない。
 * - 回数は、個人に紐づかない日次の合計だけを持つ
 * - 戻ってきた人数は、利用者ごとに「その週に使ったか」だけを持って数える
 */
export type MetricKey =
  | "login"
  | "listener_select"
  | "first_message"
  | "out_of_genki"
  | "summary"
  | "exempt_reply"
  | "image_save"
  | "card_visit";

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** JST の日付での ISO 週（例: 2026-W49） */
export function isoWeekJst(now: Date = new Date()): string {
  // JST の日付を UTC の暦として扱う
  const d = new Date(now.getTime() + JST_OFFSET_MS);
  d.setUTCHours(0, 0, 0, 0);
  // ISO 週: その週の木曜が属する年の、第何週か
  const dayOfWeek = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayOfWeek);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / DAY_MS + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** 日次の合計を 1 増やす。計測の失敗で本体の処理を止めない */
export async function countEvent(key: MetricKey): Promise<void> {
  try {
    const day = new Date(startOfEconomyDay().getTime() + JST_OFFSET_MS);
    await prisma.dailyCounter.upsert({
      where: { day_key: { day, key } },
      update: { count: { increment: 1 } },
      create: { day, key, count: 1 },
    });
  } catch (error) {
    logger.error("Failed to count event", { key }, error);
  }
}

/** その週に使ったことだけを記録する */
export async function markActiveWeek(userId: string): Promise<void> {
  try {
    const week = isoWeekJst();
    await prisma.userActiveWeek.upsert({
      where: { userId_week: { userId, week } },
      update: {},
      create: { userId, week },
    });
  } catch (error) {
    logger.error("Failed to mark active week", {}, error);
  }
}
