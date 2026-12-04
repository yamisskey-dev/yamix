/**
 * 既存の会話要約（ChatSession.contextSummary）を破棄し、作り直させるスクリプト
 *
 * 以前の要約は、危機と判定された発話も入力に含めて作られていた。
 * 破棄して summarizedCount を 0 に戻すと、次のメッセージ送信時に
 * 危機の発話を除いて作り直される（src/lib/conversation-memory.ts）。
 *
 * 使用方法（Phase 1 のデプロイ時に 1 回だけ）:
 *   npx tsx scripts/reset-context-summaries.ts
 */

import { PrismaClient } from "@prisma/client";

async function main() {
  const prisma = new PrismaClient();
  try {
    const { count } = await prisma.chatSession.updateMany({
      where: { contextSummary: { not: null } },
      data: { contextSummary: null, summarizedCount: 0 },
    });
    console.log(`会話要約を破棄しました: ${count} 件`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
