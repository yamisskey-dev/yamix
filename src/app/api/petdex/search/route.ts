import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/api-helpers";
import { checkRateLimit, RateLimits } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import { toPetdexResults } from "@/lib/petdex";

const PETDEX_SEARCH_URL = "https://petdex.dev/api/pets/search";
const PAGE_SIZE = 12; // 画像 1 枚が大きい（約 2MB）ので、1 回に出す数を絞る
const TIMEOUT_MS = 8000;

// GET /api/petdex/search?q=&cursor= - Petdex の検索を中継する
// （Petdex の API はブラウザから直接は呼べない。送るのは検索語とページ位置だけ）
export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;
  const { payload } = auth;

  if (checkRateLimit(`petdex-search:${payload.userId}`, RateLimits.MESSAGE_SEND)) {
    return NextResponse.json({ error: "しばらくしてからもう一度お試しください" }, { status: 429 });
  }

  const params = new URL(req.url).searchParams;
  const q = (params.get("q") ?? "").trim().slice(0, 60);
  const cursor = Math.max(0, Math.min(Number.parseInt(params.get("cursor") ?? "0", 10) || 0, 10000));

  const url = new URL(PETDEX_SEARCH_URL);
  if (q) url.searchParams.set("q", q);
  url.searchParams.set("sort", "popular");
  url.searchParams.set("cursor", String(cursor));
  url.searchParams.set("limit", String(PAGE_SIZE));

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`Petdex responded ${res.status}`);
    return NextResponse.json(toPetdexResults(await res.json()));
  } catch (error) {
    logger.warn("Petdex search failed", {}, error);
    return NextResponse.json({ error: "いまは Petdex から読み込めませんでした" }, { status: 502 });
  }
}
