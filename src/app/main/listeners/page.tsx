"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import useSWR, { useSWRConfig } from "swr";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { useToastActions } from "@/components/Toast";
import { LISTENERS_KEY } from "@/hooks/useListeners";
import { listenerApi } from "@/lib/api-client";
import { clientLogger } from "@/lib/client-logger";
import { CUSTOM_LISTENER } from "@/lib/listeners";

export default function SharedListenersPage() {
  const toast = useToastActions();
  const { mutate: mutateGlobal } = useSWRConfig();
  const { data, error, isLoading, mutate } = useSWR("/api/listeners/shared", listenerApi.getShared, {
    revalidateOnFocus: false,
  });
  const [openId, setOpenId] = useState<string | null>(null);
  const open = data?.listeners.find((l) => l.id === openId);
  const [isBusy, setIsBusy] = useState(false);
  const [confirmingReport, setConfirmingReport] = useState(false);

  const close = () => {
    setOpenId(null);
    setConfirmingReport(false);
  };

  const run = async (action: () => Promise<unknown>, done: string, failed: string) => {
    setIsBusy(true);
    try {
      await action();
      toast.success(done);
      close();
      mutate();
    } catch (err) {
      clientLogger.error("Shared listener action error:", err);
      toast.error(err instanceof Error ? err.message : failed);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-3 pb-20 window:pb-4">
      <div className="max-w-2xl mx-auto space-y-4">
        <div>
          <h1 className="text-base font-medium">みんなの聞き手</h1>
          <p className="text-xs text-base-content/60 mt-1">
            ほかの利用者が書いた設定です。相手は AI で、専門家ではありません。
          </p>
          <Link href="/main/settings" className="link link-hover text-xs text-base-content/60">
            自分の聞き手を作る・共有する（設定）
          </Link>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-8">
            <LoadingSpinner size="sm" />
          </div>
        ) : error ? (
          <p className="text-sm text-base-content/60 py-8 text-center">いまは読み込めませんでした。</p>
        ) : data?.listeners.length === 0 ? (
          <p className="text-sm text-base-content/40 py-8 text-center">まだ共有された聞き手はありません</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-stretch">
            {data?.listeners.map((listener) => (
              <button
                key={listener.id}
                type="button"
                className="flex flex-col items-stretch gap-1.5 p-2 pb-3 h-full rounded-lg text-center bg-base-200 hover:bg-base-300 transition-colors"
                onClick={() => setOpenId(listener.id)}
              >
                <Image src={CUSTOM_LISTENER.avatar} alt="" width={256} height={256} className="w-full aspect-square rounded-lg object-cover shrink-0 bg-base-300" />
                <span className="w-full text-sm font-medium truncate">{listener.name}</span>
                <span className="text-xs text-base-content/60 line-clamp-2 break-all">{listener.description}</span>
                <span className="mt-auto w-full text-[11px] text-base-content/50 truncate">
                  @{listener.authorHandle} ・ 取り込み {listener.importCount}
                </span>
                {listener.isHidden && <span className="text-[11px] text-warning">一覧から外れています</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {open && (
        <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="shared-listener-title">
          <div className="modal-box shadow-soft glass-card-enhanced border border-base-content/10">
            <h3 id="shared-listener-title" className="font-bold text-base break-words">{open.name}</h3>
            <p className="text-xs text-base-content/50 break-all">
              @{open.authorHandle} ・ 取り込まれた数 {open.importCount}
            </p>
            {open.isHidden && <p className="mt-1 text-xs text-warning">通報により一覧から外れています</p>}
            <div className="py-3 text-[13px] space-y-2">
              {open.description && <p className="whitespace-pre-wrap break-words">{open.description}</p>}
              <p className="text-xs text-base-content/60">設定の中身（AI に渡される文章の全文）</p>
              <p className="whitespace-pre-wrap break-words rounded-lg bg-base-200 p-3 max-h-64 overflow-y-auto">
                {open.prompt || "（中身は空です）"}
              </p>
            </div>
            <div className="modal-action gap-2">
              {confirmingReport ? (
                <>
                  <span className="text-xs self-center mr-auto">
                    性的な内容や、人を傷つける内容として通報しますか？
                  </span>
                  <button
                    className="btn btn-sm btn-warning"
                    onClick={() => run(() => listenerApi.report(open.id), "通報しました", "通報できませんでした")}
                    disabled={isBusy}
                  >
                    通報する
                  </button>
                  <button className="btn btn-sm" onClick={() => setConfirmingReport(false)} disabled={isBusy}>
                    やめる
                  </button>
                </>
              ) : (
                <>
                  {open.isMine ? (
                    <button
                      className="btn btn-sm btn-ghost mr-auto"
                      onClick={() => run(() => listenerApi.unshare(open.id), "共有をやめました", "共有をやめられませんでした")}
                      disabled={isBusy}
                    >
                      共有をやめる
                    </button>
                  ) : (
                    <button
                      className="btn btn-sm btn-ghost mr-auto text-base-content/60"
                      onClick={() => setConfirmingReport(true)}
                      disabled={isBusy}
                    >
                      通報
                    </button>
                  )}
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={() =>
                      run(
                        async () => {
                          await listenerApi.importShared(open.id);
                          mutateGlobal(LISTENERS_KEY);
                        },
                        "設定の「聞き手」に追加しました",
                        "取り込めませんでした"
                      )
                    }
                    disabled={isBusy}
                  >
                    取り込む
                  </button>
                  <button className="btn btn-sm" onClick={close} disabled={isBusy}>
                    閉じる
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="modal-backdrop backdrop-blur-medium bg-black/50" onClick={close} aria-hidden="true" />
        </div>
      )}
    </div>
  );
}
