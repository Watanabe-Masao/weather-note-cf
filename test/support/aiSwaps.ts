// AI の文の検査を確かめる「壊した言い換え」を、文を作る所の実際の出力から機械的に作る（段3 の最初の条件 3、SA-C-07）。
// 前の文の集まりは手で書いた 7 つで、検査を足したときに狙った型（側・最高と最低・下限・「同じ」）に偏っていた。
// ここでは、どの文にも同じ 3 つの壊し方を当てる：向きを 1 か所だけ逆に／数を 2 つ入れ替える／比べの相手の言葉を 2 つ入れ替える。
// どの壊し方が何件当たったかも返す（場面が種類を踏んだかを数える。返答 A 9 章の決まりの候補 4 の、AI の検査での形）。

export type SwapKind = "向き" | "数" | "相手";
export interface Swap {
  kind: SwapKind;
  text: string;
  what: string;
}

/** 向きの言葉と、その逆（長い言葉を先に）。 */
const OPPOSITE: [string, string][] = [
  ["上回", "下回"],
  ["高い", "低い"],
  ["高く", "低く"],
  ["高め", "低め"],
  ["多い", "少ない"],
  ["多く", "少なく"],
  ["多め", "少なめ"],
  ["上が", "下が"],
];
/** 比べの相手の言葉（長い言葉を先に）。 */
const SIDES = ["前年同曜日", "比較日", "対象日", "今日", "昨日", "明日", "先週", "来週", "1日前", "1週前", "1日後", "1週後", "ここ5年"];

const NUM = /\d+(?:\.\d+)?/g;

/** 文 1 つから、壊した言い換えを全部作る（元の文と同じになったものは外す）。 */
export function swapsOf(text: string): Swap[] {
  const out: Swap[] = [];
  // 向き：どちら向きの言葉も、1 か所ずつ逆に
  for (const [p, q] of OPPOSITE)
    for (const [from, to] of [
      [p, q],
      [q, p],
    ])
      for (let i = text.indexOf(from); i >= 0; i = text.indexOf(from, i + 1)) {
        // 「少ない」の中の「少な」を「多」と見ない：言葉の頭で切れているものだけ（「最高」の「高」は「高い」の形でないので当たらない）
        out.push({ kind: "向き", text: text.slice(0, i) + to + text.slice(i + from.length), what: `${from}→${to}（${i}文字目）` });
      }
  // 数：値の違う 2 つを入れ替える（日付の「12/6」は 2 つの数として扱わず、外す）
  const nums = [...text.matchAll(NUM)].filter((m) => text[m.index! - 1] !== "/" && text[m.index! + m[0].length] !== "/");
  for (let i = 0; i < nums.length; i++)
    for (let j = i + 1; j < nums.length; j++) {
      const a = nums[i]!;
      const b = nums[j]!;
      if (Number(a[0]) === Number(b[0])) continue;
      const t = text.slice(0, a.index!) + b[0] + text.slice(a.index! + a[0].length, b.index!) + a[0] + text.slice(b.index! + b[0].length);
      out.push({ kind: "数", text: t, what: `${a[0]}⇄${b[0]}` });
    }
  // 相手：文にある相手の言葉 2 つを入れ替える
  const found: { w: string; at: number }[] = [];
  for (const w of SIDES)
    for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) if (!found.some((f) => i < f.at + f.w.length && f.at < i + w.length)) found.push({ w, at: i });
  found.sort((p, q) => p.at - q.at);
  for (let i = 0; i < found.length; i++)
    for (let j = i + 1; j < found.length; j++) {
      const a = found[i]!;
      const b = found[j]!;
      if (a.w === b.w) continue;
      const t = text.slice(0, a.at) + b.w + text.slice(a.at + a.w.length, b.at) + a.w + text.slice(b.at + b.w.length);
      out.push({ kind: "相手", text: t, what: `${a.w}⇄${b.w}` });
    }
  return out.filter((s) => s.text !== text);
}
