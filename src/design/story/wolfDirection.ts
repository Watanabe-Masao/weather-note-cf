// ウルフムーンの演出：文の出し方と時間を秒で決める（direction.ts の共通の機構に、この作品の値を渡す）。
// 芯は「ひとつの声に、仲間が声を重ねる」。声は 4 ページの中で始まって終わり、5 ページは静けさに戻る。
// 本文の空の行（節の区切り、2026-12-22 渡辺さんの確定稿）で、前の節を消して絵を見せてから次の節を出す。
import { type BookDirection, type PageDirection, type TextUnit, unitsOf } from "./direction";

/** 場面（WolfWorld）と同じ値で置く秒。 */
export const WOLF_TIMES = {
  /** 4P・5P の絵が先の秒（場面の時計と同じ値）。 */
  intro4: 3.4,
  intro5: 3.8,
  /** 3P「そのむこうに」の前：斜面をのぼりきって、尾根のむこうの月が見えてくる間（現象が先）。 */
  crest: 2.4,
  /** 4P「わかいオオカミも」の前：若いオオカミが頭を上げる間。 */
  join: 1.6,
  /** 4P 作品名の前：群れを引いて、声が重なったまま約 1 秒おく。 */
  chorus: 2.8,
  /** 4P 作品名を読む秒。この間に一頭ずつ頭を下ろす（声は 4P で終わる。時刻は作品名と独立、WolfWorld の LOWER_AT）。 */
  name: 3.8,
  /** 節を消す秒。 */
  clear: 0.6,
  /** 5P の最後の節が浮かぶ秒・読む秒・消える秒と、文が消えてから 2 頭から谷へ引いて静かに残る秒（案②、12/22 決定）。 */
  lastIn: 0.6,
  lastRead: 2.4,
  lastOut: 0.8,
  pull: 3.2,
  stay: 1.4,
} as const;

const PAGE: Pick<PageDirection, "intro" | "readHold" | "fadeOut" | "picture">[] = [
  { intro: 1.6, readHold: 2.0, fadeOut: 0.7, picture: 0.8 }, // 1 昼の谷
  { intro: 1.0, readHold: 2.0, fadeOut: 0.6, picture: 0.8 }, // 2 雪をほる
  { intro: 1.6, readHold: 2.6, fadeOut: 0.8, picture: 1.0 }, // 3 尾根へ。月
  { intro: WOLF_TIMES.intro4, readHold: WOLF_TIMES.name, fadeOut: 0.8, picture: 2.0 }, // 4 最初の一頭が先。声がやんで、文も消えた群れを 2 秒
  { intro: WOLF_TIMES.intro5, readHold: WOLF_TIMES.lastRead, fadeOut: WOLF_TIMES.lastOut, picture: 1.6 }, // 5 夜の谷
];

function rule(page: number) {
  return (line: string, index: number): Omit<TextUnit, "text"> => {
    const T = WOLF_TIMES;
    const clear = (gap: number, hold = 1.2) => ({ fadeOut: T.clear, gap, hold });
    if (/^ざく/.test(line)) return { mode: "char", pauseBefore: 0, charInterval: 0.16, fadeIn: 0.25 };
    if (/^そのむこう/.test(line)) return { mode: "phrase", pauseBefore: 0, fadeIn: 0.6, clearBefore: clear(T.crest) };
    if (page === 3 && /^わかい/.test(line)) return { mode: "phrase", pauseBefore: 0, fadeIn: 0.6, clearBefore: clear(T.join) };
    if (/^ウルフムーン。$/.test(line)) return { mode: "line", pauseBefore: 0, fadeIn: 1.0, clearBefore: clear(T.chorus) };
    // 5P「わかいオオカミは」：寄りはじめてから（1.4 秒の間に、谷から 2 頭へ）。
    if (page === 4 && /^わかい/.test(line)) return { mode: "phrase", pauseBefore: 0, fadeIn: T.lastIn, clearBefore: clear(1.4) };
    return { mode: "phrase", pauseBefore: index ? 0.4 : 0, fadeIn: page >= 2 ? T.lastIn : 0.4 };
  };
}

export function wolfDirection(pages: string[][]): BookDirection {
  return {
    pages: pages.map((lines, i) => ({ ...PAGE[Math.min(i, PAGE.length - 1)], units: unitsOf(lines.join("\n"), rule(i)) })),
    frameGap: WOLF_TIMES.pull + WOLF_TIMES.stay,
    frame: 1.8,
  };
}
