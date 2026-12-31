// 状態：気象庁の降水確率が N% だった予報で、これまで実際に 1mm 以上降った割合（12/31 渡辺さんの札「見本の形で出す」）。
// この日に降るかの見立てではない。その日の季節や天気は見ず、同じ確率の過去の予報を数えた物だけ。
//
// 数え方（research/forecast-source/README.md FS-08「降水確率の読み方」、fs08.py calib）：高知、1〜7 日前の予報をまとめた。
//   確率は、週間予報は 1 日の値、1 日前の府県予報は 6 時間ごとのいちばん高い値。どちらも発表と実績の表に出る値と同じ。
//   「降った」は日降水量 1.0mm 以上（気象庁の降水確率の決まりと同じ量）。確率は県・区域、実績は高知の 1 地点。
//   2 つの期間（2021-11〜2024-01、2024-02〜2026-10）で割合が違うので、1 つの数にまとめず、両方を幅で出す。
//   同じ日を何日も前から数えているので、回数は日数ではない。季節と何日前かでも変わる（夏のくもりの 30〜40% は、4〜7 日前で 29〜41%）。
const STATION = "47893";
/** 確率の帯（％、両端を含む）と、期間ごとの [降った割合（％）, 予報の回数]。 */
const BANDS = [
  { lo: 0, hi: 0, early: [0, 179], late: [0, 126] },
  { lo: 10, hi: 10, early: [2, 1190], late: [1, 690] },
  { lo: 20, hi: 20, early: [8, 1299], late: [4, 1623] },
  { lo: 30, hi: 30, early: [23, 985], late: [14, 1435] },
  { lo: 40, hi: 40, early: [38, 663], late: [33, 1118] },
  { lo: 50, hi: 50, early: [59, 578], late: [60, 974] },
  { lo: 60, hi: 70, early: [79, 529], late: [79, 750] },
  { lo: 80, hi: 100, early: [94, 282], late: [96, 312] },
] as const;

/** 1 つの割合か、幅か。 */
export type Percent = { form: "one"; v: number } | { form: "range"; lo: number; hi: number };
const percentOf = (a: number, b: number): Percent => (a === b ? { form: "one", v: a } : { form: "range", lo: Math.min(a, b), hi: Math.max(a, b) });

export type PopMeans =
  | {
      kind: "ok";
      /** 予報の確率の帯。 */
      band: Percent;
      /** 実際に降った割合（％）：2 つの期間の、小さい方から大きい方。同じなら 1 つ。 */
      wet: Percent;
      /** 数えた予報の回数。 */
      issues: number;
    }
  | { kind: "none"; why: "station" | "lead" | "value" };

/** lead 日前の予報の降水確率が pop% のとき。数えたのは 1〜7 日前だけ。 */
export function popMeansOf(q: { station: string; lead: number; pop: number | null }): PopMeans {
  if (q.station !== STATION) return { kind: "none", why: "station" };
  if (q.lead < 1 || q.lead > 7) return { kind: "none", why: "lead" };
  const b = BANDS.find((x) => q.pop != null && x.lo <= q.pop && q.pop <= x.hi);
  if (!b) return { kind: "none", why: "value" };
  return { kind: "ok", band: percentOf(b.lo, b.hi), wet: percentOf(b.early[0], b.late[0]), issues: b.early[1] + b.late[1] };
}
