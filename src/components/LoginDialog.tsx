"use client";

import { useEffect, useState } from "react";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { parseMisskeyHost, rememberHost } from "@/lib/misskey-host";

const DEFAULT_SERVER = "yami.ski";
const HOSTS_KEY = "yamix_hosts";
const PREVIEW_DELAY_MS = 400;

interface ServerInfo {
  host: string;
  name: string;
  iconUrl: string | null;
}

interface Props {
  /** Misskey から失敗で戻ってきたときの文（あれば最初から出す） */
  initialError?: string | null;
  /** 許可画面へ移る直前に呼ぶ（書きかけの保存など） */
  onBeforeRedirect?: () => void;
  onClose: () => void;
}

/** Misskey のアカウントでログインする（MiAuth） */
export function LoginDialog({ initialError, onBeforeRedirect, onClose }: Props) {
  const [input, setInput] = useState("");
  // 確かめている最中のサーバー（null なら待機中）
  const [busyHost, setBusyHost] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialError ?? null);
  // 前に使ったサーバー。次からは押すだけで入れる
  const [recent, setRecent] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(HOSTS_KEY) ?? "[]");
      return Array.isArray(saved)
        ? saved.filter((h): h is string => typeof h === "string" && parseMisskeyHost(h) === h && h !== DEFAULT_SERVER)
        : [];
    } catch {
      return [];
    }
  });
  // 入力中のサーバーの下見（名前とアイコン）
  const [preview, setPreview] = useState<ServerInfo | "checking" | "notfound" | null>(null);

  const inputHost = parseMisskeyHost(input);

  useEffect(() => {
    if (!inputHost) return;
    let stale = false;
    const timer = setTimeout(async () => {
      setPreview("checking");
      try {
        const res = await fetch(`/api/auth/server?host=${encodeURIComponent(inputHost)}`);
        if (stale) return;
        setPreview(res.ok ? ((await res.json()) as ServerInfo) : res.status === 404 ? "notfound" : null);
      } catch {
        if (!stale) setPreview(null);
      }
    }, PREVIEW_DELAY_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [inputHost]);

  // Misskey で拒否するとアプリには戻ってこない。ブラウザの「戻る」で帰ってきたときに、押せないままにしない
  useEffect(() => {
    const reset = () => setBusyHost(null);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  const login = async (value: string) => {
    setError(null);
    const host = parseMisskeyHost(value);
    if (!host) {
      setError("サーバー名が正しくありません。misskey.io のようなドメインか、@you@misskey.io を入れてください。");
      return;
    }
    setBusyHost(host);
    try {
      const res = await fetch("/api/auth/misskey-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ host }),
      });
      const data: { url?: string; host?: string; error?: string } = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || "ログインを始められませんでした。");

      if (host !== DEFAULT_SERVER) {
        const next = rememberHost(recent, host);
        setRecent(next);
        localStorage.setItem(HOSTS_KEY, JSON.stringify(next));
      }
      onBeforeRedirect?.();
      window.location.assign(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ログインを始められませんでした。");
      setBusyHost(null);
    }
  };

  const busy = busyHost !== null;
  const shownPreview = inputHost ? preview : null;

  return (
    <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="login-title">
      <div className="modal-box max-w-sm p-8 rounded-3xl shadow-soft glass-card-enhanced border border-base-content/10">
        <button
          type="button"
          className="btn btn-sm btn-circle btn-ghost absolute right-3 top-3"
          onClick={onClose}
          aria-label="閉じる"
        >
          ✕
        </button>

        <img src="/yamix-logo.svg" alt="" width={48} height={48} className="w-12 h-12 mx-auto" />
        <h2 id="login-title" className="text-2xl font-semibold text-center mt-4">ログイン</h2>
        <p className="text-sm text-base-content/60 text-center mt-2">Misskey のアカウントで入ります</p>

        {error && (
          <p className="text-sm text-error bg-error/10 rounded-xl px-3 py-2 mt-5" role="alert">
            {error}
          </p>
        )}

        <button
          type="button"
          className="btn btn-primary btn-block rounded-full h-12 mt-6"
          onClick={() => void login(DEFAULT_SERVER)}
          disabled={busy}
        >
          {busyHost === DEFAULT_SERVER ? <LoadingSpinner size="xs" inline /> : `${DEFAULT_SERVER} でログイン`}
        </button>

        <div className="divider text-xs text-base-content/40 my-5">ほかのサーバー</div>

        {recent.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-3">
            {recent.map((host) => (
              <button
                key={host}
                type="button"
                className="btn btn-sm btn-outline rounded-full font-normal border-base-content/20"
                onClick={() => void login(host)}
                disabled={busy}
              >
                {busyHost === host ? <LoadingSpinner size="xs" inline /> : host}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void login(input);
          }}
        >
          <label className="input w-full rounded-full h-12 flex items-center gap-1">
            <span className="text-base-content/40 text-sm">https://</span>
            <input
              className="grow min-w-0"
              aria-label="Misskey のサーバー"
              placeholder="misskey.io"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={busy}
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              inputMode="url"
              enterKeyHint="go"
            />
          </label>

          {/* 入力したサーバーの下見（高さを固定して、出入りで下がずれないようにする） */}
          <div className="h-6 mt-2 px-3 flex items-center gap-2 text-xs text-base-content/60" aria-live="polite">
            {shownPreview === "checking" && "確かめています…"}
            {shownPreview === "notfound" && <span className="text-error">Misskey のサーバーが見つかりません</span>}
            {shownPreview && typeof shownPreview === "object" && (
              <>
                {shownPreview.iconUrl && (
                  <img src={shownPreview.iconUrl} alt="" className="w-5 h-5 rounded-sm" referrerPolicy="no-referrer" />
                )}
                <span className="truncate">{shownPreview.name}</span>
              </>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-block rounded-full h-12 mt-1"
            disabled={busy || !inputHost || shownPreview === "notfound"}
          >
            {busy && busyHost !== DEFAULT_SERVER && !recent.includes(busyHost ?? "") ? (
              <LoadingSpinner size="xs" inline />
            ) : (
              "続ける"
            )}
          </button>
        </form>

        <p className="text-xs text-base-content/50 text-center mt-6 leading-relaxed">
          Yamix が受け取るのは、アカウント名・表示名・アイコンだけです。投稿や閲覧の権限は求めません。
          話した内容は保存され、応答のために AI に送られます。
        </p>
        <p className="text-xs text-center mt-2">
          <a
            href="https://github.com/yamisskey-dev/yamix"
            target="_blank"
            rel="noopener noreferrer"
            className="link text-base-content/50"
          >
            ソースコード
          </a>
        </p>
      </div>
      <div className="modal-backdrop backdrop-blur-medium bg-black/50" onClick={onClose} aria-hidden="true" />
    </div>
  );
}
