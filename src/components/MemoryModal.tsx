"use client";

import { LoadingSpinner } from "@/components/LoadingSpinner";
import { useState } from "react";
import useSWR from "swr";
import { aiChatApi } from "@/lib/api-client";
import { useToastActions } from "@/components/Toast";

interface Props {
  sessionId: string;
  listenerName: string;
  onClose: () => void;
}

/** AI が覚えていること（相談ごとの要約）を見せて、消せるようにする */
export function MemoryModal({ sessionId, listenerName, onClose }: Props) {
  const toast = useToastActions();
  const { data, error, isLoading, mutate } = useSWR(
    `/api/chat/sessions/${sessionId}/memory`,
    () => aiChatApi.getMemory(sessionId),
    { revalidateOnFocus: false, shouldRetryOnError: false }
  );
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await aiChatApi.deleteMemory(sessionId);
      await mutate({ summary: null }, { revalidate: false });
      toast.success("覚えていることを消しました");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "消せませんでした");
    } finally {
      setDeleting(false);
      setConfirming(false);
    }
  };

  return (
    <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="memory-modal-title">
      <div className="modal-box shadow-soft glass-card-enhanced border border-base-content/10">
        <h3 id="memory-modal-title" className="font-bold text-base">
          {listenerName}が覚えていること
        </h3>
        <div className="py-3 text-[13px]">
          {isLoading ? (
            <LoadingSpinner size="sm" inline />
          ) : error ? (
            <p className="text-base-content/60">いまは読み込めませんでした。</p>
          ) : data?.summary ? (
            <p className="whitespace-pre-wrap break-words rounded-lg bg-base-200 p-3">{data.summary}</p>
          ) : (
            <p className="text-base-content/60">まだ何も覚えていません。</p>
          )}
          <p className="mt-3 text-xs text-base-content/50">
            これは、この相談の前の話をまとめたものです。返事を作るときに AI に渡されます。
            消すと全部が消えます。消した範囲は覚え直しません。
          </p>
        </div>
        <div className="modal-action gap-2">
          {confirming ? (
            <>
              <span className="text-xs self-center mr-auto">本当に消しますか？ 元には戻せません。</span>
              <button className="btn btn-sm btn-warning" onClick={handleDelete} disabled={deleting}>
                {deleting ? "消しています..." : "消す"}
              </button>
              <button className="btn btn-sm" onClick={() => setConfirming(false)} disabled={deleting}>
                やめる
              </button>
            </>
          ) : (
            <>
              {data?.summary && (
                <button className="btn btn-sm btn-ghost" onClick={() => setConfirming(true)}>
                  覚えていることを消す
                </button>
              )}
              <button className="btn btn-sm" onClick={onClose}>
                閉じる
              </button>
            </>
          )}
        </div>
      </div>
      <div className="modal-backdrop backdrop-blur-medium bg-black/50" onClick={onClose} aria-hidden="true" />
    </div>
  );
}
