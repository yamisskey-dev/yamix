import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest, parseJsonBody } from "@/lib/api-helpers";
import { countEvent, type MetricKey } from "@/lib/metrics";

// 画面から数えてよいもの（回数だけ。中身は受け取らない）
const CLIENT_KEYS: MetricKey[] = ["image_save"];

// POST /api/metrics - 個人に紐づかない日次の回数を 1 増やす
export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ("error" in auth) return auth.error;

  const bodyResult = await parseJsonBody<{ key?: unknown }>(req);
  if ("error" in bodyResult) return bodyResult.error;

  const key = CLIENT_KEYS.find((k) => k === bodyResult.data.key);
  if (!key) {
    return NextResponse.json({ error: "Unknown key" }, { status: 400 });
  }

  await countEvent(key);
  return NextResponse.json({ success: true });
}
