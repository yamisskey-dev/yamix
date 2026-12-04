import { indexedDB } from "./indexed-db";
import { clientLogger } from "./client-logger";

// 表示設定（テーマ、サイドバー幅）は個人の相談内容ではないので残す
const LOCAL_STORAGE_KEYS = [
  "yamix_handle",
  "yamix_displayName",
  "yamix_avatarUrl",
  "yamix_last_user",
  "recentTargetUsers",
];
const CACHE_NAMES = ["app-pages", "api-cache"];

/**
 * 端末に残る本人のデータを消す（ログアウト、認証切れ、ユーザー切替のとき）
 * 共有端末で、次に使う人に前の人の相談が見えないようにする。
 * 1 つ失敗しても残りは消し切る。
 */
export async function clearLocalData(): Promise<void> {
  const steps: Array<[string, () => Promise<unknown> | void]> = [
    ["indexedDB", () => indexedDB.clearAll()],
    [
      "caches",
      () =>
        "caches" in window
          ? Promise.all(CACHE_NAMES.map((name) => caches.delete(name)))
          : undefined,
    ],
    ["localStorage", () => LOCAL_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key))],
    ["sessionStorage", () => sessionStorage.clear()],
  ];

  for (const [name, step] of steps) {
    try {
      await step();
    } catch (error) {
      clientLogger.error(`Failed to clear ${name}:`, error);
    }
  }
}
