"use client";

import useSWR from "swr";
import { roomApi } from "@/lib/api-client";
import { HUMAN_CONSULT_ENABLED } from "@/lib/features";
import type { RoomsResponse } from "@/types";

export const ROOMS_KEY = "/api/rooms";

/** 選んでいる聞き手と自分の部屋の一覧（人間相談を出している間は取らない） */
export function useRooms() {
  return useSWR<RoomsResponse>(HUMAN_CONSULT_ENABLED ? null : ROOMS_KEY, roomApi.getRooms, {
    revalidateOnFocus: false,
  });
}
