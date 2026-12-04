import { redirect } from "next/navigation";
import { countEvent } from "@/lib/metrics";
import { PRESET_LISTENERS } from "@/lib/listeners";

// 貼られた画像に載せる短い URL。表示回数だけ数えて、入口へ送る
export default async function CardLandingPage({
  params,
}: {
  params: Promise<{ listenerId: string }>;
}) {
  const { listenerId } = await params;
  if (PRESET_LISTENERS.some((l) => l.id === listenerId)) {
    await countEvent("card_visit");
  }
  redirect("/");
}
