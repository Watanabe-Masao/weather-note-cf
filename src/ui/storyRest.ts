// 満月の物語を途中で止めたとき、どこで落ち着くか（12/22 渡辺さん「途中で止まりましたね」：iPhone で、文が半分浮かんだ所で止まって
// いた）。文が出かけの所で止めたら、その一区切り（句読点まで）が出きる所まで朗読の速さで進めて止める
// （節の終わりまで待つと、行の多いページで 10 秒近く進み続ける）。消えかけの所なら、消える前へ少し戻す。
// 文の無い所（絵だけの間）で止めたときは、そのまま（止めたのに長く進み続けないように）。
import type { BookDirection, PageTimes } from "../design/story/direction";

/** 文の一区切り（読点・句点まで）が、出はじめ・出きる・消えはじめ・消えきる位置（スクロールの px）と、出る間の速さ（px/秒）。 */
export type TextSpot = { start: number; full: number; out: number; gone: number; rate: number };

/** 秒で決める本の、一区切りごとの位置。px(i, t) は、ページ i の区間の頭から t 秒の位置。 */
export function textSpots(book: Pick<BookDirection, "pages" | "title">, times: PageTimes[], px: (page: number, sec: number) => number): TextSpot[] {
  const spots: TextSpot[] = [];
  const add = (i: number, start: number, full: number, out: number, gone: number) => {
    const [a, b] = [px(i, start), px(i, full)];
    spots.push({ start: a, full: b, out: px(i, out), gone, rate: (b - a) / Math.max(0.05, full - start) });
  };
  times.forEach((t, i) => {
    const last = i === times.length - 1;
    const text = book.pages[i].units.flatMap((u) => [...u.text]);
    for (let k = 0; k < t.chars.length; ) {
      const from = k;
      while (k < t.chars.length - 1 && !"、。，！？".includes(text[k]) && t.chars[k + 1].out === t.chars[from].out) k++;
      const cs = t.chars.slice(from, ++k);
      const out = cs[0].out;
      // 字は順に出るので、最後の字が出きれば全部出ている。
      const end = cs[cs.length - 1];
      const full = end.at + end.fade;
      const fade = book.pages[i].fadeOut;
      // ページの最後の節は、次のページの頭で消える（最後のページだけ、同じ区間の中で消える）。
      const gone = out !== undefined ? px(i, out + (cs[0].outFade ?? 0)) : last ? px(i, t.fadeStart + fade) : px(i + 1, fade);
      add(i, cs[0].at, full, out ?? t.fadeStart, gone);
    }
    if (last && book.title) {
      const start = t.fadeStart + book.pages[i].fadeOut + book.title.gap;
      const full = start + book.title.fadeIn;
      add(i, start, full, full + book.title.hold, px(i, full + book.title.hold + book.title.fadeOut));
    }
  });
  return spots;
}

/** y で止めたとき、落ち着く位置と、そこまでの秒。動かさなくてよければ undefined。 */
export function restAt(spots: TextSpot[], y: number): { to: number; seconds: number } | undefined {
  let to = y;
  let seconds = 0;
  for (const s of spots) {
    // 次の区切りが重なって出はじめていたら、それも出きるまで。
    if (to > s.start + 1 && to < s.full - 1) {
      seconds += (s.full - to) / Math.max(1, s.rate);
      to = Math.min(s.full + 0.5, s.out);
    } else if (to > s.out + 1 && to < s.gone - 1) return { to: Math.max(s.out, s.full), seconds: 0.35 };
  }
  return to === y ? undefined : { to, seconds: Math.max(0.3, seconds) };
}
