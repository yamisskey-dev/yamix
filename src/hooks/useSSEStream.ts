"use client";

import { parseSSEJsonStream } from "@/lib/sse-parser";

/**
 * SSEイベントの型定義
 */
export interface SSEInitEvent {
  type: "init";
  userMessageId?: string;
  sessionTitle?: string;
}

export interface SSEChunkEvent {
  type: "chunk";
  chunk: string;
}

export interface SSEDoneEvent {
  type: "done";
  assistantMessageId?: string;
  isCrisis?: boolean;
  sessionPrivatized?: boolean;
}

export interface SSEErrorEvent {
  type: "error";
  error: string;
}

/** 出力側のフィルタが応答を差し替えた。ここまで表示した本文を text で置き換える */
export interface SSEReplaceEvent {
  type: "replace";
  text: string;
}

export type SSEEvent = SSEInitEvent | SSEChunkEvent | SSEDoneEvent | SSEErrorEvent | SSEReplaceEvent;

/**
 * SSEストリームレスポンスをパースする
 */
export async function processSSEStream(
  response: Response,
  callbacks: {
    onInit?: (event: SSEInitEvent) => void;
    onChunk?: (chunk: string) => void;
    onDone?: (event: SSEDoneEvent) => void;
    onError?: (error: string) => void;
    onReplace?: (text: string) => void;
  }
): Promise<void> {
  if (!response.body) return;

  for await (const event of parseSSEJsonStream<SSEEvent>(response.body)) {
    switch (event.type) {
      case "init":
        callbacks.onInit?.(event);
        break;
      case "chunk":
        callbacks.onChunk?.(event.chunk);
        break;
      case "done":
        callbacks.onDone?.(event);
        break;
      case "error":
        callbacks.onError?.(event.error);
        break;
      case "replace":
        callbacks.onReplace?.(event.text);
        break;
    }
  }
}
