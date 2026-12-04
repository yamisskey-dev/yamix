"use client";

import { ListenerAvatar } from "@/components/ListenerAvatar";
import { useRef, useState } from "react";
import { ConfirmModal } from "@/components/Modal";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { useToastActions } from "@/components/Toast";
import { useListeners } from "@/hooks/useListeners";
import { listenerApi } from "@/lib/api-client";
import { clientLogger } from "@/lib/client-logger";
import { CUSTOM_LISTENER, PRESET_LISTENERS } from "@/lib/listeners";
import { SHARED_DESCRIPTION_MAX } from "@/lib/shared-listener";
import {
  CUSTOM_LISTENER_MAX_COUNT,
  CUSTOM_LISTENER_MAX_LENGTH,
  CUSTOM_LISTENER_NAME_MAX,
  type CustomListenerEntry,
  isAvatarImage,
} from "@/lib/custom-listener";

// アイコンの一辺（px）。端末でこの大きさに縮めてから保存する
const AVATAR_SIZE = 192;
const UNNAMED = "名前のないプロンプト";

/** 設定画面の「プロンプト」カード */
export function ListenerManager() {
  const toast = useToastActions();
  const { data, error, isLoading, mutate } = useListeners();
  const custom = data?.custom ?? [];
  const defaultId = data?.defaultListenerId ?? null;

  // 開いているタイル（運営のプロンプトか、自作のプロンプト）
  const [openId, setOpenId] = useState<string | null>(null);
  // 開いている自作のプロンプトの下書き（新規も含む）。保存するまでサーバーには送らない
  const [draft, setDraft] = useState<CustomListenerEntry | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const deleteModalRef = useRef<HTMLDialogElement>(null);
  const [shareTarget, setShareTarget] = useState<CustomListenerEntry | null>(null);
  const [shareDescription, setShareDescription] = useState("");
  const [isSharing, setIsSharing] = useState(false);

  const openPreset = PRESET_LISTENERS.find((l) => l.id === openId);
  const saved = draft ? custom.find((c) => c.id === draft.id) : undefined;
  // 共有されるのは保存済みの内容なので、書きかけのあいだは共有させない
  const isDirty =
    !!draft && (!saved || saved.name !== draft.name || saved.prompt !== draft.prompt || saved.avatar !== draft.avatar);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // 選んだ画像を端末で正方形に切り抜いて縮め、data URL にする（元の画像は送らない）
  const handleAvatarFile = async (file: File | undefined) => {
    if (!file || !draft) return;
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = AVATAR_SIZE;
      const side = Math.min(bitmap.width, bitmap.height);
      canvas
        .getContext("2d")!
        .drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
      bitmap.close();
      // WebP を書き出せないブラウザでは PNG になるので、そのときは JPEG にする
      let avatar = canvas.toDataURL("image/webp", 0.8);
      if (!avatar.startsWith("data:image/webp")) avatar = canvas.toDataURL("image/jpeg", 0.8);
      if (!isAvatarImage(avatar)) throw new Error("avatar too large");
      setDraft({ ...draft, avatar });
    } catch (err) {
      clientLogger.error("Failed to read avatar image:", err);
      toast.error("この画像は読み込めませんでした");
    }
  };

  const toggle = (id: string, entry: CustomListenerEntry | null) => {
    setOpenId(openId === id ? null : id);
    setDraft(openId === id ? null : entry);
  };

  const save = async (body: Parameters<typeof listenerApi.save>[0]) => {
    setIsSaving(true);
    try {
      await mutate(await listenerApi.save(body), { revalidate: false });
      return true;
    } catch (err) {
      clientLogger.error("Failed to save listeners:", err);
      toast.error(err instanceof Error ? err.message : "保存に失敗しました");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!draft) return;
    const next = saved ? custom.map((c) => (c.id === draft.id ? draft : c)) : [...custom, draft];
    if (await save({ custom: next })) toast.success("保存しました");
  };

  const handleDelete = async () => {
    if (!draft) return;
    if (await save({ custom: custom.filter((c) => c.id !== draft.id) })) {
      setOpenId(null);
      setDraft(null);
    }
  };

  const handleShare = async () => {
    if (!shareTarget) return;
    setIsSharing(true);
    try {
      await listenerApi.share(shareTarget.id, shareDescription.trim());
      toast.success("共有しました");
      setShareTarget(null);
    } catch (err) {
      clientLogger.error("Failed to share listener:", err);
      toast.error(err instanceof Error ? err.message : "共有できませんでした");
    } finally {
      setIsSharing(false);
    }
  };

  const tileClass = (id: string) =>
    `flex flex-col items-stretch gap-1.5 p-2 pb-3 h-full rounded-lg text-center transition-colors ${
      openId === id ? "bg-base-100 ring-2 ring-primary/50" : "bg-base-300 hover:bg-base-100"
    }`;
  const tile = (id: string, avatar: string, name: string, line: string, entry: CustomListenerEntry | null) => (
    <button key={id} type="button" className={tileClass(id)} onClick={() => toggle(id, entry)} aria-expanded={openId === id}>
      <ListenerAvatar src={avatar} className="w-full aspect-square rounded-lg shrink-0 bg-base-200" />
      <span className="flex items-center justify-center gap-1 w-full text-sm font-medium">
        <span className="truncate">{name}</span>
        {defaultId === id && <span className="badge badge-primary badge-xs shrink-0">既定</span>}
      </span>
      <span className="text-xs text-base-content/60 line-clamp-2 break-all">{line}</span>
    </button>
  );
  const defaultButton = (id: string) => (
    <button
      className="btn btn-sm btn-ghost"
      onClick={() => save({ defaultListenerId: defaultId === id ? null : id })}
      disabled={isSaving}
    >
      {defaultId === id ? "既定をやめる" : "既定にする"}
    </button>
  );

  return (
    <div className="card bg-base-200">
      <div className="card-body p-4">
        <h2 className="card-title text-base gap-2">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-primary">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
          </svg>
          プロンプト
        </h2>
        <p className="text-xs text-base-content/60">
          AI 相談で、AI の話し方や人柄を決める設定です。相談を始めるときに選べます。自分で作ったプロンプトは暗号化して保存され、応答のたびに AI に送られます。
        </p>

        {isLoading ? (
          <div className="flex justify-center py-4">
            <LoadingSpinner size="sm" />
          </div>
        ) : error ? (
          <p className="text-sm text-base-content/60 py-2">いまは読み込めませんでした。</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 items-stretch">
            {PRESET_LISTENERS.map((l) => tile(l.id, l.avatar, l.name, l.tagline, null))}
            {custom.map((c) => tile(c.id, c.avatar ?? CUSTOM_LISTENER.avatar, c.name || UNNAMED, c.prompt, c))}
            {draft && !saved && tile(draft.id, draft.avatar ?? CUSTOM_LISTENER.avatar, draft.name || "新しいプロンプト", draft.prompt, draft)}
            {custom.length < CUSTOM_LISTENER_MAX_COUNT && !(draft && !saved) && (
              <button
                type="button"
                className="flex flex-col items-center justify-center gap-1 p-3 h-full min-h-56 rounded-lg border border-dashed border-base-content/20 text-sm text-base-content/60 hover:bg-base-300 transition-colors"
                onClick={() => {
                  const entry = { id: `c_${crypto.randomUUID()}`, name: "", prompt: "" };
                  setOpenId(entry.id);
                  setDraft(entry);
                }}
              >
                <span className="text-2xl leading-none">＋</span>
                追加
                <span className="text-xs text-base-content/40">
                  {custom.length} / {CUSTOM_LISTENER_MAX_COUNT}
                </span>
              </button>
            )}
          </div>
        )}

        {/* 開いたタイルの中身 */}
        {openPreset && (
          <div className="p-3 bg-base-300 rounded-lg space-y-2">
            <p className="text-sm font-medium">{openPreset.name}</p>
            <p className="text-[13px]">{openPreset.profile}</p>
            <div className="flex justify-end">{defaultButton(openPreset.id)}</div>
          </div>
        )}
        {draft && (
          <div className="p-3 bg-base-300 rounded-lg space-y-2">
            <label className="flex items-center gap-3 text-sm">
              <span className="w-12 shrink-0 text-base-content/70">名前</span>
              <input
                className="input input-sm w-full"
                placeholder="例: ミケ"
                maxLength={CUSTOM_LISTENER_NAME_MAX}
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </label>
            <div className="flex items-center gap-3 text-sm">
              <span className="w-12 shrink-0 text-base-content/70">アイコン</span>
              <ListenerAvatar src={draft.avatar ?? CUSTOM_LISTENER.avatar} size={40} className="w-10 h-10 rounded-lg shrink-0 bg-base-200" />
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handleAvatarFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => avatarInputRef.current?.click()}>
                画像を選ぶ
              </button>
              {draft.avatar && (
                <button
                  type="button"
                  className="btn btn-sm btn-ghost text-base-content/60"
                  onClick={() => setDraft({ id: draft.id, name: draft.name, prompt: draft.prompt })}
                >
                  外す
                </button>
              )}
            </div>
            <textarea
              className="textarea w-full h-28 text-[13px]"
              aria-label="カスタムプロンプト"
              placeholder="例: 敬語で話してください / アドバイスより共感を重視して / 私は20代エンジニアです"
              maxLength={CUSTOM_LISTENER_MAX_LENGTH}
              value={draft.prompt}
              onChange={(e) => setDraft({ ...draft, prompt: e.target.value })}
            />
            <div className="flex flex-wrap justify-end items-center gap-1">
              <span className="text-xs text-base-content/40 mr-auto">
                {draft.prompt.length} / {CUSTOM_LISTENER_MAX_LENGTH}
              </span>
              {saved && (
                <>
                  <button
                    className="btn btn-sm btn-ghost text-error"
                    onClick={() => deleteModalRef.current?.showModal()}
                    disabled={isSaving}
                  >
                    削除
                  </button>
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => {
                      setShareDescription("");
                      setShareTarget(saved);
                    }}
                    disabled={isSaving || isDirty}
                    title={isDirty ? "先に保存してください" : undefined}
                  >
                    共有する
                  </button>
                  {defaultButton(saved.id)}
                </>
              )}
              <button className="btn btn-primary btn-sm" onClick={handleSaveDraft} disabled={isSaving || !isDirty}>
                {isSaving ? <LoadingSpinner size="xs" inline /> : "保存"}
              </button>
            </div>
          </div>
        )}

      </div>

      <ConfirmModal
        ref={deleteModalRef}
        title="プロンプトを削除"
        body={`「${saved?.name || UNNAMED}」を削除します。このプロンプトで話した相談は残りますが、これからの返事には設定が使われなくなります。\nこの操作は取り消せません。`}
        confirmText="削除する"
        cancelText="キャンセル"
        onConfirm={handleDelete}
        confirmButtonClass="btn-error"
      />

      {shareTarget && (
        <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="share-listener-title">
          <div className="modal-box shadow-soft glass-card-enhanced border border-base-content/10">
            <h3 id="share-listener-title" className="font-bold text-base">
              「{shareTarget.name || UNNAMED}」を共有する
            </h3>
            <p className="py-3 text-[13px]">
              いまの内容の写しが、ほかの利用者に公開されます。性的な内容や URL を含むものは共有できません。
            </p>
            <input
              className="input input-sm w-full"
              placeholder={`紹介文（${SHARED_DESCRIPTION_MAX} 字まで）`}
              aria-label="紹介文"
              maxLength={SHARED_DESCRIPTION_MAX}
              value={shareDescription}
              onChange={(e) => setShareDescription(e.target.value)}
            />
            <div className="modal-action gap-2">
              <button className="btn btn-sm btn-primary" onClick={handleShare} disabled={isSharing}>
                {isSharing ? "共有しています..." : "共有する"}
              </button>
              <button className="btn btn-sm" onClick={() => setShareTarget(null)} disabled={isSharing}>
                キャンセル
              </button>
            </div>
          </div>
          <div className="modal-backdrop backdrop-blur-medium bg-black/50" onClick={() => setShareTarget(null)} aria-hidden="true" />
        </div>
      )}
    </div>
  );
}
