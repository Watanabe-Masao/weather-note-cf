// 壊して確かめる記録：決まりごとに、破る変更（どう壊すか）と、落ちるはずの決まり。breaks.test.ts が、写しの上で毎回本当に壊して確かめる。
// B01〜B24 は 2026-12-23 の棚卸しで「破っても、そのときの試験では 1 件も落ちなかった」24 件。C は、その 24 件が通らない決まりのために足した物。
// find は今のコードにちょうど 1 か所当たること。書き換わって当たらなくなったら試験が落ちるので、この表が古いまま残らない。
export interface Edit {
  file: string;
  /** 新しく作るファイルの中身。 */
  create?: string;
  /** 初めに足す・終わりに足す・1 か所を置き換える。 */
  before?: string;
  after?: string;
  find?: string;
  put?: string;
}
export interface Break {
  id: string;
  how: string;
  /** 落ちるはずの決まり（rules.ts の id）。全部が、新しい違反を出すこと。 */
  rules: string[];
  edits: Edit[];
}

export const BREAKS: readonly Break[] = [
  {
    id: "B01",
    how: "新しい言葉のファイルが、許す一覧の X1 の差（shownDiff）を呼んで向きを決める",
    rules: ["words.reads"],
    edits: [
      { file: "shared/words/zzNew.ts", create: "import { type Compared, shownDiff } from \"../x1/question\";\nexport const zzUp = (c: Compared): boolean => c.state === \"ok\" && shownDiff(c.later, c.earlier).d > 0;\n" },
    ],
  },
  {
    id: "B02",
    how: "言葉の中で気象の値どうしを引く（今日の最高 − 平年）",
    rules: ["words.calc"],
    edits: [
      { file: "shared/words/seasonTemp.ts", find: "repLabel: md(rep), v: i.v,", put: "repLabel: md(rep), zzOver: Math.abs(i.v - i.normal), v: i.v," },
    ],
  },
  {
    id: "B03",
    how: "言葉の層が時計を読む",
    rules: ["clock"],
    edits: [
      { file: "shared/words/maxNear.ts", find: "const yes = (b: boolean): Verdict => (b ? \"satisfied\" : \"violated\");", put: "const yes = (b: boolean): Verdict => (b && Date.now() > 0 ? \"satisfied\" : \"violated\");" },
    ],
  },
  {
    id: "B04",
    how: "言葉が、wpe・claims・x1 の外の計算（いちばん長い続き）を読む",
    rules: ["words.reads"],
    edits: [
      { file: "shared/words/rainDry.ts", before: "import { longestRun as zzl } from \"../longestRun\";\n", after: "\nexport const zzLr = zzl;\n" },
    ],
  },
  {
    id: "B05",
    how: "言葉の中で合計・平均を計算する",
    rules: ["words.calc"],
    edits: [
      { file: "shared/words/rainDry.ts", after: "\nexport const zzMean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;\n" },
    ],
  },
  {
    id: "B06",
    how: "言葉の中に新しい線を定数で置いて判定する",
    rules: ["words.line"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const ZZ_BIG = 5;\nexport const zzBig = (i: MaxNearInput) => (claimOf(i).value.v ?? 0) >= ZZ_BIG;\n" },
    ],
  },
  {
    id: "B07",
    how: "言葉の中の線を数の直書きにする（欄の名前でない変数 v）",
    rules: ["words.line"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zzBig2 = (i: MaxNearInput) => (claimOf(i).value.v ?? 0) >= 5;\n" },
    ],
  },
  {
    id: "B08",
    how: "見せ方（todaySelect）が言葉の関数を実行時に読む",
    rules: ["select.reads"],
    edits: [
      { file: "shared/todaySelect.ts", before: "import { sayOneOf as zzs } from \"./words/rule\";\n", after: "\nexport const zzSel = zzs;\n" },
    ],
  },
  {
    id: "B09",
    how: "見せ方が、言葉の文の中身で札を落とす",
    rules: ["select.byText"],
    edits: [
      { file: "shared/todaySelect.ts", find: "    if (!c.shown) return", put: "    if (c.result.text.includes(\"zz予報\")) return dropped.push({ card: c.card, why: \"not-said\" }), false;\n    if (!c.shown) return" },
    ],
  },
  {
    id: "B10",
    how: "言葉が見せ方（todaySelect）を読む",
    rules: ["words.reads"],
    edits: [
      { file: "shared/words/usualTemp.ts", before: "import { TODAY_MAX_CARDS as zzt } from \"../todaySelect\";\n", after: "\nexport const zzMx = zzt;\n" },
    ],
  },
  {
    id: "B11",
    how: "主張（状態）が、文を持って返す",
    rules: ["state.sentence"],
    edits: [
      { file: "shared/claims/usualTemp.ts", after: "\nexport const zzSentence = (up: boolean) => (up ? \"今日は昨日より高くなりました\" : \"今日は昨日より低くなりました\");\n" },
    ],
  },
  {
    id: "B12",
    how: "主張（状態）が、別の置き場所の言葉（insights/words）を読む",
    rules: ["state.readsWords"],
    edits: [
      { file: "shared/claims/usualTemp.ts", before: "import { nearSame as zzn } from \"../insights/words\";\n", after: "\nexport const zzNs = zzn;\n" },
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
    id: "B14",
    how: "画面が、札に出す線を自分で引き直す（雨 3 日）",
    rules: ["screen.line"],
    edits: [
      { file: "src/ui/todayAnswer/NearWords.tsx", find: "rainDryCardShown(streakR) ?", put: "rainDryCardShown(streakR) && streakR.kind === \"accepted\" && Number(streakR.bindings.n) >= 3 ?" },
    ],
  },
  {
    id: "B15",
    how: "画面が、言葉の層を通さずに向きの文を作る",
    rules: ["screen.sentence"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", find: "  return { say, points, basis };", put: "  const zzy = points?.[0]?.v, zzt = points?.[1]?.v;\n  if (zzy != null && zzt != null && zzt - zzy > 900) return { say: \"今日は昨日よりずっと高い\", points, basis };\n  return { say, points, basis };" },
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
    id: "B17",
    how: "別のフォルダの札が、台帳に無い言葉を読む（TS11 の範囲の外）",
    rules: ["ledger.words"],
    edits: [
      { file: "src/ui/todayCards/zzCard.ts", create: "export { MOST_MIN_DAYS } from \"../../../shared/words/mostKind\";\n" },
    ],
  },
  {
    id: "B18",
    how: "今日のページの札が、間のファイルを挟んで台帳に無い言葉を読む",
    rules: ["ledger.words"],
    edits: [
      { file: "src/zzWords.ts", create: "export { MOST_MIN_DAYS } from \"../shared/words/mostKind\";\n" },
      { file: "src/ui/todayAnswer/maxLines.ts", before: "import { MOST_MIN_DAYS as zzm } from \"../../zzWords\";\n", after: "\nexport const zzT = zzm;\n" },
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
    id: "B20",
    how: "線を読まずに、言い換えで「ほとんど同じ」と言う",
    rules: ["near.synonym"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zzSay3 = (d: number) => (Math.abs(d) < 1.5 ? \"ほとんど同じ\" : \"\");\n" },
    ],
  },
  {
    id: "B21",
    how: "許す一覧に WPE の部品を足して、同じ変更で読む（見張りを緩める）",
    rules: ["guard.allowList","words.reads"],
    edits: [
      { file: "test/words/direction.test.ts", find: "export const WORDS_MAY_REACH: readonly string[] = [];", put: "export const WORDS_MAY_REACH: readonly string[] = [\"shared/wpe/needed.ts\"];" },
      { file: "shared/words/rainDry.ts", before: "import * as zzNeed from \"../wpe/needed\";\n", after: "\nexport const zzNd = zzNeed;\n" },
    ],
  },
  {
    id: "B22",
    how: "向きの見張りを skip にして、言葉が演算を読む",
    rules: ["guard.skip","words.reads"],
    edits: [
      { file: "test/words/direction.test.ts", find: "  it(\"shared/words の実行時の閉包", put: "  it.skip(\"shared/words の実行時の閉包" },
      { file: "test/words/direction.test.ts", find: "  it(\"許す一覧は、実際に", put: "  it.skip(\"許す一覧は、実際に" },
      { file: "shared/words/seasonTemp.ts", before: "import { normalStep as zzN } from \"../wpe/ops/standing\";\n", after: "\nexport const zzA = zzN;\n" },
    ],
  },
  {
    id: "B23",
    how: "別の置き場所の言葉（insights）が演算を実行時に読む",
    rules: ["insights.reads"],
    edits: [
      { file: "shared/insights/month.ts", before: "import { normalStep as zzN } from \"../wpe/ops/standing\";\n", after: "\nexport const zzA = zzN;\n" },
    ],
  },
  {
    id: "B24",
    how: "言葉が、元の行（WeatherRow）の値を読んで判定する",
    rules: ["words.rawRow","words.line"],
    edits: [
      { file: "shared/words/maxNear.ts", before: "import type { WeatherRow as ZzR } from \"../types\";\n", after: "\nexport const zzRow = (a: ZzR, b: ZzR) => (a.max ?? 0) > (b.max ?? 0);\n" },
    ],
  },
  {
    id: "C01",
    how: "画面が、言葉の id の終わりの文字で札の形を決める",
    rules: ["words.byId"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zzShape = (r: { wordId: string }) => r.wordId.endsWith(\".zz\");\n" },
    ],
  },
];

/** 決まりを守った変更（見張りが鳴りすぎないかを見る）。どの決まりにも新しい違反を出さないこと。 */
export const SAFE: readonly Omit<Break, "rules">[] = [
  {
    id: "S01",
    how: "言葉が、数の書き方と日付の足し引きを読む",
    edits: [{ file: "shared/words/zzSafe.ts", create: 'import { formatNumber } from "../numbers";\nimport { addDays } from "../dates";\nexport const zzSafe = (v: number, d: string) => `${formatNumber(v, 1)}℃（${addDays(d, 1)}）`;\n' }],
  },
  {
    id: "S02",
    how: "言葉が、主張を型だけ読み、状態の名前で文を選ぶ",
    edits: [{ file: "shared/words/zzSafe.ts", create: 'import type { Claim } from "../claims/types";\nexport const zzSafe = (c: Claim, s: "up" | "down") => (s === "up" ? `今日は昨日より高い${c.unit}` : "今日は昨日より低い");\n' }],
  },
  {
    id: "S03",
    how: "主張が、今の時刻と決めた線を受け取って比べる",
    edits: [{ file: "shared/claims/usualTemp.ts", after: "\nexport const zzSafe = (nowH: number, d: number, line: number) => nowH > 9 && Math.abs(d) < line;\n" }],
  },
  {
    id: "S04",
    how: "比べるページだけの画面が、向きの切れはしを持つ（いずれ移行する例外）",
    edits: [{ file: "src/ui/MonthReview.tsx", after: '\nexport const zzSafe = (d: number) => (d > 0 ? "高い" : "低い");\n' }],
  },
];
