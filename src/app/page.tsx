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
        className="hidden xl:block h-screen w-[260px] shrink-0 border-r border-base-300 bg-base-300/80"
        role="navigation"
        aria-label="メインナビゲーション"
      >
        <Sidebar onGuestAction={openLogin} />
      </aside>

      {/* GitHub コーナー（デスクトップ表示のときだけ） */}
      <a
        href="https://github.com/yamisskey-dev/yamix"
        target="_blank"
        rel="noopener noreferrer"
        className="github-corner hidden xl:block"
        aria-label="View source on GitHub"
      >
        <svg
          width="80"
          height="80"
          viewBox="0 0 250 250"
          style={{
            fill: "rgba(16, 11, 34, 0.86)",
            color: "#C2CBE0",
            position: "fixed",
            zIndex: 10,
            top: 0,
            border: 0,
            right: 0,
          }}
          aria-hidden="true"
        >
          <path d="M0,0 L115,115 L130,115 L142,142 L250,250 L250,0 Z" />
          <path
            d="M128.3,109.0 C113.8,99.7 119.0,89.6 119.0,89.6 C122.0,82.7 120.5,78.6 120.5,78.6 C119.2,72.0 123.4,76.3 123.4,76.3 C127.3,80.9 125.5,87.3 125.5,87.3 C122.9,97.6 130.6,101.9 134.4,103.2"
            fill="currentColor"
            className="octo-arm"
            style={{ transformOrigin: "130px 106px" }}
          />
          <path
            d="M115.0,115.0 C114.9,115.1 118.7,116.5 119.8,115.4 L133.7,101.6 C136.9,99.2 139.9,98.4 142.2,98.6 C133.8,88.0 127.5,74.4 143.8,58.0 C148.5,53.4 154.0,51.2 159.7,51.0 C160.3,49.4 163.2,43.6 171.4,40.1 C171.4,40.1 176.1,42.5 178.8,56.2 C183.1,58.6 187.2,61.8 190.9,65.4 C194.5,69.0 197.7,73.2 200.1,77.6 C213.8,80.2 216.3,84.9 216.3,84.9 C212.7,93.1 206.9,96.0 205.4,96.6 C205.1,102.4 203.0,107.8 198.3,112.5 C181.9,128.9 168.3,122.5 157.7,114.1 C157.9,116.9 156.7,120.9 152.7,124.9 L141.0,136.5 C139.8,137.7 141.6,141.9 141.8,141.8 Z"
            fill="currentColor"
            className="octo-body"
          />
        </svg>
      </a>

      <main className="flex-1 flex flex-col h-full min-w-0">
        <header className="xl:hidden flex items-center justify-between h-14 px-4">
          <span className="flex items-center gap-2">
            <img src="/yamix-logo.svg" alt="" width={32} height={32} className="w-8 h-8" />
            <span className="font-bold">Yamix</span>
          </span>
          <button type="button" className="btn btn-primary btn-sm rounded-full px-4" onClick={openLogin}>
            ログイン
          </button>
        </header>

        <div className="flex-1 flex flex-col items-center justify-center px-4 pb-[12vh]">
          <div className="w-full max-w-3xl">
            <img src="/yamix-logo.svg" alt="" width={48} height={48} className="w-12 h-12 mx-auto mb-5" />
            <h1 className="text-2xl xl:text-[28px] text-center mb-8">今日はどうしましたか？</h1>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                openLogin();
              }}
            >
              <div className="bg-base-200/60 rounded-[28px] border border-base-300/50 shadow-sm">
                <textarea
                  value={firstMessage}
                  onChange={(e) => setFirstMessage(e.target.value)}
                  placeholder="相談してみましょう"
                  className="w-full resize-none min-h-[3.5rem] px-5 pt-4 pb-2 bg-transparent border-0 outline-hidden focus:outline-hidden focus:ring-0 focus:border-0"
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
          </div>
        </div>
        <p className="text-xs text-center text-base-content/50 px-4 py-3">
          送信するにはログインが必要です。相手は AI で、専門家ではありません。
        </p>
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
