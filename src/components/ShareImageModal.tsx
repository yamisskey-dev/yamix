"use client";

import { isPetdexSprite, PETDEX_FRAME } from "@/lib/petdex";
import { useEffect, useRef, useState } from "react";
import type { Listener } from "@/lib/listeners";
import { wrapText, shareUrl } from "@/lib/share-image";
import { clientLogger } from "@/lib/client-logger";

interface Props {
  listener: Listener;
  /** プロンプトの台詞（紹介カードなら一言、やりとりなら返事） */
  quote: string;
  /** やりとりを画像にするときの、自分の発言（既定では伏せる） */
  ownText?: string;
  onClose: () => void;
}

const SIZE = 800;
const COLORS = {
  light: { bg: "#FFF5FC", panel: "#FFFFFF", text: "#3A2A3A", sub: "#8A6F85", accent: "#F2789F" },
  dark: { bg: "#130E26", panel: "#1F1740", text: "#EDE8FA", sub: "#9C92C4", accent: "#8E7CF0" },
};

/**
 * プロンプトの台詞を画像にする。描くのも保存するのも端末の中だけで、サーバーには送らない。
 * 自分の発言は既定で伏せる。
 */
export function ShareImageModal({ listener, quote, ownText, onClose }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [showOwnText, setShowOwnText] = useState(false);
  const url = typeof window === "undefined" ? "" : shareUrl(window.location.origin, listener.id);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const c = COLORS[listener.theme];
    let cancelled = false;

    const draw = (avatar?: HTMLImageElement) => {
      if (cancelled) return;
      ctx.fillStyle = c.bg;
      ctx.fillRect(0, 0, SIZE, SIZE);

      if (avatar) {
        if (isPetdexSprite(listener.avatar)) {
          // コマを並べた 1 枚なので、左上の 1 コマだけを描く
          ctx.drawImage(avatar, 0, 0, PETDEX_FRAME.width, PETDEX_FRAME.height, 60, 60, 111, 120);
        } else {
          ctx.drawImage(avatar, 60, 60, 120, 120);
        }
      }
      ctx.fillStyle = c.text;
      ctx.font = "bold 40px sans-serif";
      ctx.textBaseline = "middle";
      ctx.fillText(listener.name, 204, 120);

      let y = 230;
      if (ownText !== undefined) {
        ctx.fillStyle = c.sub;
        ctx.font = "28px sans-serif";
        const ownLines = showOwnText ? wrapText(ownText, 22, 3) : ["（じぶんの発言は伏せています）"];
        for (const line of ownLines) {
          ctx.fillText(line, SIZE - 60 - ctx.measureText(line).width, y);
          y += 42;
        }
        y += 24;
      }

      const lines = wrapText(quote, 17, 8);
      const panelHeight = lines.length * 56 + 56;
      ctx.fillStyle = c.panel;
      ctx.beginPath();
      ctx.roundRect(60, y, SIZE - 120, panelHeight, 28);
      ctx.fill();
      ctx.fillStyle = c.text;
      ctx.font = "36px sans-serif";
      lines.forEach((line, i) => ctx.fillText(line, 96, y + 56 + i * 56));

      ctx.fillStyle = c.accent;
      ctx.font = "bold 28px sans-serif";
      ctx.fillText("Yamix", 60, SIZE - 70);
      ctx.fillStyle = c.sub;
      ctx.font = "24px sans-serif";
      ctx.fillText(url.replace(/^https?:\/\//, ""), 160, SIZE - 70);
      ctx.fillText("AI の返事です", SIZE - 60 - ctx.measureText("AI の返事です").width, SIZE - 70);
    };

    const avatar = new Image();
    avatar.onload = () => draw(avatar);
    avatar.onerror = () => draw();
    // 別の配信元の画像を描いても、画像として保存できるようにする
    avatar.crossOrigin = "anonymous";
    avatar.src = listener.avatar;
    return () => {
      cancelled = true;
    };
  }, [listener, quote, ownText, showOwnText, url]);

  const handleSave = () => {
    canvasRef.current?.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `yamix-${listener.id}.png`;
      a.click();
      URL.revokeObjectURL(a.href);
      // 回数だけ数える（画像も本文も送らない）
      fetch("/api/metrics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: "image_save" }),
      }).catch((error) => clientLogger.error("Failed to count image save:", error));
    }, "image/png");
  };

  return (
    <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="share-image-title">
      <div className="modal-box shadow-soft glass-card-enhanced border border-base-content/10">
        <h3 id="share-image-title" className="font-bold text-base">画像にする</h3>
        <div className="py-3 space-y-3 text-[13px]">
          <canvas ref={canvasRef} width={SIZE} height={SIZE} className="w-full rounded-lg border border-base-content/10" />
          {ownText !== undefined && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="checkbox checkbox-sm"
                checked={showOwnText}
                onChange={(e) => setShowOwnText(e.target.checked)}
              />
              じぶんの発言も載せる
            </label>
          )}
          <p className="text-xs text-base-content/60">
            上に見えているものが、そのまま画像になります。画像はこの端末で作り、サーバーには送りません。
            一度出した画像は取り消せません。
          </p>
        </div>
        <div className="modal-action gap-2">
          <button className="btn btn-ghost btn-sm" onClick={onClose}>閉じる</button>
          <a
            className="btn btn-ghost btn-sm"
            href={`https://yami.ski/share?url=${encodeURIComponent(url)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            yami.ski の投稿画面を開く
          </a>
          <button className="btn btn-primary btn-sm" onClick={handleSave}>保存</button>
        </div>
      </div>
    </div>
  );
}
