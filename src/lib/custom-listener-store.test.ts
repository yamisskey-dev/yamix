import { describe, it, expect, vi, beforeEach } from "vitest";

const { profile, yamii } = vi.hoisted(() => ({
  profile: { findUnique: vi.fn(), upsert: vi.fn() },
  yamii: { getUserProfile: vi.fn(), updateUserProfile: vi.fn() },
}));

vi.mock("./prisma", () => ({ prisma: { profile } }));
vi.mock("./yamii-client", () => ({ yamiiClient: yamii }));
vi.mock("./encryption", () => ({
  encryptMessage: (text: string, userId: string) => `enc(${userId}):${text}`,
  decryptMessage: (text: string, userId: string) => text.replace(`enc(${userId}):`, ""),
}));

import { loadCustomListeners, saveCustomListeners } from "./custom-listener-store";
import { serializeListeners } from "./custom-listener";

const mike = { id: "c_1", name: "ミケ", prompt: "のんびりした関西弁で。" };
const stored = (listeners: unknown[]) => `enc(u1):${serializeListeners(listeners as never)}`;

describe("custom listener store", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    profile.upsert.mockResolvedValue({});
    yamii.updateUserProfile.mockResolvedValue({});
  });

  it("保存するときは暗号化して Yamix の DB に書く", async () => {
    await saveCustomListeners("u1", [mike]);
    expect(profile.upsert.mock.calls[0][0].update).toEqual({ customListener: stored([mike]) });
    expect(yamii.updateUserProfile).not.toHaveBeenCalled();
  });

  it("DB にあれば復号して返し、yamii には問い合わせない", async () => {
    profile.findUnique.mockResolvedValue({ customListener: stored([mike]) });
    expect(await loadCustomListeners("u1")).toEqual([mike]);
    expect(yamii.getUserProfile).not.toHaveBeenCalled();
  });

  it("DB になければ yamii の平文を 1 体のプロンプトとして引き取り、既定にして、yamii 側を消す", async () => {
    profile.findUnique.mockResolvedValue({ customListener: null, listenerId: null });
    yamii.getUserProfile.mockResolvedValue({ explicit_profile: "関西弁で話して" });

    const listeners = await loadCustomListeners("u1");
    expect(listeners).toEqual([{ id: "c_legacy", name: "", prompt: "関西弁で話して" }]);
    // 以前はすべての AI 相談に効いていたので、既定のプロンプトにして挙動を保つ
    expect(profile.upsert.mock.calls[0][0].update).toEqual({
      customListener: stored(listeners),
      listenerId: "c_legacy",
    });
    expect(yamii.updateUserProfile).toHaveBeenCalledWith("u1", { explicit_profile: "" });
  });

  it("すでに既定のプロンプトを選んでいたら、引き取りで上書きしない", async () => {
    profile.findUnique.mockResolvedValue({ customListener: null, listenerId: "ai" });
    yamii.getUserProfile.mockResolvedValue({ explicit_profile: "関西弁で話して" });

    await loadCustomListeners("u1");
    expect(profile.upsert.mock.calls[0][0].update).not.toHaveProperty("listenerId");
  });

  it("yamii にも無ければ 0 体として記録し、次からは問い合わせない", async () => {
    profile.findUnique.mockResolvedValue(null);
    yamii.getUserProfile.mockRejectedValue(new Error("404"));

    expect(await loadCustomListeners("u1")).toEqual([]);
    expect(profile.upsert.mock.calls[0][0].update).toEqual({ customListener: stored([]) });
    expect(yamii.updateUserProfile).not.toHaveBeenCalled();
  });

  it("yamii が落ちているときは 0 体を返すだけで、移行済みにはしない", async () => {
    profile.findUnique.mockResolvedValue({ customListener: null, listenerId: null });
    yamii.getUserProfile.mockRejectedValue(new Error("fetch failed"));

    expect(await loadCustomListeners("u1")).toEqual([]);
    expect(profile.upsert).not.toHaveBeenCalled();
  });
});
