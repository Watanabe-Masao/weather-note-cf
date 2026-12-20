// 月の報告の続いた日数（12/21 外部レビュー CNT-R02）。日ごとの状態は shared/wpe/publicPeriod.ts の DayState（数えと同じ採否）。
import { addDays } from "./dates";

/**
 * いちばん長く続いた日（月の報告の「雨がいちばん続いたのは」「晴れがいちばん続いたのは」）。12/21 外部レビュー CNT-R02：前は画面が
 * 予報の行も含めた行を自前に判定し、同じ月の日数（台帳の数え）と採否が食い違った。ここは数えと同じ日ごとの状態（DayState）だけを受ける。
 * 終わりの日からさかのぼる続き（runBack、agg.streak）とは別の問い：こちらは期間の中のどこで最も長く続いたか。
 *   n・from・to  成立が確かな日だけの、いちばん長い続き（日付が飛べば切る。不明の日でも切る）。
 *   exact        期間に不明の日が無い（n が確かな最長）。不明の日があれば、n は最長の下限（「少なくとも」）。
 */
export interface LongestRun {
  n: number;
  from: string;
  to: string;
  exact: boolean;
}

export function longestRun(days: readonly { t: string; state: boolean | null }[]): LongestRun {
  let best = { n: 0, from: "", to: "" };
  let n = 0;
  let from = "";
  days.forEach(({ t, state }, i) => {
    if (n && addDays(days[i - 1].t, 1) !== t) n = 0;
    if (state === true) {
      if (!n) from = t;
      n++;
      if (n > best.n) best = { n, from, to: t };
    } else n = 0;
  });
  return { ...best, exact: days.every((d) => d.state !== null) };
}
