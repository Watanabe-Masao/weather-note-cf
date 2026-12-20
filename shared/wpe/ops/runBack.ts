// 続きの数え方の芯（12/20 渡辺さん「続き型を 1 つに」：雨なしの続き agg.streak と、気温の続き day.run が同じ数え方を使う）。
// 日ごとの状態の並び（古い日 → 終わりの日）を、終わりの日からさかのぼって数える。状態は 3 つ：
//   true＝数える状態、false＝反対の状態（ここで止まり、その日が edge）、null＝分からない（数える状態だったかもしれない）。
// 答えの意味（agg.streak の契約と同じ。shared/wpe/ops/streak.ts の冒頭）：
//   n            終わりの日から、数える状態が確かな日だけの続き（分からない日に当たったらそこで止める）＝下限。
//   most・edge   反対の状態が確かな日（edge）の手前までの日数（分からない日も数える）＝上限。反対の日が無ければ持たない（上は開く）。
//   unknownDays  edge の次の日から終わりの日までの、分からない日の数（edge が無ければ全部）。
//   exact        edge があり、その後に分からない日が無い（n ＝ most）。

export interface RunBack {
  n: number;
  most?: number;
  edge?: string;
  unknownDays: number;
  exact: boolean;
}

export function runBack(days: readonly { t: string; state: boolean | null }[]): RunBack {
  let n = 0;
  let sure = true;
  let unknownDays = 0;
  let edge: string | null = null;
  let most = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    const { t, state } = days[i];
    if (state === false) {
      edge = t;
      break;
    }
    most++;
    if (state === null) {
      unknownDays++;
      sure = false;
    } else if (sure) n++;
  }
  return { n, ...(edge != null ? { most, edge } : {}), unknownDays, exact: edge != null && unknownDays === 0 };
}
