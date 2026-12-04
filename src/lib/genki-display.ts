/** JST の時（プロンプトの挨拶の時間帯を決める） */
export function jstHour(now: Date): number {
  return (now.getUTCHours() + 9) % 24;
}

/** げんきが戻る時刻の表示（端末の時刻で「きょう / あす H:MM」） */
export function formatRefillTime(nextRefillAt: string, now: Date): string {
  const at = new Date(nextRefillAt);
  if (Number.isNaN(at.getTime())) return "";
  const time = `${at.getHours()}:${String(at.getMinutes()).padStart(2, "0")}`;
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(at) - startOfDay(now)) / 86400000);
  if (days <= 0) return `きょう ${time}`;
  if (days === 1) return `あす ${time}`;
  return `${at.getMonth() + 1}/${at.getDate()} ${time}`;
}
