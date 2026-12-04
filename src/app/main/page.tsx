"use client";

import { useState, useRef, useEffect, useMemo, useCallback, lazy, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import { localSessionStore } from "@/lib/local-session-store";
import { CrisisResources } from "@/components/CrisisResources";
import { HUMAN_CONSULT_ENABLED } from "@/lib/features";
import { ALL_LISTENERS, CUSTOM_LISTENER_ID } from "@/lib/listeners";
import { roomApi } from "@/lib/api-client";
import { useRooms } from "@/hooks/useRooms";
import { useToastActions } from "@/components/Toast";

const LoadingSpinner = lazy(() => import("@/components/LoadingSpinner").then(mod => ({ default: mod.LoadingSpinner })));

export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <HomeSwitch />
    </Suspense>
  );
}

// 既定は以前のホーム（相談フォーム）に聞き手の入口を足したもの。
// ?choose=1 と、人間相談を隠す構成では、聞き手を選ぶ画面を出す
function HomeSwitch() {
  const choosing = useSearchParams().get("choose") === "1";
  return HUMAN_CONSULT_ENABLED && !choosing ? <NewChatPage /> : <ListenerHome />;
}

/** 以前のホームに足す、聞き手の部屋への入口 */
function ListenerEntrance() {
  const router = useRouter();
  const toast = useToastActions();
  const { mutate } = useRooms();
  const [selectingId, setSelectingId] = useState<string | null>(null);

  const enterRoom = async (listenerId: string) => {
    setSelectingId(listenerId);
    try {
      const { sessionId } = await roomApi.selectListener(listenerId);
      mutate();
      router.push(`/main/chat/${sessionId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "部屋を開けませんでした");
      setSelectingId(null);
    }
  };

  return (
    <div className="mb-4 text-center">
      <p className="text-xs text-base-content/50 mb-2">聞き手と、続きから話す</p>
      <div className="flex justify-center gap-4">
        {ALL_LISTENERS.map((listener) => (
          <button
            key={listener.id}
            className="flex flex-col items-center gap-1 text-xs text-base-content/70 hover:text-primary transition-colors"
            onClick={() => enterRoom(listener.id)}
            disabled={selectingId !== null}
            title={listener.tagline}
          >
            <Image
              src={listener.avatar}
              alt=""
              width={48}
              height={48}
              className={`w-12 h-12 rounded-full bg-base-300 ${selectingId === listener.id ? "opacity-50" : ""}`}
            />
            {listener.name}
          </button>
        ))}
      </div>
    </div>
  );
}

/** 聞き手を選ぶ画面。選択済みならその部屋へ進む（?choose=1 で選択画面を出す） */
function ListenerHome() {
  const router = useRouter();
  const toast = useToastActions();
  const forceChoose = useSearchParams().get("choose") === "1";
  const { data, error, mutate } = useRooms();
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const enterRoom = useCallback(async (listenerId: string) => {
    setSelectingId(listenerId);
    try {
      const { sessionId } = await roomApi.selectListener(listenerId);
      mutate();
      router.replace(`/main/chat/${sessionId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "部屋を開けませんでした");
      setSelectingId(null);
      setFailed(true);
    }
  }, [mutate, router, toast]);

  // 選択済みなら続きの部屋へ
  const currentRoomId = data?.rooms.find((r) => r.listenerId === data.listenerId)?.id;
  const shouldEnter = !forceChoose && !!data?.listenerId;
  useEffect(() => {
    if (!shouldEnter || !data?.listenerId) return;
    if (currentRoomId) {
      router.replace(`/main/chat/${currentRoomId}`);
    } else {
      // 選んだ聞き手の部屋がない（消した等）ときは作り直す
      // eslint-disable-next-line react-hooks/set-state-in-effect
      enterRoom(data.listenerId);
    }
  }, [shouldEnter, currentRoomId, data?.listenerId, router, enterRoom]);

  if ((!data && !error) || (shouldEnter && !failed)) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <span className="loading loading-spinner loading-md text-base-content/40" />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-3 pb-20 window:pb-4">
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="px-1 pt-2">
          <h1 className="text-lg font-bold">誰に話す？</h1>
          <p className="text-sm text-base-content/60 mt-1">
            あとからいつでも変えられます。聞き手を変えても、前の部屋は残ります。
          </p>
        </div>

        {ALL_LISTENERS.map((listener) => (
          <div key={listener.id} className="card bg-base-200">
            <div className="card-body p-4 flex-row items-start gap-4">
              <Image
                src={listener.avatar}
                alt=""
                width={72}
                height={72}
                className="w-[72px] h-[72px] rounded-full shrink-0 bg-base-300"
              />
              <div className="flex-1 min-w-0">
                <h2 className="font-bold flex items-center gap-2">
                  {listener.name}
                  {data?.listenerId === listener.id && (
                    <span className="badge badge-sm badge-ghost font-normal">いま話している</span>
                  )}
                </h2>
                <p className="text-sm mt-1">「{listener.tagline}」</p>
                <p className="text-sm text-base-content/60 mt-1">{listener.profile}</p>
                {listener.id === CUSTOM_LISTENER_ID && (
                  <p className="text-xs text-base-content/50 mt-1">
                    名前や口調は「設定」の「うちの子を作る」で決めます。
                  </p>
                )}
                <div className="card-actions justify-end mt-2">
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => enterRoom(listener.id)}
                    disabled={selectingId !== null}
                  >
                    {selectingId === listener.id ? (
                      <span className="loading loading-spinner loading-xs" />
                    ) : (
                      `${listener.name}と話す`
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}

        <div className="card bg-base-200">
          <div className="card-body p-4 text-sm text-base-content/70 gap-1">
            <p>聞き手は AI です。専門家ではありません。</p>
            <p>話した内容は保存され、返事を作るために AI（LLM）に送られます。</p>
          </div>
        </div>

        <details className="text-center">
          <summary className="inline-block cursor-pointer text-xs text-base-content/50 hover:text-base-content/80">
            今すぐつらいとき
          </summary>
          <div className="mt-2 inline-block text-left rounded-lg bg-base-200 p-3">
            <CrisisResources />
          </div>
        </details>
      </div>
    </div>
  );
}

/** 人間相談を出しているときの、相談種別つきの入力フォーム */
function NewChatPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [inputValue, setInputValue] = useState("");
  const submittingRef = useRef<boolean>(false);
  const [consultType, setConsultType] = useState<"PRIVATE" | "PUBLIC" | "DIRECTED">("PRIVATE");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [allowAnonymousResponses, setAllowAnonymousResponses] = useState(true);
  const [targetUsers, setTargetUsers] = useState<{ handle: string; displayName: string | null; avatarUrl: string | null }[]>([]);
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [userSearchResults, setUserSearchResults] = useState<{ id: string; handle: string; displayName: string | null; avatarUrl: string | null }[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showUserSearch, setShowUserSearch] = useState(false);
  // 最近の宛先ユーザー（localStorage から遅延初期化）
  const [recentUsers, setRecentUsers] = useState<{ id: string; handle: string; displayName: string | null; avatarUrl: string | null }[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const stored = localStorage.getItem("recentTargetUsers");
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);


  // Save user to recent history
  const saveToRecentUsers = useCallback((user: { id?: string; handle: string; displayName: string | null; avatarUrl: string | null }) => {
    setRecentUsers((prev) => {
      const filtered = prev.filter((u) => u.handle !== user.handle);
      const newUser = { id: user.id || user.handle, handle: user.handle, displayName: user.displayName, avatarUrl: user.avatarUrl };
      const updated = [newUser, ...filtered].slice(0, 10); // Keep max 10
      try {
        localStorage.setItem("recentTargetUsers", JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  }, []);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
    }
  }, [inputValue]);

  // User search with debounce
  // 空クエリ時の結果クリアは入力側（onChange / addTargetUser）で行う
  useEffect(() => {
    if (!userSearchQuery || userSearchQuery.length < 1) {
      return;
    }

    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    searchTimeoutRef.current = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(`/api/users/search?q=${encodeURIComponent(userSearchQuery)}`);
        if (res.ok) {
          const data = await res.json();
          // Filter out already selected users
          const selectedHandles = new Set(targetUsers.map((u) => u.handle));
          setUserSearchResults(data.users.filter((u: { handle: string }) => !selectedHandles.has(u.handle)));
        }
      } catch {
        // ignore
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [userSearchQuery, targetUsers]);

  const addTargetUser = useCallback((user: { id?: string; handle: string; displayName: string | null; avatarUrl: string | null }) => {
    setTargetUsers((prev) => [...prev, user]);
    setUserSearchQuery("");
    setUserSearchResults([]);
    saveToRecentUsers(user);
  }, [saveToRecentUsers]);

  const removeTargetUser = useCallback((handle: string) => {
    setTargetUsers((prev) => {
      const updated = prev.filter((u) => u.handle !== handle);
      if (updated.length === 0) {
        setConsultType("PUBLIC");
        setShowUserSearch(false);
      }
      return updated;
    });
  }, []);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();

    if (!inputValue.trim() || isLoading || submittingRef.current) {
      return;
    }

    submittingRef.current = true;

    const messageContent = inputValue.trim();
    setInputValue("");
    setError(undefined);

    try {
      // Create local session immediately (local-first approach with IndexedDB)
      const localSession = await localSessionStore.create({
        consultType,
        initialMessage: messageContent,
        isAnonymous: consultType !== "PRIVATE" ? isAnonymous : false,
        targetUserIds: consultType === "DIRECTED" ? targetUsers.map((u) => u.handle) : undefined,
      });


      // Navigate immediately for instant UX (0ms latency!)
      router.push(`/main/chat/${localSession.id}`);

      // Reset state
      submittingRef.current = false;
    } catch (err) {
      setError(err instanceof Error ? err.message : "エラーが発生しました");
      setIsLoading(false);
      submittingRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputValue, isLoading, consultType, isAnonymous, allowAnonymousResponses, targetUsers, router]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e as unknown as React.FormEvent);
    }
  }, [handleSubmit]);

  // Input form component (memoized to prevent unnecessary re-renders)
  const inputForm = useMemo(() => (
    <>
      {/* Anonymous options + Target users - skeleton row (always same height) */}
      <div className={`flex items-center gap-1 mb-2 h-6 ${consultType === "PUBLIC" || consultType === "DIRECTED" ? "" : "invisible"}`}>
        <button
          type="button"
          className={`btn btn-xs gap-1 ${
            isAnonymous
              ? "btn-secondary btn-outline"
              : "btn-ghost opacity-60"
          }`}
          onClick={() => setIsAnonymous(!isAnonymous)}
          disabled={isLoading}
          aria-label="匿名で相談"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5">
            <path fillRule="evenodd" d="M10 2a8 8 0 100 16 8 8 0 000-16zM6 8.5a1.5 1.5 0 113 0 1.5 1.5 0 01-3 0zm5 0a1.5 1.5 0 113 0 1.5 1.5 0 01-3 0z" clipRule="evenodd" />
          </svg>
          <span className="text-xs">匿名</span>
        </button>
        <button
          type="button"
          className={`btn btn-xs gap-1 ${
            !allowAnonymousResponses
              ? "btn-warning btn-outline"
              : "btn-ghost opacity-60"
          }`}
          onClick={() => setAllowAnonymousResponses(!allowAnonymousResponses)}
          disabled={isLoading}
          aria-label={allowAnonymousResponses ? "匿名回答を許可中" : "匿名回答を拒否中"}
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5">
            <path d="M10 8a3 3 0 100-6 3 3 0 000 6zM3.465 14.493a1.23 1.23 0 00.41 1.412A9.957 9.957 0 0010 18c2.31 0 4.438-.784 6.131-2.1.43-.333.604-.903.408-1.41a7.002 7.002 0 00-13.074.003z" />
          </svg>
          <span className="text-xs">{allowAnonymousResponses ? "匿名回答OK" : "匿名NG"}</span>
        </button>

        {/* Target users button - only shows when DIRECTED is selected */}
        {consultType === "DIRECTED" && (
          <button
            type="button"
            className={`btn btn-xs gap-1 ${targetUsers.length > 0 ? "btn-accent" : "btn-ghost opacity-60"}`}
            onClick={() => setShowUserSearch(!showUserSearch)}
            disabled={isLoading}
            aria-label="指名先を選択"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5">
              <path d="M10 8a3 3 0 100-6 3 3 0 000 6zM3.465 14.493a1.23 1.23 0 00.41 1.412A9.957 9.957 0 0010 18c2.31 0 4.438-.784 6.131-2.1.43-.333.604-.903.408-1.41a7.002 7.002 0 00-13.074.003z" />
            </svg>
            <span className="text-xs">指名先{targetUsers.length > 0 ? ` (${targetUsers.length})` : ""}</span>
          </button>
        )}
      </div>

      {/* Input box */}
      <div className="bg-base-200/50 rounded-2xl border border-base-300/50">
        {/* Textarea */}
        <textarea
          ref={textareaRef}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder="相談してみましょう"
          className="w-full resize-none min-h-[5rem] px-4 pt-4 pb-2 bg-transparent border-0 outline-hidden focus:outline-hidden focus:ring-0 focus:border-0"
          rows={1}
          onKeyDown={handleKeyDown}
          disabled={isLoading}
        />

        {/* Footer with consult type buttons and submit */}
        <div className="flex items-center justify-between px-3 pb-3">
          {/* Left: Consult type buttons */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              className={`btn btn-xs gap-1 ${consultType === "PRIVATE" ? "btn-ghost border-base-content/20" : "btn-ghost opacity-50"}`}
              onClick={() => {
                setConsultType("PRIVATE");
                setIsAnonymous(false);
                setTargetUsers([]);
                setShowUserSearch(false);
              }}
              disabled={isLoading}
              aria-label="非公開相談"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5">
                <path fillRule="evenodd" d="M10 1a4.5 4.5 0 00-4.5 4.5V9H5a2 2 0 00-2 2v6a2 2 0 002 2h10a2 2 0 002-2v-6a2 2 0 00-2-2h-.5V5.5A4.5 4.5 0 0010 1zm3 8V5.5a3 3 0 10-6 0V9h6z" clipRule="evenodd" />
              </svg>
              <span className="text-xs">非公開</span>
            </button>

            <button
              type="button"
              className={`btn btn-xs gap-1 ${consultType === "PUBLIC" ? "btn-primary btn-outline" : "btn-ghost opacity-50"}`}
              onClick={() => {
                setConsultType("PUBLIC");
                setTargetUsers([]);
                setShowUserSearch(false);
              }}
              disabled={isLoading}
              aria-label="公開相談"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5">
                <path d="M10 18a8 8 0 100-16 8 8 0 000 16zM4.332 8.027a6.012 6.012 0 011.912-2.706C6.512 5.73 6.974 6 7.5 6A1.5 1.5 0 019 7.5V8a2 2 0 004 0 2 2 0 011.523-1.943A5.977 5.977 0 0116 10c0 .34-.028.675-.083 1H15a2 2 0 00-2 2v2.197A5.973 5.973 0 0110 16v-2a2 2 0 00-2-2 2 2 0 01-2-2 2 2 0 00-1.668-1.973z" />
              </svg>
              <span className="text-xs">公開</span>
            </button>

            {/* DIRECTED button */}
            <button
              type="button"
              className={`btn btn-xs gap-1 ${consultType === "DIRECTED" ? "btn-accent btn-outline" : "btn-ghost opacity-50"}`}
              onClick={() => {
                if (consultType !== "DIRECTED") {
                  setConsultType("DIRECTED");
                }
              }}
              disabled={isLoading}
              aria-label="指名相談"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5">
                <path d="M3 4a2 2 0 012-2h10a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V4zm2.5 1a.5.5 0 00-.5.5v1.077l4.146 2.907a1.5 1.5 0 001.708 0L15 6.577V5.5a.5.5 0 00-.5-.5h-9zM15 8.077l-3.854 2.7a2.5 2.5 0 01-2.848-.056L4.5 8.077V13.5a.5.5 0 00.5.5h9.5a.5.5 0 00.5-.5V8.077z" />
              </svg>
              <span className="text-xs">指名</span>
            </button>

            {/* User search popup - Misskey style */}
            {showUserSearch && (
                <>
                  {/* Backdrop */}
                  <div
                    className="fixed inset-0 bg-black/30 backdrop-blur-sm z-30"
                    onClick={() => setShowUserSearch(false)}
                  />
                  <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[90vw] max-w-md bg-base-100 border border-base-300 rounded-2xl shadow-2xl z-40">
                  {/* Header */}
                  <div className="flex items-center justify-between px-4 py-3 border-b border-base-300">
                    <span className="font-medium">指名先を選択</span>
                    <button
                      type="button"
                      onClick={() => setShowUserSearch(false)}
                      className="btn btn-ghost btn-xs btn-circle"
                    >
                      ×
                    </button>
                  </div>

                  <div className="p-4">
                    {/* Selected users */}
                    {targetUsers.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-4">
                        {targetUsers.map((user) => (
                          <span
                            key={user.handle}
                            className="badge badge-accent gap-1 py-2"
                          >
                            {user.handle}
                            <button
                              type="button"
                              onClick={() => removeTargetUser(user.handle)}
                              className="hover:text-error ml-0.5"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Search input */}
                    <input
                      type="text"
                      value={userSearchQuery}
                      onChange={(e) => {
                        setUserSearchQuery(e.target.value);
                        if (!e.target.value) setUserSearchResults([]);
                      }}
                      placeholder="@username@server.example"
                      className="w-full bg-base-200 rounded-lg px-3 py-2 text-sm border-0 outline-hidden focus:ring-2 focus:ring-primary/50"
                      autoFocus
                    />
                    <p className="text-xs text-base-content/40 mt-1.5 px-1">
                      例: @admin@yami.ski
                    </p>
                  </div>

                  {/* Search results */}
                  <div className="border-t border-base-300 max-h-64 overflow-y-auto">
                    {isSearching && (
                      <div className="flex items-center justify-center gap-2 py-6 text-base-content/50">
                        <span className="loading loading-spinner loading-sm" />
                        <span className="text-sm">検索中...</span>
                      </div>
                    )}
                    {!isSearching && userSearchResults.length > 0 && (
                      <ul className="py-2">
                        {userSearchResults.map((user) => (
                          <li key={user.id}>
                            <button
                              type="button"
                              className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-base-200 transition-colors"
                              onClick={() => addTargetUser(user)}
                            >
                              {user.avatarUrl ? (
                                <img src={user.avatarUrl} alt="" className="w-11 h-11 rounded-full shrink-0" />
                              ) : (
                                <div className="w-11 h-11 rounded-full bg-base-300 shrink-0" />
                              )}
                              <div className="flex flex-col items-start min-w-0 flex-1">
                                <span className="font-medium truncate w-full text-left">
                                  {user.displayName || user.handle}
                                </span>
                                <span className="text-sm text-base-content/60 truncate w-full text-left">
                                  {user.handle}
                                </span>
                              </div>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {!isSearching && userSearchQuery && userSearchResults.length === 0 && (
                      <div className="py-6 text-center text-base-content/50 text-sm">
                        該当するユーザーが見つかりません
                      </div>
                    )}
                    {/* Show recent users when no search query */}
                    {!isSearching && !userSearchQuery && (() => {
                      const availableRecentUsers = recentUsers.filter(
                        (u) => !targetUsers.some((t) => t.handle === u.handle)
                      );
                      if (availableRecentUsers.length > 0) {
                        return (
                          <>
                            <div className="px-4 py-2 text-xs text-base-content/50">
                              最近のユーザー
                            </div>
                            <ul className="py-2">
                              {availableRecentUsers.map((user) => (
                                <li key={user.id}>
                                  <button
                                    type="button"
                                    className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-base-200 transition-colors"
                                    onClick={() => addTargetUser(user)}
                                  >
                                    {user.avatarUrl ? (
                                      <img src={user.avatarUrl} alt="" className="w-11 h-11 rounded-full shrink-0" />
                                    ) : (
                                      <div className="w-11 h-11 rounded-full bg-base-300 shrink-0" />
                                    )}
                                    <div className="flex flex-col items-start min-w-0 flex-1">
                                      <span className="font-medium truncate w-full text-left">
                                        {user.displayName || user.handle}
                                      </span>
                                      <span className="text-sm text-base-content/60 truncate w-full text-left">
                                        {user.handle}
                                      </span>
                                    </div>
                                  </button>
                                </li>
                              ))}
                            </ul>
                          </>
                        );
                      }
                      return (
                        <div className="py-6 text-center text-sm text-base-content/40">
                          {targetUsers.length === 0
                            ? "指名なしで投稿すると自分専用になります"
                            : "ユーザー名を入力して検索"}
                        </div>
                      );
                    })()}
                  </div>
                </div>
                </>
              )}
          </div>

          {/* Right: Submit button */}
          <button
            onClick={handleSubmit}
            className="btn btn-primary btn-circle btn-sm"
            disabled={isLoading || !inputValue.trim()}
            aria-label="送信"
          >
            {isLoading ? (
              <Suspense fallback={<span className="loading loading-spinner loading-xs" />}>
                <LoadingSpinner size="xs" inline />
              </Suspense>
            ) : (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="currentColor"
                className="w-4 h-4"
              >
                <path d="M3.478 2.405a.75.75 0 00-.926.94l2.432 7.905H13.5a.75.75 0 010 1.5H4.984l-2.432 7.905a.75.75 0 00.926.94 60.519 60.519 0 0018.445-8.986.75.75 0 000-1.218A60.517 60.517 0 003.478 2.405z" />
              </svg>
            )}
          </button>
        </div>
      </div>

      <p className="hidden xl:block text-xs text-center text-base-content/40 mt-2">
        Shift + Enter で改行
      </p>
    </>
  ), [
    inputValue,
    isLoading,
    consultType,
    isAnonymous,
    allowAnonymousResponses,
    targetUsers,
    showUserSearch,
    userSearchQuery,
    userSearchResults,
    isSearching,
    recentUsers,
    handleSubmit,
    handleKeyDown,
    addTargetUser,
    removeTargetUser
  ]);

  const crisisLink = (
    <details className="mt-3 text-center">
      <summary className="inline-block cursor-pointer text-xs text-base-content/50 hover:text-base-content/80">
        今すぐつらいとき
      </summary>
      <div className="mt-2 inline-block text-left rounded-lg bg-base-200 p-3">
        <CrisisResources />
      </div>
    </details>
  );

  return (
    <div className="flex-1 flex flex-col h-full">
      {/* Desktop: centered layout like ChatGPT/Claude */}
      <div className="hidden xl:flex flex-1 flex-col items-center justify-center p-4">
        <div className="w-full max-w-2xl">
          <p className="text-base-content/50 text-lg text-center mb-6">
            今日はどうしましたか？
          </p>
          <ListenerEntrance />
          {inputForm}
          {crisisLink}
          {error && (
            <div className="alert alert-error text-sm mt-4" role="alert" aria-live="polite">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span>{error}</span>
            </div>
          )}
        </div>
      </div>

      {/* Mobile: greeting at center, input at bottom for easier tapping */}
      <div className="xl:hidden flex-1 flex flex-col">
        <div className="flex-1 flex flex-col items-center justify-center p-4">
          <p className="text-base-content/50 text-lg text-center">
            今日はどうしましたか？
          </p>
          <div className="mt-6">
            <ListenerEntrance />
          </div>
        </div>
        <div className="p-4 pt-0">
          <div className="max-w-2xl mx-auto">
            {inputForm}
            {crisisLink}
            {error && (
              <div className="alert alert-error text-sm mt-4" role="alert" aria-live="polite">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <span>{error}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
