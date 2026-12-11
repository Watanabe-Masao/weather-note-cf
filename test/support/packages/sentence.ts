// 層 2：型「値から文」（2 つの値 → 差を言う 1 文）。docs/test-quality.md「試験の層」。
// 当てる関数は test/quality/packages.test.ts に登録する。答えは固定の表（手で書いた値）。
// 関数は「対象の値 a・比べる値 b・見込みか」を受け、気温（℃、桁 1、比べる相手は「前年」）で文を返す形にそろえて渡す。
export const SENTENCE = {
  name: "値から文",
  checks: [
    "S-1 向き：対象が大きければ「高い」、小さければ「低い」。左右を入れ替えると言葉が逆になる",
    "S-2 主語は対象の日、比べる相手は「〜より」（前年より 2.5℃ 高い。主語と相手を取り違えない）",
    "S-3 大きさは画面の差と同じ（表の桁に丸めてから引いた差。22.14 と 21.26 → 0.8）",
    "S-4 差が 0 なら向きの言葉を使わない（「どちらも 10.0℃」）",
    "S-5 見ている日が先（予報）なら「見込み」を付け、過ぎた日には付けない",
    "S-6 片方が欠けたら数を言わず、確認できないと言う（0 とみなさない）",
  ],
  cannot: [
    "どの行の値で言うか（表のいちばん上の行か）→ 使う所の個別",
    "上限つきの値（視程 20 km以上）の「少なくとも」→ 個別：視程の上限（C07）",
    "観測の方法が違う日どうし → 個別：比べられない（C06）",
    "予報と実績が混ざる日どうしの断り → 個別：値の種類（C18）",
    "単位ごとの向きの言葉（雨は多い・少ない、風は強い・弱い）→ 単位を替えた個別",
  ],
} as const;

type Say = (a: number | null, b: number | null, future: boolean) => string | null;

const TABLE: { a: number | null; b: number | null; future: boolean; want: string; check: string }[] = [
  { a: 12.5, b: 10, future: false, want: "最高気温は前年より 2.5℃ 高い", check: "S-1・S-2" },
  { a: 10, b: 12.5, future: false, want: "最高気温は前年より 2.5℃ 低い", check: "S-1・S-2" },
  { a: 22.14, b: 21.26, future: false, want: "最高気温は前年より 0.8℃ 高い", check: "S-3" },
  { a: 10.04, b: 9.96, future: false, want: "最高気温はどちらも 10.0℃", check: "S-4" },
  { a: 12.5, b: 10, future: true, want: "最高気温は前年より 2.5℃ 高い見込み", check: "S-5" },
  { a: 12.5, b: null, future: false, want: "前年の最高気温を確認できず、差は出せません", check: "S-6" },
  { a: null, b: 10, future: false, want: "この日の最高気温を確認できず、差は出せません", check: "S-6" },
];

/** 型「値から文」の確かめ。 */
export function checkSentence(say: Say): string[] {
  return TABLE.flatMap(({ a, b, future, want, check }) => {
    const got = say(a, b, future);
    return got === want ? [] : [`${check} ${a} と ${b}${future ? "（見込み）" : ""} は「${want}」のはずが ${JSON.stringify(got)}`];
  });
}
