import { describe, it, expect } from "vitest";
import {
  PRESET_LISTENERS,
  CUSTOM_LISTENER_ID,
  isListenerId,
  getListener,
  resolveListenerContext,
} from "./listeners";

describe("listeners", () => {
  it("運営プリセットは 2 体で、明るいテーマと暗いテーマに 1 体ずつ", () => {
    expect(PRESET_LISTENERS).toHaveLength(2);
    expect(PRESET_LISTENERS.map((l) => l.theme).sort()).toEqual(["dark", "light"]);
  });

  it("プリセットの設定文は yamii の上限（2000 字）に収まる", () => {
    for (const l of PRESET_LISTENERS) {
      expect(l.persona.length).toBeGreaterThan(0);
      expect(l.persona.length).toBeLessThanOrEqual(2000);
    }
  });

  it("isListenerId はプリセットと自作だけを通す", () => {
    expect(isListenerId(PRESET_LISTENERS[0].id)).toBe(true);
    expect(isListenerId(CUSTOM_LISTENER_ID)).toBe(true);
    expect(isListenerId("someone-else")).toBe(false);
    expect(isListenerId(null)).toBe(false);
  });

  it("getListener は自作の聞き手も返す", () => {
    expect(getListener(CUSTOM_LISTENER_ID)?.id).toBe(CUSTOM_LISTENER_ID);
    expect(getListener("nope")).toBeUndefined();
  });
});

describe("resolveListenerContext", () => {
  const preset = PRESET_LISTENERS[0];

  it("プリセットの部屋: 設定文を渡し、カスタムプロンプトは使わない", () => {
    expect(resolveListenerContext(preset.id, false)).toEqual({
      persona: preset.persona,
      useCustomPrompt: false,
    });
  });

  it("自作の部屋: カスタムプロンプトだけを使う", () => {
    expect(resolveListenerContext(CUSTOM_LISTENER_ID, false)).toEqual({
      persona: undefined,
      useCustomPrompt: true,
    });
  });

  it("危機フラグ中は、どの部屋でも設定文もカスタムプロンプトも渡さない", () => {
    for (const id of [preset.id, CUSTOM_LISTENER_ID]) {
      expect(resolveListenerContext(id, true)).toEqual({
        persona: undefined,
        useCustomPrompt: false,
      });
    }
  });

  it("部屋でないセッション（聞き手なし）には何も渡さない", () => {
    expect(resolveListenerContext(null, false)).toEqual({
      persona: undefined,
      useCustomPrompt: false,
    });
  });
});
