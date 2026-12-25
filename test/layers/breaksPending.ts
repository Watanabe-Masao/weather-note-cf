// まだ違反が残る決まりの、壊して確かめる記録（読み方は breaks.ts）。決まりが rules.ts に移ったら、その分も breaks.ts へ移す。
import type { Break } from "./breaks";

export const PENDING_BREAKS: readonly Break[] = [
  {
    id: "B11",
    how: "主張（状態）が、文を持って返す",
    rules: ["state.sentence"],
    edits: [
      { file: "shared/claims/usualTemp.ts", after: "\nexport const zzSentence = (up: boolean) => (up ? \"今日は昨日より高くなりました\" : \"今日は昨日より低くなりました\");\n" },
    ],
  },
  {
    id: "B13",
    how: "主張（状態）が、言葉の境目 WORD_BOUNDS を読む",
    rules: ["state.wordBounds"],
    edits: [
      { file: "shared/claims/usualTemp.ts", before: "import { WORD_BOUNDS as zzw } from \"../wpe/ledger\";\n", after: "\nexport const zzWb = (d: number) => d < zzw.nearSame;\n" },
    ],
  },
  {
    id: "B16",
    how: "画面が、X1 の差の計算を直に呼ぶ",
    rules: ["screen.calc"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", before: "import { shownDiff as zzs } from \"../../../shared/x1/question\";\n", after: "\nexport const zzSd = zzs;\n" },
    ],
  },
  {
    id: "B19",
    how: "画面が、shared の別のファイルを挟んで WPE の内部を読む",
    rules: ["screen.calc"],
    edits: [
      { file: "shared/zzOp.ts", create: "export { run } from \"./wpe/op\";\n" },
      { file: "src/ui/todayAnswer/maxLines.ts", before: "import { run as zzr } from \"../../../shared/zzOp\";\n", after: "\nexport const zzU = zzr;\n" },
    ],
  },
  {
    id: "D39",
    how: "画面：X1 を呼ばず、行の値を自分で引いて線を引く",
    rules: ["screen.diff"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (a: { max: number }, b: { max: number }) => a.max - b.max >= 1;\n" },
    ],
  },
  {
    id: "D40",
    how: "画面：値を変数に取ってから比べる",
    rules: ["screen.diff"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (a: { max: number }, b: { max: number }) => {\n  const p = a.max;\n  const q = b.max;\n  return p > q;\n};\n" },
    ],
  },
  {
    id: "D41",
    how: "画面：見張りの語に無い文を書く（今日は暖かい）",
    rules: ["screen.words"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (yes: boolean) => (yes ? \"今日は暖かい\" : null);\n" },
    ],
  },
  {
    id: "D42",
    how: "画面：見張りの語に無い文を書く（夕方から冷え込みます）",
    rules: ["screen.words"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (yes: boolean) => (yes ? \"夕方から冷え込みます\" : null);\n" },
    ],
  },
  {
    id: "D43",
    how: "画面：見張りの語に無い文を書く（大雨です）",
    rules: ["screen.words"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (yes: boolean) => (yes ? \"大雨です\" : null);\n" },
    ],
  },
  {
    id: "D44",
    how: "画面：見張りの語に無い文を書く（昼すぎにやみます）",
    rules: ["screen.words"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (yes: boolean) => (yes ? \"昼すぎにやみます\" : null);\n" },
    ],
  },
  {
    id: "D45",
    how: "画面：見張りの語に無い文を書く（15時がピークです）",
    rules: ["screen.words"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (yes: boolean) => (yes ? \"15時がピークです\" : null);\n" },
    ],
  },
  {
    id: "D46",
    how: "画面：見張りの語に無い文を書く（3日連続です）",
    rules: ["screen.words"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (yes: boolean) => (yes ? \"3日連続です\" : null);\n" },
    ],
  },
  {
    id: "D47",
    how: "画面：「昨日並み」と言う",
    rules: ["screen.words"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (yes: boolean) => (yes ? \"昨日並みです\" : null);\n" },
    ],
  },
  {
    id: "D48",
    how: "状態：向きの語を使わない文を持つ",
    rules: ["state.sentence"],
    edits: [
      { file: "shared/claims/usualTemp.ts", after: "\nexport const zz = \"夕方から冷え込みます\";\n" },
    ],
  },
  {
    id: "E17",
    how: "画面：気象の値を Math.max で比べる",
    rules: ["screen.diff"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz=(a:{max:number},b:{max:number})=>Math.max(a.max,b.max)===a.max;\n" },
    ],
  },
  {
    id: "E18",
    how: "画面：気象の値を表の鍵（変数）で引いて引く",
    rules: ["screen.diff"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz=(a:Record<string,number>,b:Record<string,number>,k:string)=>a[k]!-b[k]!;\n" },
    ],
  },
  {
    id: "H01",
    how: "画面：言葉を定数に置いてから、条件で選ぶ",
    rules: ["screen.words"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nconst ZZ_WARM = \"暖かい日\";\nexport const zz = (yes: boolean) => (yes ? ZZ_WARM : null);\n" },
    ],
  },
  {
    id: "H02",
    how: "画面：言葉を表に置いて、状態の名前で引く",
    rules: ["screen.words"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nconst ZZ_HOW = { warm: \"暖かい日\", cold: \"冷える日\" };\nexport const zz = (k: \"warm\" | \"cold\") => ZZ_HOW[k];\n" },
    ],
  },
  {
    id: "H03",
    how: "画面：早く返す形で言葉を選ぶ",
    rules: ["screen.words"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport function zz(yes: boolean) {\n  if (yes) return null;\n  return \"冷える日\";\n}\n" },
    ],
  },
  {
    id: "H04",
    how: "画面：見出しの欄に、条件で選んだ言葉を入れる",
    rules: ["screen.words"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (yes: boolean) => ({ label: yes ? \"暖かい日\" : \"冷える日\" });\n" },
    ],
  },
  {
    id: "H05",
    how: "画面：描く所で、値の後ろに言葉をつなぐ",
    rules: ["screen.words"],
    edits: [
      { file: "src/ui/todayAnswer/sunCards.tsx", after: "\nexport const Zz = (p: { n: number }) => <p>{p.n}日つづけて冷えています</p>;\n" },
    ],
  },
  {
    id: "H06",
    how: "画面：描く所で、面を選ぶ形にして言葉を選ぶ",
    rules: ["screen.words"],
    edits: [
      { file: "src/ui/todayAnswer/sunCards.tsx", after: "\nexport const Zz = (p: { yes: boolean }) => (p.yes ? <b>暖かい日</b> : <b>冷える日</b>);\n" },
    ],
  },
  {
    id: "H07",
    how: "画面：並びに置いた言葉を番号で引く",
    rules: ["screen.words"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (n: number) => [\"暖かい日\", \"冷える日\"][n];\n" },
    ],
  },
];

/** 後で決めると渡辺さんが言った物（見出し・説明・押す物の名前）と、向きでない記号では鳴らない。 */
export const PENDING_SAFE: readonly Omit<Break, "rules">[] = [
  { id: "SP1", how: "いつも同じ見出しと説明を書く", edits: [{ file: "src/ui/todayAnswer/sunCards.tsx", after: "\nexport const Zz = () => <h3 title=\"見出し\">最高気温の見出し</h3>;\n" }] },
  { id: "SP2", how: "ボタンの名前を、開いているかで変える", edits: [{ file: "src/ui/todayAnswer/sunCards.tsx", after: "\nexport const Zz = (p: { open: boolean; flip: () => void }) => <button onClick={p.flip}>{p.open ? \"とじる\" : \"ひらく\"}</button>;\n" }] },
];
