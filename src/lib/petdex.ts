/**
 * Petdex（https://petdex.dev）の画像を、自作のプロンプトのアイコンに使う
 *
 * Petdex は利用者投稿のドット絵の一覧で、1 体は 8 列 × 9 行のコマを並べた 1 枚の画像。
 * こちらには画像を保存せず、配信元の URL だけを持つ。アイコンには左上の 1 コマを使う。
 */

/** 受け付ける画像の URL（Petdex の配信元にあるスプライトだけ） */
const SPRITE_RE = /^https:\/\/assets\.petdex\.dev\/pets\/[A-Za-z0-9][A-Za-z0-9_-]{0,120}\/sprite\.webp$/;

export const PETDEX_COLUMNS = 8;
export const PETDEX_ROWS = 9;
/** 1 コマの大きさ（px） */
export const PETDEX_FRAME = { width: 192, height: 208 };

export function isPetdexSprite(url: unknown): url is string {
  return typeof url === "string" && SPRITE_RE.test(url);
}

export interface PetdexPet {
  slug: string;
  name: string;
  sprite: string;
}

export interface PetdexSearchResult {
  pets: PetdexPet[];
  nextCursor: number | null;
}

/** Petdex の検索 API の応答から、使う項目だけを取り出す */
export function toPetdexResults(raw: unknown): PetdexSearchResult {
  const data = raw as { pets?: unknown; nextCursor?: unknown } | null;
  if (!data || !Array.isArray(data.pets)) return { pets: [], nextCursor: null };
  const pets = data.pets.flatMap((p: { slug?: unknown; displayName?: unknown; spritesheetPath?: unknown }) =>
    p && typeof p.slug === "string" && typeof p.displayName === "string" && isPetdexSprite(p.spritesheetPath)
      ? [{ slug: p.slug, name: p.displayName.slice(0, 60), sprite: p.spritesheetPath }]
      : []
  );
  return { pets, nextCursor: typeof data.nextCursor === "number" ? data.nextCursor : null };
}
