/// <reference lib="webworker" />
/**
 * Service Worker (Serwist)
 *
 * next-pwa 5.6 から移行。runtimeCaching は旧 next.config.ts の設定を踏襲:
 * - アプリページ: Cache-first（オフライン即時表示）
 * - API: 許可した GET だけ Network-first（5秒でキャッシュにフォールバック）
 * - メッセージの再送はアプリ側（src/lib/message-queue.ts）だけが行う
 * - 外部フォント: Cache-first
 */

import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import {
  CacheFirst,
  ExpirationPlugin,
  NetworkFirst,
  Serwist,
} from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

// キャッシュしてよい API（許可リスト）。オフラインで自分の相談を読み返す用途だけ。
// 残高・通知・他人の投稿・検索などは載せない。新しい API は既定でキャッシュされない。
const CACHEABLE_API_PREFIXES = ["/api/chat/sessions"];

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: [
    // App pages: Cache-first for instant offline access
    {
      matcher: ({ request, url, sameOrigin }) =>
        sameOrigin && (url.pathname.startsWith("/main/") || request.mode === "navigate"),
      handler: new CacheFirst({
        cacheName: "app-pages",
        plugins: [
          new ExpirationPlugin({
            maxEntries: 50,
            maxAgeSeconds: 7 * 24 * 60 * 60, // 7 days
          }),
        ],
      }),
    },
    // API requests: Network-first with cache fallback
    {
      matcher: ({ request, url, sameOrigin }) =>
        sameOrigin &&
        request.method === "GET" &&
        CACHEABLE_API_PREFIXES.some((prefix) => url.pathname.startsWith(prefix)),
      handler: new NetworkFirst({
        cacheName: "api-cache",
        networkTimeoutSeconds: 5,
        plugins: [
          new ExpirationPlugin({
            maxEntries: 100,
            maxAgeSeconds: 5 * 60, // 5 minutes
          }),
        ],
      }),
    },
    // External fonts: Cache-first
    {
      matcher: /^https:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com)\/.*/i,
      handler: new CacheFirst({
        cacheName: "external-resources",
        plugins: [
          new ExpirationPlugin({
            maxEntries: 50,
            maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
          }),
        ],
      }),
    },
  ],
});

serwist.addEventListeners();
