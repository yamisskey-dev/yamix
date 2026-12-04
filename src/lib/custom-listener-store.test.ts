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

import { loadCustomListenerText, saveCustomListenerText } from "./custom-listener-store";

describe("custom listener store", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    profile.upsert.mockResolvedValue({});
    yamii.updateUserProfile.mockResolvedValue({});
  });

  it("保存するときは暗号化して Yamix の DB に書く", async () => {
    await saveCustomListenerText("u1", "名前: ミケ");
    expect(profile.upsert.mock.calls[0][0].update).toEqual({ customListener: "enc(u1):名前: ミケ" });
    expect(yamii.updateUserProfile).not.toHaveBeenCalled();
  });

  it("DB にあれば復号して返し、yamii には問い合わせない", async () => {
    profile.findUnique.mockResolvedValue({ customListener: "enc(u1):名前: ミケ" });
    expect(await loadCustomListenerText("u1")).toBe("名前: ミケ");
    expect(yamii.getUserProfile).not.toHaveBeenCalled();
  });

  it("DB になければ yamii の平文を引き取り、yamii 側を消す", async () => {
    profile.findUnique.mockResolvedValue({ customListener: null });
    yamii.getUserProfile.mockResolvedValue({ explicit_profile: "関西弁で話して" });

    expect(await loadCustomListenerText("u1")).toBe("関西弁で話して");
    expect(profile.upsert.mock.calls[0][0].update).toEqual({ customListener: "enc(u1):関西弁で話して" });
    expect(yamii.updateUserProfile).toHaveBeenCalledWith("u1", { explicit_profile: "" });
  });

  it("yamii にも無ければ空として記録し、次からは問い合わせない", async () => {
    profile.findUnique.mockResolvedValue(null);
    yamii.getUserProfile.mockRejectedValue(new Error("404"));

    expect(await loadCustomListenerText("u1")).toBe("");
    expect(profile.upsert.mock.calls[0][0].update).toEqual({ customListener: "enc(u1):" });
    expect(yamii.updateUserProfile).not.toHaveBeenCalled();
  });

  it("yamii が落ちているときは空を返すだけで、移行済みにはしない", async () => {
    profile.findUnique.mockResolvedValue({ customListener: null });
    yamii.getUserProfile.mockRejectedValue(new Error("fetch failed"));

    expect(await loadCustomListenerText("u1")).toBe("");
    expect(profile.upsert).not.toHaveBeenCalled();
  });
});
