"use client";

import { Sidebar } from "@/components/Sidebar";
import { PENDING_FIRST_MESSAGE_KEY } from "@/lib/pending-first-message";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm, SubmitHandler } from "react-hook-form";
import { Modal } from "@/components/Modal";
import { LoadingSpinner } from "@/components/LoadingSpinner";

interface FormValue {
  address: string;
}

function convertHost(urlOrHostOrHandle: string): string {
  // Handle URL format (https://example.com/)
  const urlRegex = /\/\/([^/@\s]+)(:[0-9]{1,5})?\/?/;
  const matchedHostFromUrl = urlOrHostOrHandle.match(urlRegex)?.[1];

  // Handle handle format (@user@example.com)
  const handleRegex = /@([^@\s]+)$/;
  const matchedHostFromHandle = urlOrHostOrHandle.match(handleRegex)?.[1];

  if (matchedHostFromUrl) {
    return matchedHostFromUrl.toLowerCase();
  } else if (matchedHostFromHandle) {
    return matchedHostFromHandle.toLowerCase();
  }

  return urlOrHostOrHandle.toLowerCase().trim();
}

const DEFAULT_SERVER = "yami.ski";

export default function LoginPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();
  const [checkingAuth, setCheckingAuth] = useState(true);
  const errorModalRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();

  const {
    register,
    formState: { errors },
    handleSubmit,
    setValue,
  } = useForm<FormValue>({ defaultValues: { address: "" } });

  // Check if already logged in
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const res = await fetch("/api/auth/me");
        if (res.ok) {
          router.replace("/main");
          return;
        }
      } catch {
        // Not logged in
      }
      setCheckingAuth(false);
    };

    // Restore last used server
    const lastServer = localStorage.getItem("yamix_server");
    if (lastServer) {
      setValue("address", lastServer);
    }

    checkAuth();
  }, [router, setValue]);

  const [firstMessage, setFirstMessage] = useState("");
  const [showLogin, setShowLogin] = useState(false);

  const onSubmit: SubmitHandler<FormValue> = (data) => login(convertHost(data.address));

  const login = async (host: string) => {
    setIsLoading(true);
    localStorage.setItem("yamix_server", host);
    // ここで書いた 1 通は、ログイン後に相談の入力欄へ引き継ぐ
    if (firstMessage.trim()) {
      sessionStorage.setItem(PENDING_FIRST_MESSAGE_KEY, firstMessage.trim());
    }

    try {
      const res = await fetch("/api/auth/misskey-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ host }),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Login failed");
      }

      const authSession = await res.json();

      // Redirect to Misskey auth page
      window.location.assign(authSession.url);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Login failed");
      errorModalRef.current?.showModal();
      setIsLoading(false);
    }
  };

  if (checkingAuth) {
    return (
      <div className="w-screen h-screen flex items-center justify-center">
        <div className="animated-bg" />
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  // 送信やナビゲーションを押したら、ログインを促す
  const openLogin = () => setShowLogin(true);

  return (
    <div className="h-screen flex">
      {/* ログイン後と同じナビゲーション（未ログインでは、押すとログインを促す） */}
      <aside
        className="hidden xl:block h-screen w-[280px] shrink-0 border-r border-base-300 bg-base-300/80"
        role="navigation"
        aria-label="メインナビゲーション"
      >
        <Sidebar onGuestAction={openLogin} />
      </aside>

      <main className="flex-1 flex flex-col h-full min-w-0">
        <header className="flex items-center justify-between p-3">
          <span className="flex items-center gap-2 xl:invisible">
            <img src="/yamix-logo.svg" alt="" width={32} height={32} className="w-8 h-8" />
            <span className="font-bold">Yamix</span>
          </span>
          <button type="button" className="btn btn-primary btn-sm" onClick={openLogin}>
            ログイン
          </button>
        </header>

        <div className="flex-1 flex flex-col items-center justify-center p-4">
          <div className="w-full max-w-2xl">
            <img src="/yamix-logo.svg" alt="" width={64} height={64} className="w-16 h-16 mx-auto mb-4" />
            <p className="text-base-content/50 text-lg text-center mb-6">今日はどうしましたか？</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                openLogin();
              }}
            >
              <div className="bg-base-200/50 rounded-2xl border border-base-300/50">
                <textarea
                  value={firstMessage}
                  onChange={(e) => setFirstMessage(e.target.value)}
                  placeholder="相談してみましょう"
                  className="w-full resize-none min-h-[5rem] px-4 pt-4 pb-2 bg-transparent border-0 outline-hidden focus:outline-hidden focus:ring-0 focus:border-0"
                  rows={1}
                  maxLength={500}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      openLogin();
                    }
                  }}
                />
                <div className="flex items-center justify-end px-3 pb-3">
                  <button type="submit" className="btn btn-primary btn-circle btn-sm" aria-label="送信">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 10.5 12 3m0 0 7.5 7.5M12 3v18" />
                    </svg>
                  </button>
                </div>
              </div>
            </form>
            <p className="text-xs text-center text-base-content/40 mt-2">
              送信するにはログインが必要です。相手は AI で、専門家ではありません。
            </p>
          </div>
        </div>
      </main>

      {showLogin && (
        <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="login-title">
          <div className="modal-box shadow-soft glass-card-enhanced border border-base-content/10 space-y-3">
            <h3 id="login-title" className="font-bold text-base">ログイン</h3>
            <p className="text-xs text-base-content/60">
              Misskey のアカウントでログインします。
              {firstMessage.trim() && "書いた内容は、ログインのあと入力欄に引き継がれます。"}
            </p>
            <button
              type="button"
              className={`btn w-full ${isLoading ? "btn-disabled" : "btn-primary"}`}
              onClick={() => void login(DEFAULT_SERVER)}
              disabled={isLoading}
            >
              {isLoading ? <LoadingSpinner size="xs" inline /> : <span>{DEFAULT_SERVER} でログイン</span>}
            </button>

            <details>
              <summary className="cursor-pointer text-xs text-base-content/50 hover:text-base-content/80">
                ほかの Misskey サーバーでログイン
              </summary>
              <form className="flex gap-2 mt-2" onSubmit={(e) => void handleSubmit(onSubmit)(e)}>
                <input
                  id="serverNameInput"
                  {...register("address", {
                    pattern: /\./,
                    required: "required",
                  })}
                  placeholder="misskey.example"
                  className="w-full input input-sm"
                  disabled={isLoading}
                  autoComplete="url"
                />
                <button type="submit" className="btn btn-sm" disabled={isLoading}>
                  ログイン
                </button>
              </form>
              {errors.address && (
                <p className="text-xs text-error mt-1">
                  {errors.address.type === "pattern" ? "有効なサーバーアドレスを入力してください" : "サーバーアドレスを入力してください"}
                </p>
              )}
            </details>

            <p className="text-xs text-base-content/50">
              話した内容は保存され、応答のために AI に送られます。
              <a
                href="https://github.com/yamisskey-dev/yamix"
                target="_blank"
                rel="noopener noreferrer"
                className="link ml-1"
              >
                ソースコード
              </a>
            </p>
            <div className="modal-action mt-0">
              <button type="button" className="btn btn-sm" onClick={() => setShowLogin(false)} disabled={isLoading}>
                閉じる
              </button>
            </div>
          </div>
          <div className="modal-backdrop backdrop-blur-medium bg-black/50" onClick={() => setShowLogin(false)} aria-hidden="true" />
        </div>
      )}

      {/* Error Modal */}
      <Modal
        ref={errorModalRef}
        title="エラー"
        body={errorMessage || "ログインに失敗しました"}
        buttonText="OK"
      />
    </div>
  );
}
