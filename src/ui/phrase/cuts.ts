// 画面に出す日本語を、どこで折ってよいか。決めるのはここ 1 か所（2026-12-25 渡辺さん「個別で修正を重ねていますが仕組みで解決できませんか？」）。
// 文節の切れ目（BudouX）に幅の無い印（U+200B）を入れ、CSS の word-break: keep-all（styles.css の body）で、印の所だけで折る。
// 文字は変えない：印を抜けば元の文に戻る。印を入れるのは描く直前（jsx-runtime.ts）だけなので、文を作る側・比べる側は印を見ない。
import { jaModel, Parser } from "budoux";
import { JOIN } from "./join";

export const BREAK = "\u200B";
const JA = /[\u3040-\u30ff\u3400-\u9fff]/;
/** この字のあとでは折ってよい（句読点・並び・範囲）。Safari の keep-all は句読点のあとの扱いが版で違うので、必ず印を入れる。 */
const AFTER = "、。・／〜：";
const OPEN = "（「『［";
/** この前では折ってよいと決めておく言葉。BudouX は「晴れのち一時曇り」「今日ここまでの最低」を大きな 1 つの塊と読む。 */
const BEFORE = /のち|時々|一時|ここまで|(?<=ここまでの)[^の]/g;
/** この字のあとでは折らない（数の途中・数と単位・かっこの頭・符号）。 */
const NOT_AFTER = /[\d.（「『［＋−+\-±約]/;
/** この字の前では折らない（行の頭に来ない字・単位の記号）。 */
const NOT_BEFORE = /[、。・）」』］％%℃ー〜：:／ぁぃぅぇぉっゃゅょァィゥェォッャュョ\s]/;

/** 数と、それを受ける言葉の間の空白（「21:20 まで」）：折れない空白にして、数だけを行に残さない（12/25 渡辺さんの iPhone の録画）。項目の名前と数の間（「降水 40%」）も同じ。長さは変わらない。 */
const HELD = /(?<=\d) (?=まで|から|ごろ|以上|以下|未満)|(?<=最高|最低|平均|降水|確率|向き) (?=[+＋−-]?\d)/g;
export const hold = (s: string): string => s.replace(HELD, "\u00a0");

const parser = new Parser(jaModel);
const KEEP = 4000;
const cache = new Map<string, readonly number[]>();

function find(s: string): readonly number[] {
  if (!JA.test(s) || s.includes(BREAK)) return []; // もう印のある文（組み立てのときに区切った暦の本文など）は、そのまま
  const at = new Set<number>();
  let i = 0;
  for (const chunk of parser.parse(s)) {
    if (i > 0) at.add(i);
    i += chunk.length;
  }
  for (let k = 1; k < s.length; k++) {
    const a = s[k - 1]!;
    const b = s[k]!;
    if (AFTER.includes(a)) at.add(k);
    if (NOT_AFTER.test(a) || NOT_BEFORE.test(b)) at.delete(k);
    if (OPEN.includes(b) && !OPEN.includes(a)) at.add(k);
  }
  for (const m of s.matchAll(BEFORE)) if (m.index > 0 && JA.test(s[m.index - 1]!)) at.add(m.index);
  for (const m of s.matchAll(HELD)) at.delete(m.index + 1); // 折れない空白のすぐ後にも印を残さない
  for (const w of JOIN) for (let p = s.indexOf(w); p >= 0; p = s.indexOf(w, p + 1)) for (let k = p + 1; k < p + w.length; k++) at.delete(k);
  return [...at].sort((x, y) => x - y);
}

/** 折ってよい所（文字の番号。その字の前で折る）。同じ文は 1 度だけ調べる。 */
export function cutsOf(s: string): readonly number[] {
  const hit = cache.get(s);
  if (hit) return hit;
  const out = find(s);
  if (cache.size >= KEEP) cache.clear();
  cache.set(s, out);
  return out;
}
