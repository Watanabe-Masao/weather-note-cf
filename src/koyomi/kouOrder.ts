// 七十二候の並びと日（KouStory.tsx から出した決める所、12/22）。候は小寒 初候から数えて 0〜71。
import { addDays } from "../../shared/dates";
import { KOU, KOU_PART, kouOf } from "./kou";

/** 小寒 初候 から数えた候の番号（0〜71）。 */
export const ORDER = Object.entries(KOU).flatMap(([term, t]) => t.map(([name, yomi], i) => ({ term, part: KOU_PART[i], name, yomi })));
export const kouIndex = (name: string) => ORDER.findIndex((k) => k.name === name);
/** 候の番号の差を 0〜71 に（冬至 末候の次は小寒 初候）。 */
export const wrapKou = (d: number) => (d + ORDER.length) % ORDER.length;

/** その日を含む候の始まる日（さかのぼって候が替わる所。候は 4〜6 日）。 */
export function kouStart(day: string): string {
  const name = kouOf(day).name;
  let d = day;
  for (let i = 0; i < 7 && kouOf(addDays(d, -1)).name === name; i++) d = addDays(d, -1);
  return d;
}
/** その名前の候の日々（today から半年以内の分）。候は 5° ごとなので、番号の差 × 5 日で見当をつけ、前後を探す。 */
export function kouSpan(name: string, today: string): string[] {
  const diff = ((((kouIndex(name) - kouIndex(kouOf(today).name)) % ORDER.length) + ORDER.length + ORDER.length / 2) % ORDER.length) - ORDER.length / 2;
  const guess = addDays(today, diff * DAYS_PER_KOU);
  const days: string[] = [];
  for (let i = -SEARCH; i <= SEARCH; i++) {
    const d = addDays(guess, i);
    if (kouOf(d).name === name) days.push(d);
  }
  return days;
}

/** 見当に使う一つの候の日数（本当は 365.24 ÷ 72 ≒ 5.07 日）と、見当の日から探す幅（半年離れても 5 日ほどのずれ＋候の日数）。 */
const DAYS_PER_KOU = 5;
const SEARCH = 12;
