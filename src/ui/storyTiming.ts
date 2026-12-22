// 満月の物語の時間（場面の拍・演出の秒）と、スクロールの位置の写し。画面（MoonStory.tsx）と、途中で止めたときの落ち着く所
// （storyRest.ts）の両方が使う（12/22 MoonStory.tsx から分けた。中身は同じ）。
import { type BookDirection, type PageTimes, pageTimes as directedTimes } from "../design/story/direction";
import { glideFrac } from "./storyPager";

/**
 * 各コマで止まる所（コマの頭から 0〜1）。文が出そろい（〜0.6）、絵の動きが落ち着いた（場面の動きは 0.75 までに終える、
 * docs/moon-story.md 5章）あと、文が消えはじめる（0.84）前（11/20 22:06 渡辺さん「止まる所が描画とリンクしていない」）。
 */
export const BEAT_REST = 0.78;

/** 場面の時間（コマの番号 i ＋ コマの中の 0〜1）を、スクロールの割合（0〜1）に。 */
export function beatToProgress(w: number[], time: number): number {
  const total = w.reduce((a, b) => a + b, 0) || 1;
  const i = Math.max(0, Math.min(w.length - 1, Math.floor(time)));
  const before = w.slice(0, i).reduce((a, b) => a + b, 0);
  return Math.min(1, (before + (time - i) * (w[i] ?? 0)) / total);
}
/** スクロールの割合（0〜1）を、場面の時間に（beatToProgress の逆）。 */
export function progressToBeat(w: number[], p: number): number {
  const total = w.reduce((a, b) => a + b, 0) || 1;
  let x = Math.max(0, Math.min(1, p)) * total;
  for (let i = 0; i < w.length; i++) {
    if (x <= w[i] || i === w.length - 1) return i + Math.min(1, x / (w[i] || 1));
    x -= w[i];
  }
  return w.length;
}

/**
 * 文の出し方と時間を秒で決める本（第2次品質改善、11/26 確定。場面が direction を持つ本＝ビーバームーン・コールドムーン）。ページ i の区間は、
 * 一つ前の止まる所（i−1＋BEAT_REST）から、そのページの止まる所（i＋BEAT_REST）まで（最初のページは場面の頭から）。
 * 自動で運ぶときの速さの形（DIR_GLIDE：初めに加速、終わりに減速、間は一定）を storyPager と同じ式（glideFrac）で写すので、
 * 区間の中の秒がそのまま拍になる（自動で読むとき、字は決めた秒どおりに出る）。重みはどのコマも 1（指で送る量もそろう）。
 */
export const DIR_GLIDE = { a: 0.4, b: 0.8 };
export interface Directed extends BookDirection {
  times: PageTimes[];
  secs: number[];
}
export function directedPlan(book: BookDirection): Directed {
  const { pages, title, frame, frameGap = 0 } = book;
  const n = pages.length;
  const times = pages.map((d, i) => {
    const lead = i ? pages[i - 1].fadeOut + pages[i - 1].picture : 0;
    const last = i === n - 1;
    // 最後のページは、文が消えたあと（作品名・）額縁・絵だけまで同じ区間に入れる。
    const tail = last ? (title ? title.gap + title.fadeIn + title.hold + title.fadeOut : 0) + frameGap + frame + d.picture : 0;
    return directedTimes(d, lead, last, tail);
  });
  return { ...book, times, secs: times.map((t) => t.total) };
}
/** ページ i の区間の頭から t 秒の、場面の拍。 */
export function segBeat(D: Directed, i: number, t: number): number {
  const start = i ? i - 1 + BEAT_REST : 0;
  const f = glideFrac(t, D.secs[i] ?? 1, i ? DIR_GLIDE.a : 0, DIR_GLIDE.b);
  return start + f * (i + BEAT_REST - start);
}
