/**
 * Token Economy（トークン経済）サービス
 * 詳細: docs/TOKEN_ECONOMY.md
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { TOKEN_ECONOMY } from "@/types";
import { refillDelta } from "./genki";

// ============================================
// 日付の境界
// ============================================

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 経済上の「今日」の始まり（JST 0 時）
 * サーバーの TZ に依存させない。付与・減衰・報酬上限で同じ境界を使う。
 */
export function startOfEconomyDay(now: Date = new Date()): Date {
  const jst = now.getTime() + JST_OFFSET_MS;
  return new Date(jst - (jst % DAY_MS) - JST_OFFSET_MS);
}

// ============================================
// YAMI の消費
// ============================================

export class InsufficientYamiError extends Error {
  constructor() {
    super("Insufficient YAMI");
    this.name = "InsufficientYamiError";
  }
}

/**
 * YAMI を消費する。残高が足りるときだけ減る条件付き更新なので、
 * 同時送信でも残高は負にならない（YAMI を上限として機能させる）。
 */
export async function spendYami(
  tx: Prisma.TransactionClient,
  walletId: string,
  amount: number,
  txType: "CONSULT_AI" | "CONSULT_HUMAN" | "RESPONSE_COST"
): Promise<void> {
  const { count } = await tx.wallet.updateMany({
    where: { id: walletId, balance: { gte: amount } },
    data: { balance: { decrement: amount } },
  });
  if (count === 0) throw new InsufficientYamiError();

  await tx.transaction.create({
    data: { senderId: walletId, amount: -amount, txType },
  });
}

// ============================================
// 経済パラメータの取得
// ============================================

interface EconomyConfig {
  dailyGrantAmount: number;
  decayRatePercent: number;
  aiConsultCost: number;
  humanConsultCost: number;
  responseReward: number;
  dailyRewardCap: number;
  initialBalance: number;
  maxBalance: number;
  privateConsultCost: number;
  publicConsultCost: number;
  directedConsultCost: number;
}

/**
 * EconomyConfigテーブルからパラメータを取得
 * 存在しない場合はデフォルト値を使用
 */
export async function getEconomyConfig(): Promise<EconomyConfig> {
  const configs = await prisma.economyConfig.findMany();
  const configMap = new Map(configs.map((c) => [c.key, c.value]));

  return {
    dailyGrantAmount:
      configMap.get("DAILY_GRANT_AMOUNT") ?? TOKEN_ECONOMY.DAILY_GRANT_AMOUNT,
    decayRatePercent:
      configMap.get("DECAY_RATE_PERCENT") ?? TOKEN_ECONOMY.DECAY_RATE_PERCENT,
    aiConsultCost:
      configMap.get("AI_CONSULT_COST") ?? TOKEN_ECONOMY.AI_CONSULT_COST,
    humanConsultCost:
      configMap.get("HUMAN_CONSULT_COST") ?? TOKEN_ECONOMY.HUMAN_CONSULT_COST,
    responseReward:
      configMap.get("RESPONSE_REWARD") ?? TOKEN_ECONOMY.RESPONSE_REWARD,
    dailyRewardCap:
      configMap.get("DAILY_REWARD_CAP") ?? TOKEN_ECONOMY.DAILY_REWARD_CAP,
    initialBalance:
      configMap.get("INITIAL_BALANCE") ?? TOKEN_ECONOMY.INITIAL_BALANCE,
    maxBalance:
      configMap.get("MAX_BALANCE") ?? TOKEN_ECONOMY.MAX_BALANCE,
    privateConsultCost:
      configMap.get("PRIVATE_CONSULT_COST") ?? TOKEN_ECONOMY.PRIVATE_CONSULT_COST,
    publicConsultCost:
      configMap.get("PUBLIC_CONSULT_COST") ?? TOKEN_ECONOMY.PUBLIC_CONSULT_COST,
    directedConsultCost:
      configMap.get("DIRECTED_CONSULT_COST") ?? TOKEN_ECONOMY.DIRECTED_CONSULT_COST,
  };
}

// Helper function to get default config - available for future use
// function getDefaultConfig(): EconomyConfig {
//   return {
//     dailyGrantAmount: TOKEN_ECONOMY.DAILY_GRANT_AMOUNT,
//     decayRatePercent: TOKEN_ECONOMY.DECAY_RATE_PERCENT,
//     aiConsultCost: TOKEN_ECONOMY.AI_CONSULT_COST,
//     humanConsultCost: TOKEN_ECONOMY.HUMAN_CONSULT_COST,
//     responseReward: TOKEN_ECONOMY.RESPONSE_REWARD,
//     dailyRewardCap: TOKEN_ECONOMY.DAILY_REWARD_CAP,
//     initialBalance: TOKEN_ECONOMY.INITIAL_BALANCE,
//     maxBalance: TOKEN_ECONOMY.MAX_BALANCE,
//   };
// }

// ============================================
// BI付与（Daily Grant）
// ============================================

interface GrantResult {
  granted: boolean;
  amount: number;
  newBalance: number;
  message: string;
}

/**
 * ユーザーに毎日のBI（ベーシックインカム）を付与
 * 1日1回のみ付与可能
 */
export async function applyDailyGrant(walletId: string): Promise<GrantResult> {
  const config = await getEconomyConfig();

  const wallet = await prisma.wallet.findUnique({
    where: { id: walletId },
  });

  if (!wallet) {
    return {
      granted: false,
      amount: 0,
      newBalance: 0,
      message: "Wallet not found",
    };
  }

  const today = startOfEconomyDay();

  if (wallet.lastDailyGrantAt && wallet.lastDailyGrantAt >= today) {
    return {
      granted: false,
      amount: 0,
      newBalance: wallet.balance,
      message: "Already granted today",
    };
  }

  // 上限を超える既存の残高は、ここで上限へ丸める（actualGrant が負になる）
  const actualGrant = refillDelta(wallet.balance, config.dailyGrantAmount, config.maxBalance);
  const newBalance = wallet.balance + actualGrant;

  if (actualGrant === 0) {
    return {
      granted: false,
      amount: 0,
      newBalance: wallet.balance,
      message: "Balance at maximum",
    };
  }

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.wallet.update({
      where: { id: walletId },
      data: {
        balance: newBalance,
        lastDailyGrantAt: new Date(),
      },
    });

    await tx.transaction.create({
      data: {
        senderId: walletId,
        amount: actualGrant,
        txType: "DAILY_GRANT",
      },
    });

    return updated;
  });

  return {
    granted: true,
    amount: actualGrant,
    newBalance: result.balance,
    message: `Granted ${actualGrant} tokens`,
  };
}

// ============================================
// 減衰（Decay / Demurrage）
// ============================================

interface DecayResult {
  applied: boolean;
  decayAmount: number;
  newBalance: number;
  message: string;
}

/**
 * ユーザーの残高に減衰を適用
 * 1日1回のみ適用
 *
 * 計算式: newBalance = balance * (1 - decayRate)
 * 例: decayRate=20% → balance * 0.8
 */
export async function applyDecay(walletId: string): Promise<DecayResult> {
  const config = await getEconomyConfig();

  const wallet = await prisma.wallet.findUnique({
    where: { id: walletId },
  });

  if (!wallet) {
    return {
      applied: false,
      decayAmount: 0,
      newBalance: 0,
      message: "Wallet not found",
    };
  }

  const today = startOfEconomyDay();

  if (wallet.lastDecayAt && wallet.lastDecayAt >= today) {
    return {
      applied: false,
      decayAmount: 0,
      newBalance: wallet.balance,
      message: "Already decayed today",
    };
  }

  const decayRate = config.decayRatePercent / 100;
  const decayAmount = Math.floor(wallet.balance * decayRate);

  if (decayAmount <= 0) {
    await prisma.wallet.update({
      where: { id: walletId },
      data: { lastDecayAt: new Date() },
    });

    return {
      applied: false,
      decayAmount: 0,
      newBalance: wallet.balance,
      message: "Balance too low for decay",
    };
  }

  const newBalanceAfterDecay = wallet.balance - decayAmount;

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.wallet.update({
      where: { id: walletId },
      data: {
        balance: newBalanceAfterDecay,
        lastDecayAt: new Date(),
      },
    });

    await tx.transaction.create({
      data: {
        senderId: walletId,
        amount: -decayAmount,
        txType: "DECAY",
      },
    });

    return updated;
  });

  return {
    applied: true,
    decayAmount,
    newBalance: result.balance,
    message: `Decayed ${decayAmount} tokens (${config.decayRatePercent}%)`,
  };
}

// ============================================
// 日次処理（BI付与 + 減衰）
// ============================================

interface DailyProcessResult {
  grant: GrantResult;
  decay: DecayResult;
  finalBalance: number;
}

/**
 * 日次処理を実行（減衰 → BI付与の順）
 * ログイン時やAPIアクセス時に呼び出す
 */
export async function processDailyEconomy(
  walletId: string
): Promise<DailyProcessResult> {
  const decay = await applyDecay(walletId);

  const grant = await applyDailyGrant(walletId);

  return {
    grant,
    decay,
    finalBalance: grant.newBalance,
  };
}

// ============================================
// 報酬上限チェック
// ============================================

/**
 * 今日すでに獲得した報酬額を取得
 */
export async function getTodayRewardEarned(walletId: string): Promise<number> {
  const today = startOfEconomyDay();

  const result = await prisma.transaction.aggregate({
    where: {
      senderId: walletId,
      txType: "RESPONSE_REWARD",
      createdAt: { gte: today },
      amount: { gt: 0 },
    },
    _sum: { amount: true },
  });

  return result._sum.amount ?? 0;
}

/**
 * 報酬付与可能な残り額を取得
 */
export async function getRemainingRewardCapacity(
  walletId: string
): Promise<number> {
  const config = await getEconomyConfig();
  const earned = await getTodayRewardEarned(walletId);
  return Math.max(0, config.dailyRewardCap - earned);
}

// ============================================
// 均衡残高の計算
// ============================================

/**
 * 均衡残高を計算
 * 何もしなければこの値に収束する
 */
export async function getEquilibriumBalance(): Promise<number> {
  const config = await getEconomyConfig();
  // 減衰がなければ、毎日の付与で上限に張り付く
  if (config.decayRatePercent <= 0) return config.maxBalance;
  return config.dailyGrantAmount / (config.decayRatePercent / 100);
}

// ============================================
// 相談コストの取得
// ============================================

export type ConsultTarget = "AI" | "HUMAN" | "ANY";

/**
 * 相談対象に応じたコストを取得
 */
export async function getConsultCost(target: ConsultTarget): Promise<number> {
  const config = await getEconomyConfig();

  switch (target) {
    case "AI":
      return config.aiConsultCost;
    case "HUMAN":
      return config.humanConsultCost;
    case "ANY":
      return Math.ceil((config.humanConsultCost + config.aiConsultCost) / 2);
    default:
      return config.aiConsultCost;
  }
}

/**
 * 回答報酬を取得（上限考慮）
 */
export async function getResponseReward(
  responderWalletId: string
): Promise<number> {
  const config = await getEconomyConfig();
  const remaining = await getRemainingRewardCapacity(responderWalletId);
  return Math.min(config.responseReward, remaining);
}
