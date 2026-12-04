/**
 * 自作のプロンプト（AI に渡すカスタムプロンプトを、複数体ぶん持つ）
 *
 * 1 個は「名前 + 自由記述のカスタムプロンプト」と、任意のアイコン。
 */

/** アイコンの大きさの上限（data URL の文字数。端末で 192px に縮めてから送るので、ふつうは 1 万字前後） */
export const AVATAR_MAX_LENGTH = 60000;
const AVATAR_RE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/;

/** アイコンとして受け付ける画像か（端末で縮めた画像を埋め込んだ data URL だけ。外部の URL は通さない） */
export function isAvatarImage(value: unknown): value is string {
  return typeof value === "string" && value.length <= AVATAR_MAX_LENGTH && AVATAR_RE.test(value);
}

/** 自作のプロンプト 1 体 */
export interface CustomListenerEntry {
  id: string;
  /** 一覧や相談画面に出す名前（空でもよい） */
  name: string;
  /** 自由記述のカスタムプロンプト */
  prompt: string;
  /** アイコン（本人がアップロードした画像の data URL。なければ共通のアイコン） */
  avatar?: string;
}

/** カスタムプロンプトの上限（src/lib/validation.ts の以前の上限と同じ） */
export const CUSTOM_LISTENER_MAX_LENGTH = 2000;
export const CUSTOM_LISTENER_NAME_MAX = 30;
/** 自作のプロンプトを持てる数 */
export const CUSTOM_LISTENER_MAX_COUNT = 10;

const ID_PATTERN = /^c_[A-Za-z0-9_-]{1,40}$/;

export function serializeListeners(listeners: CustomListenerEntry[]): string {
  return JSON.stringify({ v: 2, listeners });
}

/** 保存してある文字列を読む。以前の 1 本のカスタムプロンプトは、1 体のプロンプトとして読む */
export function parseStoredListeners(text: string): CustomListenerEntry[] {
  if (!text.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object" && (parsed as { v?: unknown }).v === 2) {
      const result = validateListeners((parsed as { listeners?: unknown }).listeners);
      return result.ok ? result.listeners : [];
    }
  } catch {
    // JSON でなければ以前の形式
  }
  return [{ id: "c_legacy", name: "", prompt: text }];
}

export function validateListeners(
  input: unknown
): { ok: true; listeners: CustomListenerEntry[] } | { ok: false; error: string } {
  if (!Array.isArray(input)) return { ok: false, error: "プロンプトの一覧の形式が正しくありません" };
  if (input.length > CUSTOM_LISTENER_MAX_COUNT) {
    return { ok: false, error: `プロンプトは ${CUSTOM_LISTENER_MAX_COUNT} 個までです` };
  }
  const listeners: CustomListenerEntry[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return { ok: false, error: "プロンプトの形式が正しくありません" };
    const { id, name, prompt, avatar } = raw as Record<string, unknown>;
    if (typeof id !== "string" || !ID_PATTERN.test(id)) {
      return { ok: false, error: "プロンプトの ID が正しくありません" };
    }
    if (listeners.some((l) => l.id === id)) return { ok: false, error: "プロンプトの ID が重複しています" };
    if (typeof name !== "string" || typeof prompt !== "string") {
      return { ok: false, error: "プロンプトの形式が正しくありません" };
    }
    if (name.length > CUSTOM_LISTENER_NAME_MAX) {
      return { ok: false, error: `名前は ${CUSTOM_LISTENER_NAME_MAX} 字までです` };
    }
    if (prompt.length > CUSTOM_LISTENER_MAX_LENGTH) {
      return { ok: false, error: `カスタムプロンプトは 1 個あたり ${CUSTOM_LISTENER_MAX_LENGTH} 字までです` };
    }
    if (avatar !== undefined && !isAvatarImage(avatar)) {
      return { ok: false, error: "アイコンの画像が正しくないか、大きすぎます" };
    }
    listeners.push({ id, name, prompt, ...(avatar ? { avatar } : {}) });
  }
  return { ok: true, listeners };
}

/** AI に渡す設定文。名前があれば先頭に添える */
export function composeCustomListener(entry: Pick<CustomListenerEntry, "name" | "prompt">): string {
  const name = entry.name.trim();
  return name ? `名前: ${name}\n${entry.prompt}` : entry.prompt;
}
