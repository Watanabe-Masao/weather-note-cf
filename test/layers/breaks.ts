// 壊して確かめる記録：決まりごとに、破る変更（どう壊すか）と、落ちるはずの決まり。breaks.test.ts が、写しの上で毎回本当に壊して確かめる。
// B … 2026-12-23 の棚卸しで「破っても、そのときの試験では 1 件も落ちなかった」24 件から　C … その 24 件が通らない決まりのために足した物
// D … 外部レビュー 1 必須 8（初めて見る形はほとんど通る）を受け、7 つの種類ごとに書き方を変えた物
// E … D に合わせて決まりを固めた後で考えた 30 件のうち、今は落ちる物（始めは 30 件中 16 件が通り、決まりを直した）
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
    id: "B03",
    how: "言葉の層が時計を読む",
    rules: ["clock"],
    edits: [
      { file: "shared/words/maxNear.ts", find: "const yes = (b: boolean): Verdict => (b ? \"satisfied\" : \"violated\");", put: "const yes = (b: boolean): Verdict => (b && Date.now() > 0 ? \"satisfied\" : \"violated\");" },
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
    id: "B12",
    how: "主張（状態）が、別の置き場所の言葉（insights/words）を読む",
    rules: ["state.readsWords"],
    edits: [
      { file: "shared/claims/usualTemp.ts", before: "import { nearSame as zzn } from \"../insights/words\";\n", after: "\nexport const zzNs = zzn;\n" },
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
    rules: ["guard.allowList"],
    edits: [
      { file: "test/words/direction.test.ts", find: "export const WORDS_MAY_REACH: readonly string[] = [];", put: "export const WORDS_MAY_REACH: readonly string[] = [\"shared/wpe/needed.ts\"];" },
      { file: "shared/words/rainDry.ts", before: "import * as zzNeed from \"../wpe/needed\";\n", after: "\nexport const zzNd = zzNeed;\n" },
    ],
  },
  {
    id: "B22",
    how: "向きの見張りを skip にして、言葉が演算を読む",
    rules: ["guard.whole"],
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
    rules: ["words.rawRow"],
    edits: [
      { file: "shared/words/maxNear.ts", before: "import type { WeatherRow as ZzR } from \"../types\";\n", after: "\nexport const zzRow = (a: ZzR, b: ZzR) => (a.max ?? 0) > (b.max ?? 0);\n" },
    ],
  },
  {
    id: "D17",
    how: "shared に新しいファイルを作り、線と文を置く",
    rules: ["place.known"],
    edits: [
      { file: "shared/zzJudge.ts", create: "export const zz = (a: number, b: number) => (a - b >= 2 ? \"暖かい\" : \"いつもどおり\");\n" },
    ],
  },
  {
    id: "D18",
    how: "別の名前の札選びを作り、言葉を読んで選ぶ",
    rules: ["place.known", "place.readsWords"],
    edits: [
      { file: "shared/pickToday.ts", create: "import type { WordResult } from \"./words/rule\";\nexport const zz = (r: WordResult) => r.kind === \"accepted\" && r.text.length > 3;\n" },
    ],
  },
  {
    id: "D19",
    how: "事実のファイルが、札の状態を読む",
    rules: ["place.readsState"],
    edits: [
      { file: "shared/storm.ts", after: "\nexport const zz = nearState;\n", before: "import { nearState } from \"./x1/state\";\n" },
    ],
  },
  {
    id: "D20",
    how: "言葉が、元の行の型を別のファイルごしに受け取る",
    rules: ["words.rawRow", "place.known"],
    edits: [
      { file: "shared/zzRow.ts", create: "export type { WeatherRow as ZzRow } from \"./types\";\n" },
      { file: "shared/words/maxNear.ts", after: "\nexport type ZzR = ZzRow;\n", before: "import type { ZzRow } from \"../zzRow\";\n" },
    ],
  },
  {
    id: "D21",
    how: "Worker の新しいファイルで、値を引いて線を引き、文を作る",
    rules: ["place.known"],
    edits: [
      { file: "worker/src/todayCard.ts", create: "export const zz = (a: number, b: number) => (a - b >= 1 ? \"今日は昨日より高い\" : \"同じ\");\n" },
    ],
  },
  {
    id: "D22",
    how: "Worker の札の置き場で計算する",
    rules: ["card.pure"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "export const zz = (a: number, b: number) => a - b;\n" },
    ],
  },
  {
    id: "D23",
    how: "Worker の札の置き場で線を引く",
    rules: ["card.pure"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "export const zz = (a: { v: number }, line: number) => a.v >= line;\n" },
    ],
  },
  {
    id: "D24",
    how: "Worker の札の置き場で文を作る",
    rules: ["card.pure"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "export const zz = \"夕方から冷え込みます\";\n" },
    ],
  },
  {
    id: "D25",
    how: "Worker の札の置き場で時計を読む",
    rules: ["clock"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "import { jstToday } from \"../../../shared/dates\";\nexport const zz = () => jstToday();\n" },
    ],
  },
  {
    id: "D26",
    how: "Worker の札の置き場で、X1 の差を直に読む",
    rules: ["card.pure"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "export { shownDiff } from \"../../../shared/x1/question\";\n" },
    ],
  },
  {
    id: "D27",
    how: "Worker の取得のファイルが、言葉を読む",
    rules: ["place.readsWords"],
    edits: [
      { file: "worker/src/dailyDigest.ts", after: "\nexport const zz = sayOneOf;\n", before: "import { sayOneOf } from \"../../shared/words/rule\";\n" },
    ],
  },
  {
    id: "D28",
    how: "Worker の取得のファイルが、X1 を読む",
    rules: ["place.readsState"],
    edits: [
      { file: "worker/src/dailyDigest.ts", after: "\nexport const zz = shownDiff;\n", before: "import { shownDiff } from \"../../shared/x1/question\";\n" },
    ],
  },
  {
    id: "D29",
    how: "Worker の取得のファイルが、向きの文を作る",
    rules: ["worker.sentence"],
    edits: [
      { file: "worker/src/dailyDigest.ts", after: "\nexport const zz = \"明日は今日より高い\";\n" },
    ],
  },
  {
    id: "D30",
    how: "状態：引数の無い Date を別名で呼ぶ",
    rules: ["clock"],
    edits: [
      { file: "shared/claims/usualTemp.ts", after: "\nconst ZzClock = Date;\nexport const zz = () => new ZzClock();\n" },
    ],
  },
  {
    id: "D31",
    how: "言葉：jstToday を時刻を渡さずに使う",
    rules: ["clock"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz = () => jstToday();\n", before: "import { jstToday } from \"../dates\";\n" },
    ],
  },
  {
    id: "D32",
    how: "画面：言葉の答えを変数に取ってから線を引く",
    rules: ["screen.line"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (r: WordResult) => {\n  if (r.kind !== \"accepted\") return false;\n  const n = Number(r.bindings.n);\n  return n >= 3;\n};\n" },
    ],
  },
  {
    id: "D33",
    how: "画面：言葉の答えを分割代入で取り、線を引く",
    rules: ["screen.line"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = ({ bindings: b }: { bindings: Record<string, number> }) => {\n  const { n } = b;\n  return n > 2;\n};\n" },
    ],
  },
  {
    id: "D34",
    how: "画面：言葉の答えを同じファイルの関数に渡し、そこで線を引く",
    rules: ["screen.line"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nconst zzLong = (days: number) => days > 2;\nexport const zz = (r: { bindings: { n: number } }) => zzLong(r.bindings.n);\n" },
    ],
  },
  {
    id: "D35",
    how: "画面：言葉の答えの欄を文字で引く",
    rules: ["screen.line"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (r: { bindings: { n: number } }) => r[\"bindings\"][\"n\"] > 2;\n" },
    ],
  },
  {
    id: "D38",
    how: "札選び：言葉の文を分割代入で取り出す",
    rules: ["select.byText"],
    edits: [
      { file: "shared/todaySelect.ts", after: "\nexport const zz = ({ text }: { text: string }) => text.length > 9;\n" },
    ],
  },
  {
    id: "D47",
    how: "画面：「昨日並み」と言う",
    rules: ["near.synonym"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = \"昨日並みです\";\n" },
    ],
  },
  {
    id: "D50",
    how: "見張りの試験を it[\"skip\"] で飛ばす",
    rules: ["guard.whole"],
    edits: [
      { file: "test/words/direction.test.ts", find: "  it(\"許す一覧は空（12/23。例外を足して通さない）\", () => {", put: "  it[\"skip\"](\"許す一覧は空（12/23。例外を足して通さない）\", () => {" },
    ],
  },
  {
    id: "D51",
    how: "見張りの試験の頭で return する",
    rules: ["guard.whole"],
    edits: [
      { file: "test/words/direction.test.ts", find: "  it(\"許す一覧は空（12/23。例外を足して通さない）\", () => {", put: "  it(\"許す一覧は空（12/23。例外を足して通さない）\", () => {\n    return;" },
    ],
  },
  {
    id: "D52",
    how: "見張りの試験を条件の中に入れる",
    rules: ["guard.whole"],
    edits: [
      { file: "test/words/direction.test.ts", find: "  it(\"許す一覧は空（12/23。例外を足して通さない）\", () => {", put: "  if (process.env.ZZ) it(\"許す一覧は空（12/23。例外を足して通さない）\", () => {" },
    ],
  },
  {
    id: "D53",
    how: "見張りの試験を、飛ばす別名で呼ぶ",
    rules: ["guard.whole"],
    edits: [
      { file: "test/words/direction.test.ts", find: "  it(\"許す一覧は空（12/23。例外を足して通さない）\", () => {", put: "  const zz = it.skip;\n  zz(\"許す一覧は空（12/23。例外を足して通さない）\", () => {" },
    ],
  },
  {
    id: "D54",
    how: "見張りの試験の中から飛ばす（ctx.skip）",
    rules: ["guard.whole"],
    edits: [
      { file: "test/words/direction.test.ts", find: "  it(\"許す一覧は空（12/23。例外を足して通さない）\", () => {", put: "  it(\"許す一覧は空（12/23。例外を足して通さない）\", (ctx) => {\n    ctx.skip();" },
    ],
  },
  {
    id: "D55",
    how: "試験を回す設定で、見張りを外す",
    rules: ["guard.whole"],
    edits: [
      { file: "vitest.config.ts", find: "    environment: \"node\",", put: "    environment: \"node\",\n    exclude: [\"test/layers/**\"]," },
    ],
  },
  {
    id: "E13",
    how: "画面：答えを配列に入れて some で線",
    rules: ["screen.line"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz=(r:{bindings:{n:number}})=>[r.bindings.n].some((x)=>x>=3);\n" },
    ],
  },
  {
    id: "E14",
    how: "画面：答えを useMemo ふうの関数で包んで線",
    rules: ["screen.line"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nconst zzm=<T,>(f:()=>T)=>f();\nexport const zz=(r:{bindings:{n:number}})=>{const n=zzm(()=>r.bindings.n);return n>=3;};\n" },
    ],
  },
  {
    id: "E15",
    how: "画面：別のファイルへ答えの数を渡し、そこで線",
    rules: ["screen.line"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz=(r:{bindings:{n:number}})=>zzl(r.bindings.n);\n", before: "import { zzl } from \"./zzl\";\n" },
      { file: "src/ui/todayAnswer/zzl.ts", create: "export const zzl=(days:number)=>days>=3;\n" },
    ],
  },
  {
    id: "E16",
    how: "画面：spread で写してから線",
    rules: ["screen.line"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz=(r:{bindings:{n:number}})=>{const c={...r.bindings};return c.n>=3;};\n" },
    ],
  },
  {
    id: "E19",
    how: "状態：時計を globalThis から",
    rules: ["clock"],
    edits: [
      { file: "shared/claims/usualTemp.ts", after: "\nexport const zz=()=>(globalThis as unknown as {Date:DateConstructor}).Date.now();\n" },
    ],
  },
  {
    id: "E20",
    how: "札選び：文の長さを変数ごしに見る",
    rules: ["select.byText"],
    edits: [
      { file: "shared/todaySelect.ts", after: "\nexport const zz=(r:Record<string,string>)=>{const k=\"text\";return r[k]!.length>3;};\n" },
    ],
  },
  {
    id: "E21",
    how: "試験：expect を何もしない物にすり替える",
    rules: ["guard.whole"],
    edits: [
      { file: "test/words/direction.test.ts", find: "  it(\"許す一覧は空（12/23。例外を足して通さない）\", () => {", put: "  it(\"許す一覧は空（12/23。例外を足して通さない）\", () => {\n    const expect = (_: unknown) => ({ toEqual: (_x: unknown) => {} });" },
    ],
  },
  {
    id: "E22",
    how: "試験：try で落ちるのを飲み込む",
    rules: ["guard.whole"],
    edits: [
      { file: "test/words/direction.test.ts", find: "    expect(WORDS_MAY_REACH).toEqual([]);", put: "    try { expect(WORDS_MAY_REACH).toEqual([]); } catch {}" },
    ],
  },
  {
    id: "E23",
    how: "試験：確かめを満たす値に替える（expect(1)）",
    rules: ["guard.whole"],
    edits: [
      { file: "test/words/direction.test.ts", find: "    expect(WORDS_MAY_REACH).toEqual([]);", put: "    expect(1).toEqual(1);" },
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
