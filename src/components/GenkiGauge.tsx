import type { GenkiStatus } from "@/types";

/** 今日のげんき。数字は出さず、ゲージで見せる */
export function GenkiGauge({ genki }: { genki: GenkiStatus }) {
  const ratio = genki.max > 0 ? Math.max(0, Math.min(1, genki.remaining / genki.max)) : 0;
  const low = genki.remaining > 0 && genki.remaining <= 3;

  return (
    <div className="flex items-center gap-2 text-xs text-base-content/50 min-w-0">
      <span className="shrink-0">今日のげんき</span>
      <div
        className="w-16 h-1.5 rounded-full bg-base-300 overflow-hidden shrink-0"
        role="meter"
        aria-label="今日のげんき"
        aria-valuemin={0}
        aria-valuemax={1}
        aria-valuenow={ratio}
        aria-valuetext={genki.remaining === 0 ? "おしまい" : low ? "あと少し" : "まだある"}
      >
        <div
          className="h-full rounded-full bg-primary transition-all duration-300"
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
      {low && <span className="truncate">あと少しで今日はおしまい</span>}
    </div>
  );
}
