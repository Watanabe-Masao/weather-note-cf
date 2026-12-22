// 本文を文節の切れ目でだけ折る（12/22 渡辺さん「B. BudouX を組み立てのときだけ使う」）。
// 候と節気の話は決まった文なので、組み立てのときに BudouX（Google、Apache-2.0）で文節を区切り、切れ目に U+200B（幅の無い空白）を入れる。
// 画面の側は word-break: keep-all で、この切れ目と句読点のあとでだけ折る（src/koyomi/koyomi.css）。アプリの重さは増えない。
// 比べた案（12/22）：画面で動かす（最初に読む JS が約 14kB 増える）／CSS の word-break: auto-phrase（iPhone の Safari が未対応）／
// ブラウザの Intl.Segmenter（「鶡|鳥|不|鳴」のように漢字の名前を 1 字ずつ割る）。
// 試験（vitest）はこの変換を通らない（vitest.config.ts は vite.config.ts の plugins を読まない）。変換そのものは test/koyomi-phrase-breaks.test.ts。
import { loadDefaultJapaneseParser } from "budoux";

const parser = loadDefaultJapaneseParser();
export const BREAK = "\u200B";
/** 本文として区切る欄（候の段・暦の小さな話・節気の話の text、糸の一行 turn）。名前・題・出典は区切らない。 */
const FIELD = /(\b(?:text|turn): ")((?:[^"\\]|\\.)*)(")/g;
/** 短い行（「［歌］」の印など）は区切らない。 */
const MIN = 12;

const OPEN = "（「『［";
const CLOSE = "）」』］";
/**
 * 1 行を文節で区切る。かっこの中（読み・候の名前・歌）では切らない：BudouX は「（う|つぼぐさ）」のように読みの中を割ることがあるので、
 * かっこが閉じるまでの切れ目は捨てる（12/22 見直しの文書の注意）。
 */
export function breakLine(line: string): string {
  if (line.length < MIN) return line;
  let depth = 0;
  let out = "";
  for (const chunk of parser.parse(line)) {
    if (out && depth === 0) out += BREAK;
    out += chunk;
    for (const c of chunk) depth = Math.max(0, depth + (OPEN.includes(c) ? 1 : CLOSE.includes(c) ? -1 : 0));
  }
  return out;
}

/** ソースの中の text・turn の文字列を、行（\n）ごとに区切り直す。 */
export function breakSource(src: string): string {
  return src.replace(FIELD, (_m, head: string, body: string, tail: string) => head + body.split("\\n").map((l) => breakLine(l).replaceAll(BREAK, "\\u200B")).join("\\n") + tail);
}

/** 区切る対象のファイル：候の話と節気の話。 */
export const PHRASE_FILES = /\/src\/koyomi\/(?:kouNotes\/(?:fuyu|kan|haru|natsu|aki)|kouNotes|sekkiNotes)\.ts$/;
