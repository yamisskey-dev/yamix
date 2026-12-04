/**
 * うちの子の設定文の保存先（#12 5 章の 1）
 *
 * 以前は yamii のカスタムプロンプト（平文）に置いていた。
 * いまは Yamix の DB に利用者ごとの鍵で暗号化して置き、応答のたびに yamii へ渡す。
 * 既存の設定は、最初に読むときに yamii から引き取って yamii 側を消す。
 */
import { prisma } from "./prisma";
import { yamiiClient } from "./yamii-client";
import { encryptMessage, decryptMessage } from "./encryption";
import { logger } from "./logger";

export async function saveCustomListenerText(userId: string, text: string): Promise<void> {
  const customListener = encryptMessage(text, userId);
  await prisma.profile.upsert({
    where: { userId },
    update: { customListener },
    create: { userId, customListener },
  });
}

export async function loadCustomListenerText(userId: string): Promise<string> {
  const profile = await prisma.profile.findUnique({
    where: { userId },
    select: { customListener: true },
  });
  if (profile?.customListener != null) {
    return decryptMessage(profile.customListener, userId);
  }

  // まだ引き取っていない: yamii に残っている平文を移す
  let legacy = "";
  try {
    const yamiiProfile = await yamiiClient.getUserProfile(userId);
    legacy = yamiiProfile.explicit_profile ?? "";
  } catch (error) {
    // 404 は yamii に記録がないだけ。それ以外は次の機会にやり直す
    if (!(error instanceof Error && error.message.includes("404"))) {
      logger.warn("Failed to read legacy custom prompt from yamii", { userId });
      return "";
    }
  }

  await saveCustomListenerText(userId, legacy);
  if (legacy) {
    await yamiiClient.updateUserProfile(userId, { explicit_profile: "" });
  }
  return legacy;
}
