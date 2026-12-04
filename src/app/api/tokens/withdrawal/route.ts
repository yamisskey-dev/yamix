import { NextResponse } from "next/server";

// YAMI は換金も購入もできない（1 日の上限としてだけ使う）。
// Optimism 連携は止めている: yamisskey-dev/yamix#12
const gone = () =>
  NextResponse.json({ error: "この機能は提供していません" }, { status: 410 });

export const GET = gone;
export const POST = gone;
