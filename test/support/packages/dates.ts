// 層 1：共通 C-c（日付の境目）。docs/test-quality.md「試験の層」。答えは固定の表（手で書いた日付）。
// 日付の数え方を持つ関数（今の日本の日付・日を足す・比べる日を決める）に当てる。
import { JST_EDGES } from "../weather";

export const DATES = {
  name: "共通 C-c（日付の境目）",
  checks: [
    "C-c1 日本の日付は UTC で前の日の 15 時に替わる（14:59:59Z はまだ前の日、15:00:00Z・15:00:01Z は次の日）",
    "C-c2 日を足す・引くと、月末（1/31・4/30）・2 月末（平年 2/28・うるう年 2/29）・年末（12/31）を正しくまたぐ",
    "C-c3 うるう日（2/29）から足す・引くと、ほかの日と同じに 1 日ずつ動く（2/29 → 3/1、3/1 → 2/29）",
  ],
  cannot: [
    "前年の同じ日付に 2/29 の相手が無いこと（→ 個別：前年の対応 C01）",
    "開いたまま日をまたいだとき、画面が新しい今日に替わるか（→ 使う所の個別・e2e）",
    "取得した値の時刻（1〜24 時、24 時は翌日 0 時）の扱い（→ 型「期間の代表」・取得の所）",
  ],
} as const;

/** C-c1：時刻（ミリ秒）→ 日本の日付 */
export function checkJstDay(f: (ms: number) => string): string[] {
  return JST_EDGES.flatMap(({ utc, jst }) => {
    const got = f(Date.parse(utc));
    return got === jst ? [] : [`C-c1 ${utc} の日本の日付は ${jst} のはずが ${JSON.stringify(got)}`];
  });
}

const SHIFTS: { day: string; n: number; want: string; check: string }[] = [
  { day: "2026-01-31", n: 1, want: "2026-02-01", check: "C-c2" },
  { day: "2026-04-30", n: 1, want: "2026-05-01", check: "C-c2" },
  { day: "2026-02-28", n: 1, want: "2026-03-01", check: "C-c2" },
  { day: "2028-02-28", n: 1, want: "2028-02-29", check: "C-c2" },
  { day: "2026-12-31", n: 1, want: "2027-01-01", check: "C-c2" },
  { day: "2027-01-01", n: -1, want: "2026-12-31", check: "C-c2" },
  { day: "2026-12-28", n: 7, want: "2027-01-04", check: "C-c2" },
  { day: "2028-02-29", n: 1, want: "2028-03-01", check: "C-c3" },
  { day: "2028-03-01", n: -1, want: "2028-02-29", check: "C-c3" },
  { day: "2028-03-07", n: -7, want: "2028-02-29", check: "C-c3" },
];

/** C-c2・C-c3：日に n 日を足す関数。ns を渡すと、その n の行だけ当てる（前日・1 週前など n が決まった関数用） */
export function checkDayShift(f: (day: string, n: number) => string | null, ns?: number[]): string[] {
  return SHIFTS.filter((s) => !ns || ns.includes(s.n)).flatMap(({ day, n, want, check }) => {
    const got = f(day, n);
    return got === want ? [] : [`${check} ${day} の ${n > 0 ? "+" : ""}${n} 日は ${want} のはずが ${JSON.stringify(got)}`];
  });
}
