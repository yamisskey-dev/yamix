import { describe, it, expect } from "vitest";
import {
  PRESET_LISTENERS,
  isListenerId,
  displayListener,
  resolveListenerPrompt,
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

  it("isListenerId は運営のプロンプトだけを通す", () => {
    expect(isListenerId(PRESET_LISTENERS[0].id)).toBe(true);
    expect(isListenerId("c_1")).toBe(false);
    expect(isListenerId(null)).toBe(false);
  });

  it("displayListener は自作のプロンプトを本人が付けた名前で返す", () => {
    expect(displayListener("ai", [])?.name).toBe("藍");
    expect(displayListener("c_1", [{ id: "c_1", name: "ミケ" }])).toMatchObject({ id: "c_1", name: "ミケ" });
    expect(displayListener("c_1", [{ id: "c_1", name: "" }])?.name).toBe("うちの子");
    expect(displayListener("c_gone", [])).toBeUndefined();
  });
});

describe("resolveListenerPrompt", () => {
  const mike = { id: "c_1", name: "ミケ", prompt: "のんびりした関西弁で。" };
  const base = { defaultListenerId: null, customs: [mike], crisisFlagActive: false };

  it("運営のプロンプト: 設定文を渡し、本人の設定文は使わない", () => {
    const r = resolveListenerPrompt({ ...base, sessionListenerId: "ai" });
    expect(r.persona).toContain("藍");
    expect(r.customPrompt).toBeUndefined();
    expect(r.name).toBe("藍");
  });

  it("自作のプロンプト: そのプロンプトの設定文だけを使う", () => {
    const r = resolveListenerPrompt({ ...base, sessionListenerId: "c_1" });
    expect(r.persona).toBeUndefined();
    expect(r.customPrompt).toContain("名前: ミケ");
    expect(r.name).toBe("ミケ");
  });

  it("相談にプロンプトの指定がなければ、既定のプロンプトを使う", () => {
    const r = resolveListenerPrompt({ ...base, sessionListenerId: null, defaultListenerId: "c_1" });
    expect(r.customPrompt).toContain("名前: ミケ");
  });

  it("指定も既定もなければ、何も渡さない", () => {
    expect(resolveListenerPrompt({ ...base, sessionListenerId: null })).toEqual({});
  });

  it("消したプロンプトを指していたら、何も渡さない", () => {
    expect(resolveListenerPrompt({ ...base, sessionListenerId: "c_gone" })).toEqual({});
  });

  it("危機フラグ中は、どのプロンプトでも何も渡さない", () => {
    expect(resolveListenerPrompt({ ...base, sessionListenerId: "ai", crisisFlagActive: true })).toEqual({});
    expect(resolveListenerPrompt({ ...base, sessionListenerId: "c_1", crisisFlagActive: true })).toEqual({});
  });
});
