"use client";

import { Sidebar } from "@/components/Sidebar";
import { LoginDialog } from "@/components/LoginDialog";
import { PENDING_FIRST_MESSAGE_KEY } from "@/lib/pending-first-message";
import { loginErrorMessage } from "@/lib/misskey-host";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LoadingSpinner } from "@/components/LoadingSpinner";

export default function LandingPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const router = useRouter();
  const [firstMessage, setFirstMessage] = useState("");
  // Misskey から失敗で戻ってきたとき（?error=）は、理由を添えてログインを開く
  const [loginError] = useState(() =>
    typeof window === "undefined" ? null : loginErrorMessage(new URLSearchParams(window.location.search).get("error"))
  );
  const [showLogin, setShowLogin] = useState(loginError !== null);

  // すでにログインしていれば、ホームへ
  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => {
        if (res.ok) router.replace("/main");
        else setCheckingAuth(false);
      })
      .catch(() => setCheckingAuth(false));
  }, [router]);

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
        <LoginDialog
          initialError={loginError}
          onBeforeRedirect={() => {
            // ここで書いた 1 通は、ログイン後に相談の入力欄へ引き継ぐ
            if (firstMessage.trim()) sessionStorage.setItem(PENDING_FIRST_MESSAGE_KEY, firstMessage.trim());
          }}
          onClose={() => setShowLogin(false)}
        />
      )}
    </div>
  );
}
