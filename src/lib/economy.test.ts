import { describe, it, expect, vi } from "vitest";

vi.mock("./prisma", () => ({ prisma: {} }));

import { startOfEconomyDay, spendYami, InsufficientYamiError } from "./economy";

describe("startOfEconomyDay", () => {
  it("サーバーの TZ に関係なく JST の 0 時を返す", () => {
    // 2026-12-04 10:00 JST
    expect(startOfEconomyDay(new Date("2026-12-04T01:00:00Z")).toISOString()).toBe(
      "2026-12-03T15:00:00.000Z"
    );
  });

  it("JST で日付が変わる前は前日扱い", () => {
    // 2026-12-04 23:59 JST
    expect(startOfEconomyDay(new Date("2026-12-04T14:59:00Z")).toISOString()).toBe(
      "2026-12-03T15:00:00.000Z"
    );
  });

  it("JST 0 時ちょうどで日付が変わる", () => {
    expect(startOfEconomyDay(new Date("2026-12-04T15:00:00Z")).toISOString()).toBe(
      "2026-12-04T15:00:00.000Z"
    );
  });
});

describe("spendYami", () => {
  function fakeTx(count: number) {
    return {
      wallet: { updateMany: vi.fn().mockResolvedValue({ count }) },
      transaction: { create: vi.fn().mockResolvedValue({}) },
    };
  }

  it("残高が足りるときだけ減らす条件付き更新を発行する", async () => {
    const tx = fakeTx(1);
    await spendYami(tx as never, "w1", 3, "CONSULT_AI");

    expect(tx.wallet.updateMany).toHaveBeenCalledWith({
      where: { id: "w1", balance: { gte: 3 } },
      data: { balance: { decrement: 3 } },
    });
    expect(tx.transaction.create).toHaveBeenCalledWith({
      data: { senderId: "w1", amount: -3, txType: "CONSULT_AI" },
    });
  });

  it("残高不足なら InsufficientYamiError を投げ、取引を記録しない", async () => {
    const tx = fakeTx(0);
    await expect(spendYami(tx as never, "w1", 3, "CONSULT_AI")).rejects.toBeInstanceOf(
      InsufficientYamiError
    );
    expect(tx.transaction.create).not.toHaveBeenCalled();
  });
});
