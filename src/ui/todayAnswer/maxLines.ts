// 今日のページの最高気温の札（12/19 渡辺さん「残りもちょっと画面に繋げたい」「文字ばかりで見にくい」）。
// 昨日と一昨日・今日と昨日・明日と今日の 3 こまを、日の順に。どのこまも X1 の比べ（nearAll）の 1 つを言葉の台帳（shared/words/maxNear.ts）で判定し、
// 成り立ったこまだけ、言葉と同じ数（bindings.x）と向き（言葉の ID）を見せる。点の値は同じ比べの見せる値（nearView）から。
// 昨日と一昨日は「見ている日＝昨日」の 1 日前の比べ（日の最高どうし、観測）。
import { addDays } from "../../../shared/dates";
import { MAX_NEAR_BY_ID } from "../../../shared/words/maxNear";
import { sayOneOf } from "../../../shared/words/rule";
import { type NearView, nearAll, nearView } from "../../../shared/x1/near";
import type { WeatherStore } from "../../data/store";
import { x1InputOf } from "../../data/x1/input";

const ids = (p: string) => ["higher", "lower", "same"].map((w) => `temp.max.${p}.${w}`);
/** nearAll の並び（OFFSETS -7・-1・+1・+7）の中の、1 日前と 1 日後。 */
const PREV = 1;
const NEXT = 2;

/** 最高気温の札の 1 こま。成り立たない組は null（こまの場所は空けたまま）。 */
export interface MaxCell {
  /** こまの名前（その日と、知り方）。 */
  name: string;
  /** 言葉の文（読み上げと根拠の行）。 */
  text: string;
  arrow: "↑" | "↓" | "＝";
  /** 言葉と同じ見せる差（絶対値の文字）。 */
  x: string;
  /** その日（塗りの点）と比べる相手（枠の点）の見せる値。どちらかが無ければ点を置かない。 */
  target: number | null;
  partner: number | null;
  provisional: boolean;
}

const arrowOf = (id: string): MaxCell["arrow"] => (id.endsWith(".higher") ? "↑" : id.endsWith(".lower") ? "↓" : "＝");
const vOf = (s: NearView["seenValue"] | NearView["partnerValue"]) => (s ? s.v : null);

/** 最高気温の札の 3 こま（昨日・今日・明日）。now は読み取りの時点（ms）。 */
export function maxCellsOf(store: WeatherStore, station: string, today: string, now: number): (MaxCell | null)[] {
  const ctx = { baseDate: today };
  const yday = addDays(today, -1);
  const seenToday = nearAll(x1InputOf(store, station, today, today, now), today, today);
  const seenYday = nearAll(x1InputOf(store, station, yday, today, now), yday, today);
  const cell = (pair: string, compared: (typeof seenToday)[number], off: -1 | 1, name: (T: number | null) => string): MaxCell | null => {
    const r = sayOneOf(ids(pair), MAX_NEAR_BY_ID, { compared }, ctx);
    if (r.kind !== "accepted") return null;
    const v = nearView(compared, off);
    // 後ろ向き（相手が前の日）はその日＝見ている日、前向き（明日）はその日＝相手。
    const [target, partner] = off < 0 ? [vOf(v.seenValue), vOf(v.partnerValue)] : [vOf(v.partnerValue), vOf(v.seenValue)];
    return { name: name(v.T), text: r.text, arrow: arrowOf(r.wordId), x: String(r.bindings.x ?? ""), target, partner, provisional: r.form.endsWith("Provisional") };
  };
  return [
    cell("pastPair", seenYday[PREV]!, -1, () => "昨日"),
    cell("todayVsYesterday", seenToday[PREV]!, -1, (T) => (T != null ? `今日 ${T}時まで` : "今日")),
    cell("tomorrowVsToday", seenToday[NEXT]!, 1, () => "明日 予報"),
  ];
}
