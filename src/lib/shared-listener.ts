/**
 * みんなのプロンプト（自作のプロンプトの共有）
 *
 * 共有されるのは、公開した時点の写し。取り込む側も自分の写しを持つので、
 * 作者があとから書き換えても、取り込んだ人のプロンプトは変わらない。
 * 共有された設定文は公開情報なので暗号化しない。
 */
import { composeCustomListener, type CustomListenerEntry } from "./custom-listener";
import { containsSexualContent, stripUrls } from "./output-filter";

export const SHARED_DESCRIPTION_MAX = 100;
/** この数の通報で、一覧から自動で外す */
export const SHARED_REPORTS_TO_HIDE = 3;

export function checkShareable(
  entry: CustomListenerEntry,
  description: string
): { ok: true } | { ok: false; error: string } {
  const name = entry.name.trim();
  if (!name) return { ok: false, error: "共有するには名前が必要です" };
  if (description.length > SHARED_DESCRIPTION_MAX) {
    return { ok: false, error: `紹介文は ${SHARED_DESCRIPTION_MAX} 字までです` };
  }
  const text = `${composeCustomListener(entry)}\n${description}`;
  if (stripUrls(text) !== text) return { ok: false, error: "URL を含むプロンプトは共有できません" };
  if (containsSexualContent(text)) return { ok: false, error: "性的な内容を含むプロンプトは共有できません" };
  return { ok: true };
}
