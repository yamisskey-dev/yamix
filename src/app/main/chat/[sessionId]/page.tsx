"use client";

import { takePendingFirstMessage } from "@/lib/pending-first-message";
import { useState, useRef, useEffect, use, lazy, Suspense } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import useSWR from "swr";
import { ChatBubble, CrisisAlert } from "@/components/ChatBubble";
import { CrisisResources } from "@/components/CrisisResources";
import { MemoryModal } from "@/components/MemoryModal";
import { ShareImageModal } from "@/components/ShareImageModal";
import { localSessionStore } from "@/lib/local-session-store";
import { chatApi, userApi, messageApi, roomApi, api } from "@/lib/api-client";
import { HUMAN_CONSULT_ENABLED } from "@/lib/features";
import { getListener, pickGreeting } from "@/lib/listeners";
import { formatRefillTime, jstHour } from "@/lib/genki-display";
import { clientLogger } from "@/lib/client-logger";
import { useToastActions } from "@/components/Toast";
import type { ChatSessionWithMessages } from "@/types";
import { messageQueue } from "@/lib/message-queue";
import { snoozeCrisisAlert, isCrisisAlertSnoozed } from "@/lib/crisis-resources";
import { indexedDB } from "@/lib/indexed-db";
import { hasMentionYamii } from "@/lib/constants";
import {
  fetcher,
  checkCrisisAlert,
  transformMessage,
  type LocalMessage,
  type SessionInfo,
} from "./chat-types";
import { handleSSEResponse } from "./sse-response";
import { usePollingMessages } from "./use-polling-messages";
import { useSessionDataSync } from "./use-session-data-sync";
import { useLocalSessionSync } from "./use-local-session-sync";
import { useInitialMessageSend } from "./use-initial-message-send";
import { ChatHeader } from "./ChatHeader";
import { ChatInput } from "./ChatInput";
import { ChatSkeleton } from "./ChatSkeleton";

// 動的インポートで初期ロードを高速化
const ConfirmModal = lazy(() => import("@/components/Modal").then(mod => ({ default: mod.ConfirmModal })));

interface PageProps {
  params: Promise<{ sessionId: string }>;
}

export default function ChatSessionPage({ params }: PageProps) {
  const { sessionId } = use(params);
  const router = useRouter();
  const toast = useToastActions();

  // Check if this is a local session (local-first approach)
  const isLocalSession = sessionId.startsWith('local-');
  const localSession = isLocalSession ? localSessionStore.get(sessionId) : null;

  // SWR for session data fetching (skip for local sessions)
  const { data: sessionData, isLoading: isFetching, mutate: mutateSession } = useSWR<ChatSessionWithMessages>(
    isLocalSession ? null : `/api/chat/sessions/${sessionId}`,
    fetcher,
    {
      dedupingInterval: 2000, // Prevent duplicate requests within 2 seconds
      revalidateOnFocus: false, // Don't refetch on window focus
      revalidateOnReconnect: true, // Refetch on reconnect
      revalidateIfStale: false, // Don't auto-revalidate stale data (polling handles updates)
      shouldRetryOnError: (error: Error) => {
        // Don't retry on 404
        return error.message !== 'NOT_FOUND';
      },
      onError: (err: Error) => {
        if (err.message === 'NOT_FOUND') {
          router.replace("/main");
        }
      }
    }
  );

  // SWR for current user
  const { data: currentUser } = useSWR<{ id: string; handle: string; displayName: string | null; avatarUrl: string | null } | null>(
    '/api/auth/me',
    fetcher,
    {
      dedupingInterval: 60000, // Cache for 1 minute
      revalidateOnFocus: false
    }
  );

  // Initialize messages with pending initial message if available (avoids race condition)
  const [messages, setMessages] = useState<LocalMessage[]>(() => {
    if (typeof window === 'undefined') return [];

    // Helper to map local session messages to LocalMessage format
    const mapMessages = (localSession: ReturnType<typeof localSessionStore.get>) => {
      if (!localSession || localSession.messages.length === 0) return null;
      return localSession.messages.map(m => ({
        id: m.id,
        role: m.role as "user" | "assistant",
        content: typeof m.content === 'string' ? m.content : '[暗号化メッセージ]',
        timestamp: m.timestamp,
      }));
    };

    // Case 1: If sessionId is a local ID, get directly from store
    if (sessionId.startsWith('local-')) {
      const localSession = localSessionStore.get(sessionId);
      const mapped = mapMessages(localSession);
      if (mapped) return mapped;
    }

    // Case 2: Check for pending initial message (for server IDs after sync)
    const pendingLocalId = sessionStorage.getItem(`pendingInitialMessage-${sessionId}`);
    if (pendingLocalId) {
      const localSession = localSessionStore.get(pendingLocalId);
      const mapped = mapMessages(localSession);
      if (mapped) return mapped;
    }

    return [];
  });

  const [isLoading, setIsLoading] = useState(false);
  const [expectingAIResponse, setExpectingAIResponse] = useState(false);
  // 初回メッセージフローではローカル→サーバーセッションへの遷移で再マウントされるため、
  // 遷移前に sessionStorage に退避された危機アラート表示フラグを引き継ぐ
  const [showCrisisAlert, setShowCrisisAlert] = useState(() => {
    if (typeof window === "undefined") return false;
    return sessionStorage.getItem(`showCrisisAlert-${sessionId}`) === "1";
  });

  // 引き継いだフラグは一度表示したら消す
  useEffect(() => {
    sessionStorage.removeItem(`showCrisisAlert-${sessionId}`);
  }, [sessionId]);
  const [error, setError] = useState<string>();
  // ランディングで書いた 1 通があれば、入力欄に引き継ぐ（送るのは本人）
  const [inputValue, setInputValue] = useState(() =>
    typeof window === "undefined" ? "" : takePendingFirstMessage() ?? ""
  );
  const [isAnonymousResponse, setIsAnonymousResponse] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const deleteModalRef = useRef<HTMLDialogElement>(null);
  const blockModalRef = useRef<HTMLDialogElement>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [blockTargetId, setBlockTargetId] = useState<string | null>(null);
  const [isBlocking, setIsBlocking] = useState(false);
  const [sessionInfo, setSessionInfo] = useState<SessionInfo | null>(null);
  const [sentGasMessageIds, setSentGasMessageIds] = useState<Set<string>>(new Set());

  // 聞き手の部屋（本人の PRIVATE セッションで listenerId があるとき）
  const listener =
    sessionInfo?.isOwner && sessionInfo.consultType === "PRIVATE"
      ? getListener(sessionInfo.listenerId)
      : undefined;
  const aiAvatar = listener ? { src: listener.avatar, name: listener.name } : undefined;
  // 人間相談を隠す構成のときだけ、聞き手のいない PRIVATE は読むだけにする
  const isReadOnly =
    !HUMAN_CONSULT_ENABLED &&
    !isLocalSession &&
    sessionInfo?.consultType === "PRIVATE" &&
    !sessionInfo.listenerId;

  // 今日のげんき（取れないときはゲージを出さない）
  const { data: genki, mutate: mutateGenki } = useSWR(
    listener ? "/api/genki" : null,
    async () => {
      const status = await roomApi.getGenki();
      return { ...status, refillLabel: formatRefillTime(status.nextRefillAt, new Date()) };
    },
    { revalidateOnFocus: false, shouldRetryOnError: false }
  );
  // げんき切れ（402）を受けたときの、回復時刻の表示
  const [outOfGenkiLabel, setOutOfGenkiLabel] = useState<string | null>(null);
  const refillLabel = outOfGenkiLabel ?? (genki?.remaining === 0 ? genki.refillLabel : null);

  const [isRoomBusy, setIsRoomBusy] = useState(false);
  const [showMemory, setShowMemory] = useState(false);
  // 部屋を開いたときの挨拶（固定文から選ぶ。保存しない）
  const [greetingSeed] = useState(() => ({ hour: jstHour(new Date()), random: Math.random() }));

  // 画像にする対象（紹介カード、または最後のやりとり）
  const [shareImage, setShareImage] = useState<{ quote: string; ownText?: string } | null>(null);
  const lastExchange = (() => {
    const isPlain = (m: LocalMessage) => !m.kind || m.kind === "NORMAL";
    const replyIndex = messages.findLastIndex((m) => m.role === "assistant" && isPlain(m) && !m.isCrisis);
    if (replyIndex < 0) return null;
    const own = messages.slice(0, replyIndex).findLast((m) => m.role === "user" && isPlain(m));
    return { quote: messages[replyIndex].content, ownText: own?.content ?? "" };
  })();

  // 「まとめて」「区切る」: 返ったメッセージを一覧に足す
  const addRoomMessage = async (kind: "summary" | "divider") => {
    setIsRoomBusy(true);
    try {
      const { message } = await (kind === "summary"
        ? roomApi.summarize(sessionId)
        : roomApi.addDivider(sessionId));
      setMessages((prev) => [
        ...prev,
        {
          id: message.id,
          role: "assistant",
          content: message.content,
          timestamp: new Date(message.createdAt),
          kind: message.kind,
        },
      ]);
    } catch (error) {
      clientLogger.error("Room message error:", error);
      // 上限（429）などは不調ではないので、error 色にしない
      toast.info(
        error instanceof Error
          ? error.message
          : kind === "summary" ? "いまはまとめられませんでした" : "区切りを入れられませんでした"
      );
    } finally {
      setIsRoomBusy(false);
    }
  };

  // Track server session ID for local sessions (triggers initial message send)
  const [pendingServerSessionId, setPendingServerSessionId] = useState<string | null>(() => {
    // Initialize from sessionStorage if available
    if (typeof window !== 'undefined' && sessionId.startsWith('local-')) {
      return sessionStorage.getItem(`pendingServerSession-${sessionId}`);
    }
    return null;
  });

  const anonymousUserMapRef = useRef<Map<string, string>>(new Map());

  // 古いメッセージの読み込み（最初は最新の分だけ届く）
  const [olderState, setOlderState] = useState<{ loading: boolean; hasMore: boolean | null }>({
    loading: false,
    hasMore: null,
  });
  const hasOlderMessages = olderState.hasMore ?? sessionData?.hasMoreMessages ?? false;

  const loadOlderMessages = async () => {
    const oldest = messages[0];
    if (!oldest || !sessionData || !currentUser || olderState.loading) return;
    setOlderState((s) => ({ ...s, loading: true }));
    try {
      const res = await fetch(
        `/api/chat/sessions/${sessionId}?before=${encodeURIComponent(oldest.id)}`
      );
      if (!res.ok) throw new Error("古いメッセージを読み込めませんでした");
      const older: ChatSessionWithMessages = await res.json();
      const isOwner = sessionData.userId === currentUser.id;
      setMessages((prev) => [
        ...older.messages.map((m) =>
          transformMessage(m, isOwner, currentUser.id, sessionData.isAnonymous, sessionData.user, anonymousUserMapRef.current)
        ),
        ...prev,
      ]);
      setOlderState({ loading: false, hasMore: older.hasMoreMessages ?? false });
    } catch (error) {
      clientLogger.error("Load older messages error:", error);
      toast.error(error instanceof Error ? error.message : "古いメッセージを読み込めませんでした");
      setOlderState((s) => ({ ...s, loading: false }));
    }
  };

  // Track when streaming just completed to prevent SWR overwrite
  const streamingJustCompletedRef = useRef(false);

  // Handle local session (local-first approach)
  useLocalSessionSync({
    isLocalSession,
    localSession,
    currentUser,
    pendingServerSessionId,
    setPendingServerSessionId,
    setSessionInfo,
    setMessages,
  });

  // Process session data from SWR
  useSessionDataSync({
    sessionData,
    currentUser,
    isLoading,
    anonymousUserMapRef,
    streamingJustCompletedRef,
    setSessionInfo,
    setMessages,
  });

  // Send pending initial message after sync completes (optimistic UI approach)
  useInitialMessageSend({
    sessionId,
    pendingServerSessionId,
    currentUser,
    setMessages,
    setIsLoading,
    setSessionInfo,
    setShowCrisisAlert,
    setError,
    streamingJustCompletedRef,
  });

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading, refillLabel]);

  // Poll for new messages with adaptive backoff
  usePollingMessages({
    sessionId,
    sessionInfo,
    messages,
    setMessages,
    anonymousUserMapRef,
  });

  // Online/Offline event handling for message queue
  useEffect(() => {
    const handleOnline = async () => {
      clientLogger.info("Online - processing message queue");
      toast.showToast("オンラインに復帰しました。未送信メッセージを送信中...", "info");

      try {
        await messageQueue.processQueue();

        // Reload messages after queue is processed
        if (!isLocalSession) {
          mutateSession();
        }
      } catch (err) {
        clientLogger.error("Failed to process queue:", err);
      }
    };

    const handleOffline = () => {
      clientLogger.info("Offline - messages will be queued");
      toast.showToast("オフラインです。メッセージはキューに保存されます", "warning");
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, isLocalSession]);

  const openBlockModal = (userId: string) => {
    setBlockTargetId(userId);
    blockModalRef.current?.showModal();
  };

  const handleBlock = async () => {
    if (!blockTargetId) return;
    setIsBlocking(true);

    try {
      await userApi.blockUser(blockTargetId);
      toast.success("ユーザーをブロックしました");
      window.location.reload();
    } catch (error) {
      clientLogger.error("Block error:", error);
      toast.error(error instanceof Error ? error.message : "ブロックに失敗しました");
    } finally {
      setIsBlocking(false);
      setBlockTargetId(null);
    }
  };

  const handleSendGas = async (messageId: string) => {
    try {
      const data = await messageApi.sendGas(messageId);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, gasAmount: data.gasAmount } : m
        )
      );
      // 送信済みメッセージIDを記録
      setSentGasMessageIds((prev) => new Set(prev).add(messageId));
      toast.success("💜を送りました（3 YAMI）");
    } catch (error) {
      clientLogger.error("Send gas error:", error);
      toast.error(error instanceof Error ? error.message : "💜の送信に失敗しました");
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await chatApi.deleteSession(sessionId);
      window.dispatchEvent(new CustomEvent("chatSessionDeleted", { detail: { sessionId } }));
      router.push("/main");
    } catch (error) {
      clientLogger.error("Delete session error:", error);
      toast.error(error instanceof Error ? error.message : "削除に失敗しました");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isLoading || !sessionInfo) return;

    // ローカルセッション同期中は送信を無効化（403エラー防止）
    if (isLocalSession && localSession && !localSession.synced) {
      toast.showToast("サーバーと同期中です。少々お待ちください", "info");
      return;
    }

    const { isOwner } = sessionInfo;
    const canRespond = sessionInfo.consultType === "PUBLIC" || sessionInfo.consultType === "DIRECTED";

    if (isOwner) {
      const messageContent = inputValue.trim();
      const userMessage: LocalMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: messageContent,
        timestamp: new Date(),
      };

      // AI応答が期待されるかどうかを判定
      const willGetAIResponse = sessionInfo.consultType === "PRIVATE" ||
        hasMentionYamii(messageContent);

      // 楽観的更新: ローカルストアを使用して統一的に処理
      setMessages((prev) => [...prev, userMessage]);
      setInputValue("");
      setIsLoading(true);
      setExpectingAIResponse(willGetAIResponse);
      setError(undefined);

      // ローカルストアに追加（IndexedDB永続化 + リアクティブ更新）
      await localSessionStore.addMessage(sessionId, {
        ...userMessage,
        synced: false,
      });

      try {
        const res = await fetch(`/api/chat/sessions/${sessionId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: userMessage.content }),
        });

        if (!res.ok) {
          const data = await res.json();
          if (data.outOfGenki) {
            // げんき切れ: この発話は保存されていない。入力欄に戻し、窓口の面を出す
            setMessages((prev) => prev.filter((m) => m.id !== userMessage.id));
            setInputValue(messageContent);
            setOutOfGenkiLabel(formatRefillTime(data.nextRefillAt, new Date()));
            setIsLoading(false);
            mutateGenki();
            return;
          }
          // AI が止まっているあいだも、窓口だけは静的に出す
          if (data.llmUnavailable) setShowCrisisAlert(true);
          throw new Error(data.error || "メッセージの送信に失敗しました");
        }

        await handleSSEResponse(res, userMessage.id, {
          setMessages,
          setIsLoading,
          setSessionInfo,
          setShowCrisisAlert,
          showToast: toast.showToast,
          // ストリーミング表示が始まったらタイピングインジケーターを消す
          onStreamStart: () => setExpectingAIResponse(false),
          onStreamComplete: () => {
            streamingJustCompletedRef.current = true;
          },
        });

        // 同期完了をマーク（統一的な処理）
        await localSessionStore.updateMessage(sessionId, userMessage.id, {
          synced: true,
        });
        setOutOfGenkiLabel(null);
        // げんきを使い切ったら、聞き手が今日のまとめを出して閉じる
        const genkiAfter = await mutateGenki();
        if (genkiAfter?.remaining === 0) {
          void addRoomMessage("summary");
        }
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : "エラーが発生しました";
        setError(errorMessage);
        setIsLoading(false);

        // ネットワークエラーの場合のみオフラインキューに追加
        // TypeError は fetch のネットワーク接続失敗を示す
        const isNetworkError = err instanceof TypeError || !navigator.onLine;

        if (isNetworkError) {
          // ネットワークエラー: オフラインキューに追加
          try {
            await messageQueue.enqueue({
              id: userMessage.id,
              role: userMessage.role,
              content: userMessage.content,
              timestamp: userMessage.timestamp,
              sessionId: sessionId,
            });

            toast.showToast("オフラインです。オンライン復帰時に自動送信します", "info");
          } catch (queueErr) {
            clientLogger.error("Failed to enqueue message:", queueErr);
          }
        } else {
          // APIエラー（YAMIトークン不足、認証エラー等）: エラーメッセージを表示
          toast.showToast(errorMessage, "error");
        }
      }
    } else if (canRespond) {
      const responseContent = inputValue.trim();

      // Optimistic UI: Show response immediately
      const optimisticId = `optimistic-${Date.now()}`;
      const optimisticResponse: LocalMessage = {
        id: optimisticId,
        role: "user",
        content: responseContent,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, optimisticResponse]);
      setInputValue("");
      setIsLoading(true);
      setExpectingAIResponse(false); // 回答者は自分のメッセージを追加するだけなのでAI応答は期待しない
      setError(undefined);

      // ローカルストアに追加（統一的な処理）
      await localSessionStore.addMessage(sessionId, {
        ...optimisticResponse,
        synced: false,
        responderId: currentUser?.id,
      });

      try {
        const data = await api.post<{
          message: { id: string; content: string };
          isAIResponse?: boolean;
          isCrisis?: boolean;
          userMessage?: { id: string };
          reward?: number;
          rewardCapped?: boolean;
        }>(`/api/chat/sessions/${sessionId}/respond`, {
          content: responseContent,
          isAnonymous: isAnonymousResponse,
        });

        // Replace optimistic message with real one(s)
        if (data.isAIResponse) {
          if (checkCrisisAlert(data.isCrisis)) {
            setShowCrisisAlert(true);
          }

          const userMsg: LocalMessage = {
            id: data.userMessage!.id,
            role: "user",
            content: responseContent,
            timestamp: new Date(),
          };
          const aiMessage: LocalMessage = {
            id: data.message.id,
            role: "assistant",
            content: data.message.content,
            timestamp: new Date(),
            responder: null,
          };
          // Remove optimistic message and add real messages
          setMessages((prev) => [...prev.filter(m => !m.id.startsWith('optimistic-')), userMsg, aiMessage]);

          // Update IndexedDB: remove optimistic, add synced messages
          try {
            const db = await indexedDB.init();
            const tx = db.transaction('messages', 'readwrite');
            const store = tx.objectStore('messages');

            // Delete optimistic message
            await new Promise<void>((resolve, reject) => {
              const deleteReq = store.delete(optimisticId);
              deleteReq.onsuccess = () => resolve();
              deleteReq.onerror = () => reject(deleteReq.error);
            });

            // Save real messages as synced
            await indexedDB.saveMessage({
              id: userMsg.id,
              role: userMsg.role,
              content: userMsg.content,
              timestamp: userMsg.timestamp,
              sessionId: sessionId,
              synced: true,
            });
            await indexedDB.saveMessage({
              id: aiMessage.id,
              role: aiMessage.role,
              content: aiMessage.content,
              timestamp: aiMessage.timestamp,
              sessionId: sessionId,
              synced: true,
            });
          } catch (err) {
            clientLogger.error("Failed to update IndexedDB after AI response:", err);
          }
        } else {
          const responseMessage: LocalMessage = {
            id: data.message.id,
            role: "user",
            content: responseContent,
            timestamp: new Date(),
          };
          // Remove optimistic message and add real message
          setMessages((prev) => [...prev.filter(m => !m.id.startsWith('optimistic-')), responseMessage]);

          // Update IndexedDB: remove optimistic, add synced message
          try {
            const db = await indexedDB.init();
            const tx = db.transaction('messages', 'readwrite');
            const store = tx.objectStore('messages');

            // Delete optimistic message
            await new Promise<void>((resolve, reject) => {
              const deleteReq = store.delete(optimisticId);
              deleteReq.onsuccess = () => resolve();
              deleteReq.onerror = () => reject(deleteReq.error);
            });

            // Save real message as synced
            await indexedDB.saveMessage({
              id: responseMessage.id,
              role: responseMessage.role,
              content: responseMessage.content,
              timestamp: responseMessage.timestamp,
              sessionId: sessionId,
              synced: true,
            });
          } catch (err) {
            clientLogger.error("Failed to update IndexedDB after response:", err);
          }

          if (data.reward && data.reward > 0) {
            clientLogger.info(`+${data.reward} YAMI を獲得しました！`);
          }
        }
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : "エラーが発生しました";
        setError(errorMessage);

        // ネットワークエラーの場合のみオフラインキューに追加
        const isNetworkError = err instanceof TypeError || !navigator.onLine;

        if (isNetworkError) {
          // ネットワークエラー: オフラインキューに追加（楽観的UIを維持）
          try {
            await messageQueue.enqueue({
              id: optimisticId,
              role: "assistant",
              content: responseContent,
              timestamp: optimisticResponse.timestamp,
              sessionId: sessionId,
              responderId: currentUser?.id,
              isAnonymous: isAnonymousResponse,
            });

            toast.showToast("オフラインです。オンライン復帰時に自動送信します", "info");
          } catch (queueErr) {
            // If queueing also fails, remove the optimistic message
            setMessages((prev) => prev.filter(m => !m.id.startsWith('optimistic-')));
            clientLogger.error("Failed to enqueue response:", queueErr);
          }
        } else {
          // APIエラー: 楽観的UIを削除してエラーメッセージを表示
          setMessages((prev) => prev.filter(m => !m.id.startsWith('optimistic-')));
          toast.showToast(errorMessage, "error");
        }
      } finally {
        setIsLoading(false);
      }
    }
  };

  if (isFetching) {
    return <ChatSkeleton />;
  }

  // 「しばらく表示しない」が効くのは PRIVATE 以外だけ（本人の PRIVATE 相談では必ず出す）
  const crisisAlertSnoozed =
    showCrisisAlert &&
    sessionInfo != null &&
    sessionInfo.consultType !== "PRIVATE" &&
    isCrisisAlertSnoozed();

  return (
    <div className="flex-1 flex flex-col h-full">
      {/* Header - Always visible to prevent layout shift */}
      <ChatHeader
        sessionId={sessionId}
        sessionInfo={sessionInfo}
        onDeleteClick={() => deleteModalRef.current?.showModal()}
        listener={listener}
        onMemoryClick={() => setShowMemory(true)}
        onCardClick={() => listener && setShareImage({ quote: listener.tagline })}
        onShareReplyClick={
          // 危機フラグ中は画像の書き出しを出さない
          genki?.canExport && lastExchange
            ? () => setShareImage(lastExchange)
            : undefined
        }
      />

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2">
        <div className="max-w-6xl mx-auto">
          {showCrisisAlert && !crisisAlertSnoozed && (
            <CrisisAlert
              onClose={() => setShowCrisisAlert(false)}
              // 本人の PRIVATE 相談で出た窓口は、先送りさせない
              onSnooze={
                sessionInfo?.consultType === "PRIVATE"
                  ? undefined
                  : () => {
                      snoozeCrisisAlert();
                      setShowCrisisAlert(false);
                    }
              }
            />
          )}

          {messages.length === 0 && !isLoading && !showCrisisAlert && !listener && (
            <div className="flex flex-col items-center justify-center h-full text-center py-20">
              <p className="text-base-content/50 text-lg">
                今日はどうしましたか？
              </p>
            </div>
          )}

          {messages.length === 0 && !isLoading && listener && (
            <ChatBubble
              role="assistant"
              content={pickGreeting(listener, greetingSeed.hour, () => greetingSeed.random)}
              aiAvatar={aiAvatar}
            />
          )}

          {hasOlderMessages && messages.length > 0 && (
            <div className="flex justify-center py-2">
              <button
                className="btn btn-ghost btn-sm"
                onClick={loadOlderMessages}
                disabled={olderState.loading}
              >
                {olderState.loading ? "読み込み中..." : "前のメッセージを読む"}
              </button>
            </div>
          )}

          {messages.map((msg) => msg.kind === "DIVIDER" ? (
            <div key={msg.id} className="divider my-4 text-xs text-base-content/40">
              {msg.timestamp.toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" })}
            </div>
          ) : msg.kind === "SUMMARY" ? (
            <div key={msg.id} className="card bg-base-200 my-3 max-w-2xl mx-auto">
              <div className="card-body p-4 gap-2">
                <h2 className="text-xs font-medium text-base-content/60">
                  今日のまとめ
                  <time className="ml-2 font-normal opacity-70">
                    {msg.timestamp.toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" })}
                  </time>
                </h2>
                <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">{msg.content}</p>
              </div>
            </div>
          ) : (
            <ChatBubble
              key={msg.id}
              role={msg.role}
              content={msg.content}
              timestamp={msg.timestamp}
              responder={msg.responder || undefined}
              isSessionOwner={sessionInfo?.isOwner}
              onBlock={openBlockModal}
              messageId={msg.id}
              gasAmount={msg.gasAmount}
              onSendGas={handleSendGas}
              isCrisis={sessionInfo?.consultType !== "PRIVATE" ? msg.isCrisis : undefined}
              hasSentGas={sentGasMessageIds.has(msg.id)}
              isBlockingUser={msg.responder?.responderId === blockTargetId && isBlocking}
              aiAvatar={aiAvatar}
            />
          ))}

          {isLoading && expectingAIResponse && <ChatBubble role="assistant" content="" isLoading />}

          {error && (
            <div className="alert alert-error text-sm" role="alert" aria-live="polite">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          {/* げんき切れ: 検出結果と無関係に、窓口を同じ面に出す */}
          {listener && refillLabel !== null && (
            <div className="card bg-base-200 my-3 max-w-2xl mx-auto" role="status">
              <div className="card-body p-4 gap-3">
                <p className="text-sm">
                  今日のげんきはおしまい。{refillLabel ? `${refillLabel} に戻るよ。` : "また話そう。"}
                </p>
                <p className="text-xs text-base-content/60">
                  書きかけの言葉は入力欄に残してあります。
                </p>
                <div>
                  <h2 className="text-sm font-medium mb-2">今すぐつらいとき</h2>
                  <CrisisResources />
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input Area */}
      {isReadOnly ? (
        <div className="p-4 text-center text-sm text-base-content/60">
          これまでの相談は読むだけです。
          <Link href="/main" className="link ml-1">聞き手と話す</Link>
        </div>
      ) : (
        <ChatInput
          value={inputValue}
          onChange={setInputValue}
          onSubmit={handleSubmit}
          isLoading={isLoading}
          sessionInfo={sessionInfo}
          isAnonymousResponse={isAnonymousResponse}
          onToggleAnonymous={() => setIsAnonymousResponse(!isAnonymousResponse)}
          syncPending={!!(isLocalSession && localSession && !localSession.synced)}
          room={listener ? {
            genki,
            onSummary: () => addRoomMessage("summary"),
            onDivider: () => addRoomMessage("divider"),
            busy: isRoomBusy,
          } : undefined}
        />
      )}

      {listener && shareImage && (
        <ShareImageModal
          listener={listener}
          quote={shareImage.quote}
          ownText={shareImage.ownText}
          onClose={() => setShareImage(null)}
        />
      )}

      {listener && showMemory && (
        <MemoryModal
          sessionId={sessionId}
          listenerName={listener.name}
          onClose={() => setShowMemory(false)}
        />
      )}

      {/* Delete Confirmation Modal */}
      <Suspense fallback={null}>
        <ConfirmModal
          ref={deleteModalRef}
          title="相談を削除"
          body={
            sessionInfo && (sessionInfo.consultType === "PUBLIC" || sessionInfo.consultType === "DIRECTED") && sessionInfo.responseCount > 0
              ? `この相談には${sessionInfo.responseCount}件の回答があります。\n削除すると他のユーザーの回答も消えます。\n\nこの操作は取り消せません。\n\n本当に削除しますか？`
              : `この相談とすべての回答が完全に削除されます。\nこの操作は取り消せません。\n\n本当に削除しますか？`
          }
          confirmText={isDeleting ? "削除中..." : "削除する"}
          cancelText="キャンセル"
          onConfirm={handleDelete}
          confirmButtonClass="btn-error"
        />
      </Suspense>

      {/* Block Confirmation Modal */}
      <Suspense fallback={null}>
        <ConfirmModal
          ref={blockModalRef}
          title="ユーザーをブロック"
          body={"このユーザーをブロックしますか？\n\nブロックすると：\n• このユーザーの匿名・非匿名すべての回答がブロックされます\n• あなたの公開相談に回答できなくなります"}
          confirmText={isBlocking ? "ブロック中..." : "ブロック"}
          cancelText="キャンセル"
          onConfirm={handleBlock}
          confirmButtonClass="btn-error"
        />
      </Suspense>
    </div>
  );
}
