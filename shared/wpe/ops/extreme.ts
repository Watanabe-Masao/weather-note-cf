// 期間のいちばん低い・高い値（2026-12-18 渡辺さん：天気の窓の派生案 7「記録に近づくこと」の土台。例：12/1 からの最低気温のいちばん低い値 0.2℃）。
// 研究は要らない（観測した値の最小・最大を取るだけ）。品質は試験（golden・わざと壊す）で確かめる。
// 既にある物との境目：standing.stats も lo・hi を返すが、表示の桁に丸めてからで、欠けの保証を持たない（立ち位置の物差し）。
// ここは丸めず、欠けがあれば保証を弱める（下の契約）。順位（standing.rank）は点の順位で、ここは値だけ。
//
// 意味の契約（数-1）：
//   入力：日の系列（agg.* と同じ。選んだ日々でもよい：最小・最大は日の並びに依らない）。期間は呼ぶ側（「今朝」と比べるなら今日を入れない）。
//   lowest：1＝いちばん低い値、0＝いちばん高い値。
//   答え（claim）：v 値、t その日（同じ値が何日かあれば、いちばん早い日）、same 同じ値の日の数、unknownDays 分からない日（欠測・資料不足・品質の外・打ち切り・向きの合わない保証）、
//                  expected 予定の日、used 使った日（候補にした日）、limited そのうち保証つきの値の日。
//   3 つの場合：
//     そろったとき → 確定の値。
//     欠けか保証つきの値があるとき → いちばん低い値は上限（upper：["v"]。分からない日がもっと低かったかもしれない）、いちばん高い値は下限（lower：["v"]）。
//     使える日が 0 → 足りない（出さない）。
//   差（「今冬最低まで あと 0.6℃」）は呼ぶ側が作る。v が上限なら、本当の最低はもっと低いかもしれないので、差は「少なくとも」になる（向きを取り違えない）。
//   打ち切りの値は外す（agg.* と同じ、慎重な側）。値は丸めない（見せる桁は呼ぶ側）。
//   値の保証（Point.limit、R4-01 の恒久・12/18 渡辺さん「速報は除外でなく上限・下限として使う」）：0 時の締めの前の速報は、系列が
//     最低に upper（本当の最低はこれ以下）、最高に lower（これ以上）を付ける（shared/closing.ts）。
//     いちばん低い値を探すとき、upper の日は値として候補に入れ、答えを上限にする（その日の本当の最低はもっと低いかもしれない）。
//     向きの合わない保証（いちばん低い値を探すのに lower の日）は、その値から言えることが無いので分からない日。
//     いちばん高い値を探すときは逆（lower の日を候補に、upper の日は分からない日）。limited は保証つきの値を候補にした日の数。
//   準正常（気象庁の表の「)」）は品質で、値の保証とは別なので、ふだんの日と同じに使う（品質は Finding.quality に数が残る）。
//   記録との比べに使うので、終わっていない日を期間に入れない（言葉の成立条件の共通仕様 第 3 版 10.4・WT-22）：
//     EX-01 予報の行（pending）が入っていれば断る（今日の予報の最低を記録に混ぜない）。
//     EX-02 期間の終わり（frame.to）が取得の時点（asOf.cutoff）より後なら断る（今日を期間に入れると「近づいた」と「更新した」を分けられない）。
import { defineOp, type Point } from "../op";

/** 候補にする日：保証の無い値と、探す向きに合う保証の値（いちばん低い値なら upper、高い値なら lower）。 */
const candidates = (pts: readonly Point[], low: boolean) => pts.filter((x) => !x.limit || x.limit === (low ? "upper" : "lower"));

export const aggExtreme = defineOp({
  id: "agg.extreme",
  version: 2,
  stage: 1,
  label: "いちばん低い・高い値",
  unit: "（系列の単位）",
  grain: "1d",
  // 材料は今は気温だけ（使う意味が最低・最高気温だけ。ほかは使う所ができたときに足す）
  needs: ["day.min", "day.max"],
  time: ["min", "max"],
  params: { lowest: { value: 1, unit: "（0 か 1）", basis: "1＝低い・0＝高い", min: 0, max: 1, int: true } },
  enough: (pts, p) => (candidates(pts, p.lowest === 1).length >= 1 ? null : { have: 0, need: 1, of: "日" }),
  compute: (pts, p, s) => {
    if (s.points.some((x) => "none" in x.val && x.val.none === "pending")) throw new Error("agg.extreme：予報の行がある");
    if (s.frame && s.asOf && s.asOf.cutoff.slice(0, 16) < `${s.frame.to.slice(0, 10)}T00:00`) throw new Error(`agg.extreme：期間の終わり ${s.frame.to.slice(0, 10)} は取得の時点で終わっていない`);
    const low = p.lowest === 1;
    const use = candidates(pts, low);
    let best = use[0];
    for (const x of use) if (low ? x.v < best.v : x.v > best.v) best = x;
    const first = use.filter((x) => x.v === best.v).sort((a, b) => (a.t < b.t ? -1 : 1));
    const unknownDays = s.points.length - use.length;
    const limited = use.filter((x) => x.limit).length;
    const claim = { v: best.v, t: first[0].t, same: first.length, unknownDays, expected: s.points.length, used: use.length, limited };
    return { claim, ...(unknownDays || limited ? (low ? { upper: ["v"] } : { lower: ["v"] }) : {}), __full: true };
  },
});
