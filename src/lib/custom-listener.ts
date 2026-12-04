/**
 * うちの子（自作の聞き手）
 *
 * 画面では欄に分けて見せるが、保存先は既存のカスタムプロンプト 1 本
 * （新しい注入面を増やさない）。欄は連結して保存し、開くときに読み戻す。
 */

export interface CustomListenerFields {
  name: string;
  firstPerson: string;
  callsYou: string;
  tone: string;
  background: string;
}

/** 既存のカスタムプロンプトの上限（src/lib/validation.ts）と同じ */
export const CUSTOM_LISTENER_MAX_LENGTH = 2000;

const LABELS: Array<[keyof CustomListenerFields, string]> = [
  ["name", "名前"],
  ["firstPerson", "一人称"],
  ["callsYou", "相手の呼び方"],
  ["tone", "口調"],
];
const BACKGROUND_LABEL = "設定";

export const EMPTY_CUSTOM_LISTENER: CustomListenerFields = {
  name: "",
  firstPerson: "",
  callsYou: "",
  tone: "",
  background: "",
};

export function composeCustomListener(fields: CustomListenerFields): string {
  const lines = LABELS.filter(([key]) => fields[key].trim()).map(
    ([key, label]) => `${label}: ${fields[key].trim().replace(/\n/g, " ")}`
  );
  if (fields.background.trim()) {
    lines.push(`${BACKGROUND_LABEL}:\n${fields.background.trim()}`);
  }
  return lines.join("\n");
}

export function parseCustomListener(text: string): CustomListenerFields {
  const result = { ...EMPTY_CUSTOM_LISTENER };
  const lines = text.split("\n");
  let i = 0;
  for (; i < lines.length; i++) {
    const entry = LABELS.find(([, label]) => lines[i].startsWith(`${label}: `));
    if (!entry) break;
    result[entry[0]] = lines[i].slice(entry[1].length + 2);
  }
  const rest = lines.slice(i);
  if (rest[0] === `${BACKGROUND_LABEL}:`) rest.shift();
  result.background = rest.join("\n").trim();
  return result;
}
