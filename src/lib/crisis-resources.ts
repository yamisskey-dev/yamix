/**
 * 相談窓口。電話番号と URL はここに固定で持ち、AI には出力させない
 * （AI が番号を言い間違えるのを防ぐ）。
 */
export interface CrisisResource {
  name: string;
  note: string;
  href: string;
  label: string;
}

export const CRISIS_RESOURCES: CrisisResource[] = [
  {
    name: "よりそいホットライン",
    note: "電話・24時間・無料",
    href: "tel:0120279338",
    label: "0120-279-338",
  },
  {
    name: "こころの健康相談統一ダイヤル",
    note: "電話・受付時間は地域により異なります",
    href: "tel:0570064556",
    label: "0570-064-556",
  },
  {
    name: "あなたのいばしょ",
    note: "チャット・24時間",
    href: "https://talkme.jp/",
    label: "チャットで相談する",
  },
];

export const EMERGENCY_NOTE = "命の危険があるときは、119番か110番に電話してください。";

const SNOOZE_KEY = "yamix_crisis_alert_snoozed_until";
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

/** 「しばらく表示しない」: 7 日で切れる */
export function snoozeCrisisAlert(now: number = Date.now()): void {
  localStorage.setItem(SNOOZE_KEY, String(now + SNOOZE_MS));
}

export function isCrisisAlertSnoozed(now: number = Date.now()): boolean {
  const until = Number(localStorage.getItem(SNOOZE_KEY));
  return Number.isFinite(until) && until > now;
}
