import { NextResponse } from "next/server";

// 画面からは使っていない旧い口。げんき（1 日の上限）も全体の応答予算も通らず、
// yamii のキーが handle になる（ほかは userId）ので止めている: yamisskey-dev/yamix#12
export const POST = () =>
  NextResponse.json({ error: "この機能は提供していません" }, { status: 410 });
