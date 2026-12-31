// 状態：気象庁の週間予報で 1 日の降水確率が N% だったとき、これまで高知で実際に 1mm 以上降った割合（12/31 渡辺さんの札「見本の形で出す」）。
// この日に降るかの見立てではない。その日の天気は見ず、同じ確率の過去の予報を数えた物だけ。
//
// 数え方（research/forecast-source/README.md FS-08「種類で分けた数え直し」、fs08.py pop）：高知、週間予報、2〜7 日前をまとめた。
//   前日の府県予報は 6 時間ごとの確率で、1 日の確率とは別の値（docs/forecast-history.md 1 章）なので、数えず、札も出さない（12/31 外部レビュー R1 POP-01）。
//   「降った」は日降水量 1.0mm 以上（気象庁の降水確率の決まりと同じ量）。確率は県、実績は高知の 1 地点。
//   2 つの期間（2021-11〜2024-01、2024-02〜2026-10）で割合が違うので、1 つの数にまとめず、両方を幅で出す。
//   同じ日を何日も前から数えているので、予報の回数と日数の両方を持つ。
//   季節の値を持つのは 20% と 30% だけ：夏と冬の差が、偶然とは言いにくい大きさだった確率（95% の幅が 0 をまたがない）。40・50% では言えない。
import { type SeasonName, seasonOf } from "../seasonCalendar";
import type { Stat } from "../forecastCompare";

const STATION = "47893";
/** 期間ごとの [降った割合（％）, 予報の回数, 対象の日数]。 */
type Cell = readonly [wet: number, issues: number, days: number];
type Pair = { readonly early: Cell; readonly late: Cell };
/** 確率の帯（％、両端を含む）。 */
const BANDS: readonly (Pair & { lo: number; hi: number; seasons?: Readonly<Record<SeasonName, Pair>> })[] = [
  { lo: 0, hi: 0, early: [0, 27, 27], late: [0, 15, 15] },
  { lo: 10, hi: 10, early: [2, 980, 346], late: [0, 433, 287] },
  {
    lo: 20, hi: 20, early: [8, 1177, 431], late: [4, 1443, 465],
    seasons: {
      冬: { early: [3, 432, 156], late: [0, 496, 138] },
      春: { early: [6, 221, 90], late: [6, 383, 131] },
      夏: { early: [22, 198, 71], late: [9, 293, 108] },
      秋: { early: [7, 326, 114], late: [1, 271, 88] },
    },
  },
  {
    lo: 30, hi: 30, early: [22, 896, 394], late: [14, 1328, 501],
    seasons: {
      冬: { early: [15, 205, 92], late: [3, 290, 105] },
      春: { early: [16, 201, 90], late: [16, 296, 120] },
      夏: { early: [30, 267, 111], late: [21, 436, 158] },
      秋: { early: [24, 223, 101], late: [12, 306, 118] },
    },
  },
  { lo: 40, hi: 40, early: [38, 638, 313], late: [33, 1079, 432] },
  { lo: 50, hi: 50, early: [60, 527, 246], late: [60, 902, 367] },
  { lo: 60, hi: 70, early: [80, 454, 207], late: [79, 641, 276] },
  { lo: 80, hi: 100, early: [91, 188, 111], late: [95, 183, 126] },
];

/** 1 つの割合か、幅か。 */
export type Percent = { form: "one"; v: number } | { form: "range"; lo: number; hi: number };
const percentOf = (a: number, b: number): Percent => (a === b ? { form: "one", v: a } : { form: "range", lo: Math.min(a, b), hi: Math.max(a, b) });
const wetOf = (x: Pair) => percentOf(x.early[0], x.late[0]);

export type PopMeans =
  | {
      kind: "ok";
      /** 予報の確率の帯。 */
      band: Percent;
      /** 実際に降った割合（％）：2 つの期間の、小さい方から大きい方。同じなら 1 つ。 */
      wet: Percent;
      /** その日の季節だけで数えた割合。季節で差があると言えた確率だけ。 */
      season: { name: SeasonName; wet: Percent } | null;
      /** 数えた予報の回数と、その対象の日数。 */
      issues: number;
      days: number;
    }
  | { kind: "none"; why: "station" | "stat" | "lead" | "value" };

/** day の lead 日前の予報の降水確率が pop% のとき。数えたのは、週間予報の 1 日の確率（pop.day）の 2〜7 日前だけ。 */
export function popMeansOf(q: { station: string; day: string; stat: Stat; lead: number; pop: number | null }): PopMeans {
  if (q.station !== STATION) return { kind: "none", why: "station" };
  if (q.stat !== "pop.day") return { kind: "none", why: "stat" };
  if (q.lead < 2 || q.lead > 7) return { kind: "none", why: "lead" };
  const b = BANDS.find((x) => q.pop != null && x.lo <= q.pop && q.pop <= x.hi);
  if (!b) return { kind: "none", why: "value" };
  const name = seasonOf(q.day).name;
  const s = b.seasons?.[name];
  return { kind: "ok", band: percentOf(b.lo, b.hi), wet: wetOf(b), season: s ? { name, wet: wetOf(s) } : null, issues: b.early[1] + b.late[1], days: b.early[2] + b.late[2] };
}
