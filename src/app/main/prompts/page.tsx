"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import useSWR, { useSWRConfig } from "swr";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { useToastActions } from "@/components/Toast";
import { LISTENERS_KEY } from "@/hooks/useListeners";
import { listenerApi } from "@/lib/api-client";
import { clientLogger } from "@/lib/client-logger";
import { ListenerAvatar } from "@/components/ListenerAvatar";
import { ListenerManager } from "@/components/ListenerManager";
import { CUSTOM_LISTENER } from "@/lib/listeners";
import { PICKED_LISTENER_KEY } from "@/lib/picked-listener";

const CARD_CLASS =
  "group flex flex-col items-stretch h-full rounded-xl overflow-hidden text-left bg-base-200 hover:bg-base-300 transition-colors";
const CARD_IMAGE_CLASS = "w-full aspect-[3/4] bg-base-300 group-hover:brightness-110 transition";

export default function DiscoverPage() {
  const router = useRouter();
  const toast = useToastActions();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"popular" | "new">("popular");

  // ホームの相談フォームで、このプロンプトを選んだ状態にして開く
  const talkWith = (listenerId: string) => {
    sessionStorage.setItem(PICKED_LISTENER_KEY, listenerId);
    router.push("/main");
  };
  const { mutate: mutateGlobal } = useSWRConfig();
  const { data, error, isLoading, mutate } = useSWR("/api/listeners/shared", listenerApi.getShared, {
    revalidateOnFocus: false,
  });
  const [openId, setOpenId] = useState<string | null>(null);
  const open = data?.listeners.find((l) => l.id === openId);
  const [isBusy, setIsBusy] = useState(false);
  const [confirmingReport, setConfirmingReport] = useState(false);

  const q = query.trim().toLowerCase();
  const matches = (...texts: string[]) => !q || texts.some((t) => t.toLowerCase().includes(q));
  const shared = (data?.listeners ?? [])
    .filter((l) => matches(l.name, l.description, l.authorHandle))
    // 人気順はサーバーの並び（取り込まれた数）のまま
    .sort((a, b) => (sort === "new" ? b.createdAt.localeCompare(a.createdAt) : 0));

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
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="space-y-3">
          <div className="flex items-end justify-between gap-3">
            <h1 className="text-xl font-bold">プロンプト</h1>
          </div>
          {/* じぶんのプロンプト（作る・直す・既定にする・共有する） */}
          <ListenerManager />
          <h2 className="text-base font-bold pt-2">プロンプトをさがす</h2>
          <input
            type="search"
            className="input w-full"
            placeholder="名前、紹介文、作者でさがす"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <p className="text-xs text-base-content/50">
            ほかの利用者が書いた設定です。相手は AI で、専門家ではありません。
          </p>
        </div>

        <section className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold">みんなのプロンプト</h2>
            <div role="tablist" className="tabs tabs-box tabs-xs">
              <button role="tab" className={`tab ${sort === "popular" ? "tab-active" : ""}`} onClick={() => setSort("popular")}>
                人気
              </button>
              <button role="tab" className={`tab ${sort === "new" ? "tab-active" : ""}`} onClick={() => setSort("new")}>
                新着
              </button>
            </div>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-8">
              <LoadingSpinner size="sm" />
            </div>
          ) : error ? (
            <p className="text-sm text-base-content/60 py-8 text-center">いまは読み込めませんでした。</p>
          ) : shared.length === 0 ? (
            <p className="text-sm text-base-content/40 py-8 text-center">
              {q ? "見つかりませんでした" : "まだ共有されたプロンプトはありません"}
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 items-stretch">
              {shared.map((listener) => (
                <button key={listener.id} type="button" className={CARD_CLASS} onClick={() => setOpenId(listener.id)}>
                  <ListenerAvatar src={listener.avatar ?? CUSTOM_LISTENER.avatar} size={384} className={CARD_IMAGE_CLASS} />
                  <span className="flex flex-col gap-1 p-3 flex-1">
                    <span className="text-sm font-bold truncate">{listener.name}</span>
                    <span className="text-xs text-base-content/60 line-clamp-2 break-all">{listener.description}</span>
                    <span className="mt-auto pt-1 flex items-center justify-between gap-2 text-[11px] text-base-content/50">
                      <span className="truncate">@{listener.authorHandle}</span>
                      <span className="shrink-0">{listener.importCount} 人が追加</span>
                    </span>
                    {listener.isHidden && <span className="text-[11px] text-warning">一覧から外れています</span>}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {open && (
        <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="shared-listener-title">
          <div className="modal-box shadow-soft glass-card-enhanced border border-base-content/10">
            <h3 id="shared-listener-title" className="font-bold text-base break-words">{open.name}</h3>
            <p className="text-xs text-base-content/50 break-all">
              @{open.authorHandle} ・ {open.importCount} 人が追加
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
                    className="btn btn-sm"
                    onClick={() =>
                      run(
                        async () => {
                          await listenerApi.importShared(open.id);
                          mutateGlobal(LISTENERS_KEY);
                        },
                        "じぶんのプロンプトに追加しました",
                        "追加できませんでした"
                      )
                    }
                    disabled={isBusy}
                  >
                    追加だけする
                  </button>
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={async () => {
                      setIsBusy(true);
                      try {
                        const { listener } = await listenerApi.importShared(open.id);
                        await mutateGlobal(LISTENERS_KEY);
                        talkWith(listener.id);
                      } catch (err) {
                        clientLogger.error("Shared listener import error:", err);
                        toast.error(err instanceof Error ? err.message : "追加できませんでした");
                        setIsBusy(false);
                      }
                    }}
                    disabled={isBusy}
                  >
                    追加して話す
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
