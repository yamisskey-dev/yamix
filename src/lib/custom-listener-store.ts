/**
 * 自作のプロンプト（AI に渡すカスタムプロンプト）の保存先
 *
 * 以前は yamii のカスタムプロンプト（平文、1 本）に置いていた。
 * いまは Yamix の DB に利用者ごとの鍵で暗号化して置き（複数体）、応答のたびに yamii へ渡す。
 * 既存の 1 本は、最初に読むときに yamii から引き取って yamii 側を消す。
 */
import { prisma } from "./prisma";
import { yamiiClient } from "./yamii-client";
import { encryptMessage, decryptMessage } from "./encryption";
import { logger } from "./logger";
import { parseStoredListeners, serializeListeners, type CustomListenerEntry } from "./custom-listener";

export async function saveCustomListeners(
  userId: string,
  listeners: CustomListenerEntry[],
  extra: { listenerId?: string | null } = {}
): Promise<void> {
  const data = { customListener: encryptMessage(serializeListeners(listeners), userId), ...extra };
  await prisma.profile.upsert({
    where: { userId },
    update: data,
    create: { userId, ...data },
  });
}

export async function loadCustomListeners(userId: string): Promise<CustomListenerEntry[]> {
  const profile = await prisma.profile.findUnique({
    where: { userId },
    select: { customListener: true, listenerId: true },
  });
  if (profile?.customListener != null) {
    return parseStoredListeners(decryptMessage(profile.customListener, userId));
  }

  // まだ引き取っていない: yamii に残っている平文を移す
  let legacy = "";
  try {
    legacy = (await yamiiClient.getUserProfile(userId)).explicit_profile ?? "";
  } catch (error) {
    // 404 は yamii に記録がないだけ。それ以外は次の機会にやり直す
    if (!(error instanceof Error && error.message.includes("404"))) {
      logger.warn("Failed to read legacy custom prompt from yamii", { userId });
      return [];
    }
  }

  const listeners = parseStoredListeners(legacy);
  // 以前の設定文はすべての AI 相談に効いていた。既定のプロンプトにして挙動を保つ
  const makeDefault = listeners.length > 0 && !profile?.listenerId;
  await saveCustomListeners(userId, listeners, makeDefault ? { listenerId: listeners[0].id } : {});
  if (legacy) {
    await yamiiClient.updateUserProfile(userId, { explicit_profile: "" });
  }
  return listeners;
}
