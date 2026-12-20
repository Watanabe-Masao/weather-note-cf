// 前の日より下がった（上がった）日の続き（2026-12-20 渡辺さん「続き型を 1 つに」：「最高気温は 11/7 から 3 日つづけて下がっている」）。
// 雨なしの続き（agg.streak）と同じ数え方の芯（./runBack.ts）を使い、日の状態だけを前の日との差（day.delta の dayStepsOf）から作る。
//
// 意味の契約（数-1）：
//   入力：day.delta と同じ日の系列（day.max・day.min・day.temp、期間の毎日 1 点、行の無い日は欠測）。系列の最初の日は「前の日」としてだけ使う。
//   日の状態（step ごと。差は dayStepsOf のまま＝0.1 に丸めてから引く、N9）：
//     up＝0 のとき：下がった（down）＝数える状態、上がった（up）＝反対、同じ（same、差 0）＝反対（12/20 渡辺さん「続きを切る」）。
//     up＝1 のとき：上がった＝数える状態、下がった・同じ＝反対。
//     分からない step（資料不足・速報・疑問値・予報の行・前の日が分からない など、dayStepsOf の why）＝分からない。
//   答え（claim、agg.streak と同じ形）：
//     n      確かに続いた step の数（＝前の日より下がった日の数）＝下限。「3 日つづけて下がった」は n＝3（値は 4 日分）。
//     most・edge  反対の状態が確かな step の日（edge）と、その手前までの数（上限）。edge の日の値が、続きの始まりの値（「11/7 から」の 11/7）。
//     unknownDays  edge の次の日から終わりの日までの、分からない step の数。expected＝step の数、used＝分かった step の数。
//   3 つの場合：そろったとき（edge があり、その後に分からない step が無い）→ 確定 n＝most。欠けがあるとき → 下限（edge があれば most が上限）。
//     足りないとき（系列が 2 日に満たない＝step が無い）→ 足りない。分かった step が 1 つも無いときは n＝0 の下限（「続いていない」と言わない）。
//   日は続いていること・終わりの日は期間の最後の日・終わりの日が取得の時点で終わっていること：agg.streak と同じに断る（投げる）。
//   予報の日を混ぜない：予報の行は分からない step（観測の続きに予報を入れない。agg.streak R4-06 と同じ）。
import { defineOp } from "../op";
import { dayStepsOf } from "./dayDelta";
import { runBack } from "./runBack";

const nextDay = (t: string) => new Date(Date.parse(`${t}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

export const dayRun = defineOp({
  id: "day.run",
  version: 1,
  stage: 1,
  label: "前の日より下がった（上がった）日の続き",
  unit: "日",
  grain: "1d",
  needs: ["day.max", "day.min", "day.temp"],
  time: ["max", "min", "mean"],
  doubtful: "exclude",
  uses: ["day.delta@1"],
  params: {
    up: { value: 0, unit: "（0 か 1）", basis: "0＝下がった日・1＝上がった日の続き", min: 0, max: 1, int: true },
  },
  enough: (_pts, _p, s) => (s.points.length >= 2 ? null : { have: s.points.length, need: 2, of: "日（前の日と見ている日）" }),
  compute: (_pts, p, s) => {
    const end = s.points[s.points.length - 1].t;
    if (s.frame && nextDay(end) !== s.frame.to.slice(0, 10)) throw new Error(`day.run：終わりの日 ${end} が期間の最後でない`);
    if (s.asOf && s.asOf.cutoff.slice(0, 16) < `${nextDay(end)}T00:00`) throw new Error(`day.run：${end} は取得の時点で終わっていない`);
    const want = p.up === 1 ? "up" : "down";
    const steps = dayStepsOf(s);
    const r = runBack(steps.map((x) => ({ t: x.t, state: x.d === null ? null : x.dir === want })));
    const used = steps.filter((x) => x.d !== null).length;
    const claim = { n: r.n, ...(r.edge != null ? { most: r.most, edge: r.edge } : {}), unknownDays: r.unknownDays, expected: steps.length, used };
    return { claim, ...(r.exact ? {} : { lower: ["n"], ...(r.edge != null ? { upper: ["most"] } : {}) }), __full: true };
  },
});
