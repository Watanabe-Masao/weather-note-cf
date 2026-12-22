// 本文を文節の切れ目でだけ折る（12/22 渡辺さん「B. BudouX を組み立てのときだけ使う」）。
// 候と節気の話は決まった文なので、組み立てのときに BudouX（Google、Apache-2.0）で文節を区切り、切れ目に U+200B（幅の無い空白）を入れる。
// 画面の側は word-break: keep-all で、この切れ目と句読点のあとでだけ折る（src/koyomi/koyomi.css）。アプリの重さは増えない。
// 比べた案（12/22）：画面で動かす（最初に読む JS が約 14kB 増える）／CSS の word-break: auto-phrase（iPhone の Safari が未対応）／
// ブラウザの Intl.Segmenter（「鶡|鳥|不|鳴」のように漢字の名前を 1 字ずつ割る）。
// 試験（vitest）はこの変換を通らない（vitest.config.ts は vite.config.ts の plugins を読まない）。変換そのものは test/koyomi-phrase-breaks.test.ts。
import { loadDefaultJapaneseParser } from "budoux";

const parser = loadDefaultJapaneseParser();
export const BREAK = "\u200B";
/**
 * 区切る文字列：対象のファイルの中の、句点（。）のある文字列リテラル全部（"…" と `…`）。欄の名前で選ばない
 * （名前で選ぶと、`text: SAME`・`text: \`${SAME}…\``・scene／find の並び・節気の一言が黙って漏れる）。alt（挿絵の説明）だけは外す。
 */
const LITERAL = /(\balt:\s*)?("(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`)/g;
/** 印の行（「［歌］」）は区切らない。 */
const MARK = /^［[^］]*］$/;
/** BudouX が語の途中に切れ目を入れる語。二つの辞書（IPADIC・UniDic）で「語の途中」と出た所から手で選んだ。話を足したら見直す。 */
export const JOIN = ["日の入り", "日の出", "はためく", "ほろ苦い", "明るい", "もう一度", "たなび", "さなぎ", "ぽつぽつ", "にわか雨", "言い替え", "刈り取", "遠のき", "ところどころ", "盛り上が", "みみず", "刈り入れ", "やって来", "かまきり", "かたまり", "ぶら下が", "とどまっ", "うつぼぐさ", "立ちのぼ", "へこみ", "かたど", "たくわえ", "もぐり", "もう少し", "言い当て", "間もなく", "木の葉", "菜の花", "めでたい", "におい", "もうすぐ", "か月", "はね返さ", "にくく", "移り変わ", "湿り気", "ぱらぱら", "はみ出し", "張り出し", "生み出し", "飛び立ち", "持ち上が", "泥のはね", "かごの", "きのう", "手ぬぐい", "つっかい棒"];
/** これより長い文節には、助詞のあとの漢字・カタカナの前に控えの切れ目を足す（長い文節がまるごと次の行へ送られて、行が大きく空くのを減らす）。 */
const LONG = 7;

const OPEN = "（「『［";
const CLOSE = "）」』］";
/** 切らない範囲（かっこの中と JOIN の語）の内側か。 */
function insideOf(line: string): (i: number) => boolean {
  const keep: [number, number][] = [];
  for (const w of JOIN) for (let i = line.indexOf(w); i >= 0; i = line.indexOf(w, i + 1)) keep.push([i, i + w.length]);
  const open: number[] = [];
  [...line].forEach((c, i) => {
    if (OPEN.includes(c)) open.push(i);
    else if (CLOSE.includes(c)) {
      const a = open.pop();
      if (a != null) keep.push([a, i + 1]);
    }
  });
  return (i) => keep.some(([a, b]) => i > a && i < b);
}

/**
 * 1 行を文節で区切る。かっこの中（読み・候の名前・歌）と JOIN の語の中では切らない。
 * 読点・句点のあとには必ず切れ目を入れる：Safari の keep-all は、句読点のあとで折るかどうかが版で違う（WebKit bug 312099・327360）。
 */
export function breakLine(line: string): string {
  if (MARK.test(line)) return line;
  const inside = insideOf(line);
  const at = new Set<number>();
  let i = 0;
  for (const chunk of parser.parse(line)) {
    if (i > 0) at.add(i);
    if (chunk.length >= LONG)
      for (let k = 2; k <= chunk.length - 2; k++) if (/[をにはがでともへ]/.test(chunk[k - 1]) && /[\u3400-\u9FFF々ァ-ヶ「]/.test(chunk[k])) at.add(i + k);
    i += chunk.length;
  }
  for (let k = 1; k < line.length; k++) if ("、。".includes(line[k - 1]) && !CLOSE.includes(line[k])) at.add(k);
  return [...line].map((c, k) => (at.has(k) && !inside(k) ? BREAK : "") + c).join("");
}

/** ソースの中の本文の文字列を、行（\n）と差し込み（${…}）を保ったまま区切り直す。 */
export function breakSource(src: string): string {
  return src
    .split("\n")
    .map((row) =>
      /^\s*(?:\/\/|\/?\*)/.test(row)
        ? row
        : row.replace(LITERAL, (m, alt: string | undefined, lit: string) =>
            alt || !/[。？]/.test(lit) ? m : lit[0] + lit.slice(1, -1).split(/(\\n|\$\{[^}]*\})/).map((l, i) => (i % 2 || !l ? l : breakLine(l).replaceAll(BREAK, "\\u200B"))).join("") + lit[0],
          ),
    )
    .join("\n");
}

/** 区切る対象のファイル：候の話・節気の話・昼の光の一瞬・共有の一文（sources.ts の SAME_NAME）。 */
export const PHRASE_FILES = /\/src\/koyomi\/(?:kouNotes\/(?:fuyu|kan|haru|natsu|aki|sources)|kouNotes|sekkiNotes|sekkiLight|koyomiAsk)\.ts$/;
