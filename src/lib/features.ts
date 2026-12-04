/**
 * 人間相談（公開・指名の相談、回答、タイムライン、見つける、通知）を出すか。
 * 既定は隠す。NEXT_PUBLIC_HUMAN_CONSULT_ENABLED=true で戻す。
 * 隠している間も既存の公開相談のデータは消さず、持ち主だけが読める。
 */
export const HUMAN_CONSULT_ENABLED = process.env.NEXT_PUBLIC_HUMAN_CONSULT_ENABLED === "true";
