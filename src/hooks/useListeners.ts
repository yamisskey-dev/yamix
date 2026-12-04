"use client";

import useSWR from "swr";
import { listenerApi } from "@/lib/api-client";
import type { ListenersResponse } from "@/types";

export const LISTENERS_KEY = "/api/listeners";

/** 自作のプロンプトの一覧と、既定のプロンプト */
export function useListeners() {
  return useSWR<ListenersResponse>(LISTENERS_KEY, listenerApi.get, {
    revalidateOnFocus: false,
  });
}
