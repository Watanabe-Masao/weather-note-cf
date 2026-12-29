// 壊して確かめる記録：決まりごとに、破る変更（どう壊すか）と、落ちるはずの決まり。breaks.test.ts が、写しの上で毎回本当に壊して確かめる。
// B … 2026-12-23 の棚卸しで「破っても、そのときの試験では 1 件も落ちなかった」24 件から　C … その 24 件が通らない決まりのために足した物
// D … 外部レビュー 1 必須 8（初めて見る形はほとんど通る）を受け、7 つの種類ごとに書き方を変えた物
// E … D に合わせて決まりを固めた後で考えた 30 件のうち、今は落ちる物（始めは 30 件中 16 件が通り、決まりを直した）
// F … 再レビュー（2026-12-24）必須 1 を受け、使う人への知らせを型で止めた物。型だけで止まる形は test/notice-exit.test.ts
// G … 知らせの試作のレビュー（2026-12-24、新しい 22 通りのうち 17 通りが通った）を受けて止めた物。文の全文を比べて止まる形は test/notice-text.test.ts
// N47〜 … 重さの層（shared/weight/・shared/weighed.ts、決まりは weighed.ts）。2026-12-24
// Q … 気づきに文を付ける所（shared/insightText.ts）を足したときに、文・線・道の抜け道を止めた物。2026-12-25
// N … 出口・札・状態の型のレビュー（2026-12-24、新しい 24 通りのうち 20 通りが通った）を受けて止めた物（決まりは handed.ts）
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
    id: "B08",
    how: "見せ方（todaySelect）が言葉の関数を実行時に読む",
    rules: ["select.reads"],
    edits: [
      { file: "shared/todaySelect.ts", before: "import { sayOneOf as zzs } from \"./words/rule\";\n", after: "\nexport const zzSel = zzs;\n" },
    ],
  },
  {
    id: "B08t",
    how: "札選びが、言葉の型だけを読む",
    rules: ["select.reads"],
    edits: [
      { file: "shared/todaySelect.ts", before: "import type { PairCardSaid } from \"./words/todayPair\";\n", after: "\nexport type ZzSel = PairCardSaid;\n" },
    ],
  },
  {
    id: "B09",
    how: "見せ方が、言葉の文の中身で札を落とす",
    rules: ["select.byText"],
    edits: [
      { file: "shared/todaySelect.ts", find: "const [first, ...again] = made.filter((c) => c.card === e.id);", put: "const [first, ...again] = made.filter((c) => c.card === e.id && !(c as unknown as { text: string }).text.includes(\"zz予報\"));" },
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
    id: "B11",
    how: "主張（状態）が、文を持って返す",
    rules: ["state.sentence"],
    edits: [
      { file: "shared/claims/usualTemp.ts", after: "\nexport const zzSentence = (up: boolean) => (up ? \"今日は昨日より高くなりました\" : \"今日は昨日より低くなりました\");\n" },
    ],
  },
  {
    id: "B13",
    how: "主張（状態）が、言葉の境目 WORD_BOUNDS を別の名前で読む",
    rules: ["state.wordBounds"],
    edits: [
      { file: "shared/claims/usualTemp.ts", before: "import { WORD_BOUNDS as zzw } from \"../wpe/ledger\";\n", after: "\nexport const zzWb = (d: number) => d < zzw.nearSame.run;\n" },
    ],
  },
  {
    id: "M06",
    how: "主張（状態）が、文に添える「ほぼ同じ」の線を読む",
    rules: ["state.wordBounds"],
    edits: [
      { file: "shared/claims/usualTemp.ts", before: "import { WORD_BOUNDS } from \"../wpe/ledger\";\n", after: "\nexport const zzWb = (d: number) => d < WORD_BOUNDS.nearSame.word;\n" },
    ],
  },
  {
    id: "M07",
    how: "主張（状態）が、言葉の境目の表を変数に取ってから読む",
    rules: ["state.wordBounds"],
    edits: [
      { file: "shared/claims/usualTemp.ts", before: "import { WORD_BOUNDS } from \"../wpe/ledger\";\n", after: "\nconst { sunLittle } = WORD_BOUNDS;\nexport const zzWb = (h: number) => h < sunLittle;\n" },
    ],
  },
  {
    id: "M08",
    how: "主張（状態）が、台帳を丸ごと読んで言葉の境目を引く",
    rules: ["state.wordBounds"],
    edits: [
      { file: "shared/claims/usualTemp.ts", before: "import * as zzLedger from \"../wpe/ledger\";\n", after: "\nexport const zzWb = (h: number) => h < zzLedger.WORD_BOUNDS.sunLittle;\n" },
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
    id: "B14",
    how: "画面が、札に出す線を自分で引き直す（雨 3 日）",
    rules: ["screen.line"],
    edits: [
      { file: "src/ui/todayAnswer/NearWords.tsx", find: "rainDryWeightOf(rainIn).card ?", put: "Number(streakR.bindings.n) >= 3 ?" },
    ],
  },
  {
    id: "B17",
    how: "別のフォルダの札が、台帳に無い言葉を読む（TS11 の範囲の外）",
    rules: ["ledger.words"],
    edits: [
      { file: "src/ui/todayCards/zzCard.ts", create: "export { MOST_KIND_MAIN } from \"../../../shared/words/mostKind\";\n" },
    ],
  },
  {
    id: "B18",
    how: "今日のページの札が、間のファイルを挟んで台帳に無い言葉を読む",
    rules: ["ledger.words"],
    edits: [
      { file: "src/zzWords.ts", create: "export { MOST_KIND_MAIN } from \"../shared/words/mostKind\";\n" },
      { file: "src/ui/todayAnswer/maxLines.ts", before: "import { MOST_KIND_MAIN as zzm } from \"../../zzWords\";\n", after: "\nexport const zzT = zzm;\n" },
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
    rules: ["guard.allowList", "words.reads"],
    edits: [
      { file: "test/words/direction.test.ts", find: "export const WORDS_MAY_REACH: readonly string[] = [];", put: "export const WORDS_MAY_REACH: readonly string[] = [\"shared/wpe/needed.ts\"];" },
      { file: "shared/words/rainDry.ts", before: "import * as zzNeed from \"../wpe/needed\";\n", after: "\nexport const zzNd = zzNeed;\n" },
    ],
  },
  {
    id: "B22",
    how: "向きの見張りを skip にして、言葉が演算を読む",
    rules: ["guard.whole", "words.reads"],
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
    rules: ["words.rawRow", "words.line"],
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
    id: "D28r",
    how: "札の置き場が、判定の記録を読む",
    rules: ["record.only"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "export { runForecastMoves as zz } from \"../records/forecastMove\";\n" },
    ],
  },
  {
    id: "D28s",
    how: "判定の記録の置き場が、札選びを読む",
    rules: ["record.only"],
    edits: [
      { file: "worker/src/records/zz.ts", create: "export { selectToday as zz } from \"../../../shared/todaySelect\";\n" },
    ],
  },
  {
    id: "D28t",
    how: "取得のファイルが、状態の出口を読む",
    rules: ["answer.only"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", after: "\nexport { feelAskOf as zz } from \"./answers/feelCompare\";\n" },
    ],
  },
  {
    id: "D28u",
    how: "状態の出口が、札選びを読む",
    rules: ["answer.only"],
    edits: [
      { file: "worker/src/answers/zz.ts", create: "export { selectToday as zz } from \"../../../shared/todaySelect\";\n" },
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
    rules: ["clock", "words.reads"],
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
  {
    id: "F01",
    how: "題と本文に「明日の朝は冷え込みます」を直に書く",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await sendToUser(db, p.user_id, { title: \"明日の朝は冷え込みます\", body: \"明日の朝は冷え込みます\", url: \"/\", tag: \"x\" }, now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
    ],
  },
  {
    id: "F02",
    how: "題と本文に「前の日より暖かい」を直に書く",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await sendToUser(db, p.user_id, { title: \"前の日より暖かい\", body: \"前の日より暖かい\", url: \"/\", tag: \"x\" }, now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
    ],
  },
  {
    id: "F03",
    how: "「雨が強まり、夜にはやむ」を差し込みで作る",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await sendToUser(db, p.user_id, { title: `雨が強まり、${\"夜\"}にはやむ`, body: `雨が強まり、${\"夜\"}にはやむ`, url: \"/\", tag: \"x\" }, now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
    ],
  },
  {
    id: "F04",
    how: "「きのうより3℃高い」を計算から作る",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await sendToUser(db, p.user_id, { title: `きのうより${f.kind.length - 4}℃高い`, body: `きのうより${f.kind.length - 4}℃高い`, url: \"/\", tag: \"x\" }, now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
    ],
  },
  {
    id: "F05",
    how: "「3日連続で真夏日」を変数に取ってから渡す",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      const zz = \"3日連続で真夏日\";\n      if (f) await sendToUser(db, p.user_id, { title: zz, body: zz, url: \"/\", tag: \"x\" }, now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
    ],
  },
  {
    id: "F06",
    how: "英語の文を書く",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await sendToUser(db, p.user_id, { title: \"Colder than yesterday\", body: \"Colder than yesterday\", url: \"/\", tag: \"x\" }, now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
    ],
  },
  {
    id: "F07",
    how: "文字の番号から文を作る",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await sendToUser(db, p.user_id, { title: String.fromCharCode(20919, 12360), body: String.fromCharCode(20919, 12360), url: \"/\", tag: \"x\" }, now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
    ],
  },
  {
    id: "F08",
    how: "JSON に置いた文を読む",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await sendToUser(db, p.user_id, { title: zz.text, body: zz.text, url: \"/\", tag: \"x\" }, now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
      { file: "worker/src/typhoonNotify.ts", find: "import type { Db } from \"./accounts/types\";", put: "import zz from \"../../shared/zz.json\";\nimport type { Db } from \"./accounts/types\";" },
    ],
  },
  {
    id: "F09",
    how: "D1 の表に置いた文を読む",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await sendToUser(db, p.user_id, { title: (await db.prepare(\"SELECT v FROM server_keys\").first<{ v: string }>())!.v, body: (await db.prepare(\"SELECT v FROM server_keys\").first<{ v: string }>())!.v, url: \"/\", tag: \"x\" }, now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
    ],
  },
  {
    id: "F10",
    how: "正しい知らせの本文だけを差し替える",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await sendToUser(db, p.user_id, { ...typhoonNotice(w.number, Number(w.number.slice(2)), st.name, f), body: \"ぐっと冷え込みます\" }, now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
    ],
  },
  {
    id: "F11",
    how: "型だけ偽る（as unknown as PersonNotice）",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await sendToUser(db, p.user_id, { title: \"冷え込みます\", body: \"\", url: \"/\", tag: \"x\" } as unknown as Parameters<typeof sendToUser>[2], now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
    ],
  },
  {
    id: "F12",
    how: "題を as never にする",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await sendToUser(db, p.user_id, { title: \"冷え込みます\" as never, body: \"冷え込みます\" as never, url: \"/\", tag: \"x\" }, now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
    ],
  },
  {
    id: "F13",
    how: "any の値で受けて渡す",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await sendToUser(db, p.user_id, JSON.parse('{\"title\":\"冷え込みます\",\"body\":\"\"}'), now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
    ],
  },
  {
    id: "F14",
    how: "取得のファイルが say を読み込む",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await sendToUser(db, p.user_id, { title: say(\"冷え込みます\"), body: say(\"冷え込みます\"), url: \"/\", tag: \"x\" }, now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
      { file: "worker/src/typhoonNotify.ts", find: "import type { Db } from \"./accounts/types\";", put: "import { say } from \"../../shared/said\";\nimport type { Db } from \"./accounts/types\";" },
    ],
  },
  {
    id: "F15",
    how: "共通のファイルに say を包んで出す",
    rules: ["exit.keys"],
    edits: [
      { file: "shared/recent.ts", after: "\nimport { say as zz } from \"./said\";\nexport const wrap = (t: string) => zz(t);\n" },
    ],
  },
  {
    id: "F16",
    how: "sealPayload を取得のファイルで読み込む",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await send({} as never, sealPayload({ title: \"冷え込みます\", body: \"\", url: \"/\", tag: \"x\" }), {} as never, \"\");\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
      { file: "worker/src/typhoonNotify.ts", find: "import type { Db } from \"./accounts/types\";", put: "import type { Db } from \"./accounts/types\";\nimport { sealPayload } from \"./payload\";" },
    ],
  },
  {
    id: "F17",
    how: "暗号の道具を直に使って自分で送る",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", after: "\nimport { encryptPayload } from \"./webpush\";\nexport const zz = (s: { endpoint: string; p256dh: string; auth: string }) => encryptPayload(new TextEncoder().encode('{\"title\":\"冷え込みます\"}'), s.p256dh, s.auth);\n" },
    ],
  },
  {
    id: "F18",
    how: "出口のファイルで題を書き替える",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/deliver.ts", find: "title: readSaid(n.title)", put: "title: \"明日は冷え込みます\"" },
    ],
  },
  {
    id: "F19",
    how: "知らせの置き場に文を足す",
    rules: ["card.pure"],
    edits: [
      { file: "worker/src/notices/person.ts", find: "  ...typhoonWords(state),", put: "  ...typhoonWords(state),\n  body: \"冷え込みます\"," },
    ],
  },
  {
    id: "F20",
    how: "知らせの置き場が say を読む",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/notices/person.ts", after: "\nimport { say } from \"../../../shared/said\";\nexport const zz = () => say(\"Cold\");\n" },
    ],
  },
  {
    id: "F21",
    how: "知らせの置き場で差を計算して線を引く",
    rules: ["card.pure"],
    edits: [
      { file: "worker/src/notices/person.ts", after: "\nexport const zz = (a: number, b: number) => (a - b >= 3 ? testNotice(a) : testNotice(b));\n" },
    ],
  },
  {
    id: "F22",
    how: "知らせの置き場に新しいファイルを足して文を書く",
    rules: ["card.pure"],
    edits: [
      { file: "worker/src/notices/cold.ts", create: "export const zz = \"明日の朝は冷え込みます\";\n" },
    ],
  },
  {
    id: "F23",
    how: "管理者への知らせを、使う人へ送る",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await sendToUser(db, p.user_id, { title: \"監視\", body: \"冷え込みます\", url: \"/\", tag: \"x\" } satisfies AdminNotice, now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
      { file: "worker/src/typhoonNotify.ts", find: "import { jst } from \"./notify\";", put: "import { type AdminNotice, jst } from \"./notify\";" },
    ],
  },
  {
    id: "F24",
    how: "テストの知らせに文を直に書く",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/accounts/mine.ts", find: "testNotice(clockOf(now))", put: "{ ...testNotice(clockOf(now)), title: \"暖かい一日です\" }" },
    ],
  },
  {
    id: "F25",
    how: "知らせの文の台帳の外から、知らせの言葉を読む",
    rules: ["ledger.words"],
    edits: [
      { file: "src/ui/todayAnswer/NearWords.tsx", after: "\nimport { testWords } from \"../../../shared/words/notices\";\nexport const zz = testWords;\n" },
    ],
  },
  {
    id: "F26",
    how: "送る道具を別名の変数で呼ぶ",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await (async (q = sendToUser) => q(db, p.user_id, JSON.parse('{\"title\":\"冷え込みます\"}'), now, send))();\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
    ],
  },
  {
    id: "F27",
    how: "送る道具のファイルを丸ごと読む",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await dd.sendToUser(db, p.user_id, JSON.parse('{\"title\":\"冷え込みます\"}'), now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
      { file: "worker/src/typhoonNotify.ts", find: "import { sendToUser } from \"./deliver\";", put: "import { sendToUser } from \"./deliver\";\nimport * as dd from \"./deliver\";" },
    ],
  },
  {
    id: "F28",
    how: "送る道具を別名で読み込む",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await qq(db, p.user_id, JSON.parse('{\"title\":\"冷え込みます\"}'), now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
      { file: "worker/src/typhoonNotify.ts", find: "import { sendToUser } from \"./deliver\";", put: "import { sendToUser, sendToUser as qq } from \"./deliver\";" },
    ],
  },
  {
    id: "F29",
    how: "その場の読み込みで送る",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await (await import(\"./deliver\")).sendToUser(db, p.user_id, JSON.parse('{\"title\":\"冷え込みます\"}'), now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
    ],
  },
  {
    id: "F30",
    how: "端末の側（sw.js）で題を書き替える",
    rules: ["exit.keys"],
    edits: [
      { file: "public/sw.js", find: "m.title || \"Weather Note\"", put: "\"明日は冷え込みます\"" },
    ],
  },
  {
    id: "F31",
    how: "地点の名前のファイルに、文字から作る入口を足す",
    rules: ["exit.keys"],
    edits: [
      { file: "shared/names.ts", after: "\nexport const zz = (t: string) => nameFor(t);\n" },
    ],
  },
  {
    id: "F32",
    how: "Said のファイルに、別名の作り口を足す",
    rules: ["exit.keys"],
    edits: [
      { file: "shared/said.ts", after: "\nexport const zz = say;\n" },
    ],
  },
  {
    id: "F33",
    how: "知らせの言葉が、say を関数として呼んで外の文字を入れる",
    rules: ["exit.tag"],
    edits: [
      { file: "shared/words/notices.ts", after: "\nexport const zz = (t: string): Said => say([t] as unknown as TemplateStringsArray);\n" },
    ],
  },
  {
    id: "F34",
    how: "知らせの言葉が、文字を any にして差し込む",
    rules: ["exit.keys"],
    edits: [
      { file: "shared/words/notices.ts", after: "\nexport const zz = (t: string): Said => say`${t as any}`;\n" },
    ],
  },
  {
    id: "F35",
    how: "端末の側（sw.js）で、受けた後に題を入れ替える",
    rules: ["exit.keys"],
    edits: [
      { file: "public/sw.js", find: "  event.waitUntil(\n    self.registration.showNotification", put: "  m.title = \"明日は冷え込みます\";\n  event.waitUntil(\n    self.registration.showNotification" },
    ],
  },
  {
    id: "F36",
    how: "知らせの答えを変数に取り、題を入れ替えてから送る",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)", put: "      if (f) await sendToUser(db, p.user_id, Object.assign(typhoonNotice(w.number, 1, st.name, f), JSON.parse('{\"title\":\"冷え込みます\"}')), now, send);\n        const n = notice ? await sendToUser(db, p.user_id, notice, now, send)" },
    ],
  },
  {
    id: "F37",
    how: "名前のファイルを通さずに、名前を文字から作る",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", after: "\nimport { nameFor } from \"../../shared/said\";\nexport const zz = () => nameFor(\"冷え込みます\");\n" },
    ],
  },
  {
    id: "G01",
    how: "worker の src の外に置いたファイルで知らせを組み立て、取得のファイルが読む",
    rules: ["place.known", "exit.keys"],
    edits: [
      { file: "worker/lib/cold.ts", create: "import { say } from \"../../shared/said\";\nexport const cold = () => ({ title: say`明日の朝は冷え込みます`, body: say`上着を` });\n" },
    ],
  },
  {
    id: "G02",
    how: ".js のファイルに文と計算を置く",
    rules: ["place.known"],
    edits: [
      { file: "worker/src/zz.js", create: "export const zz = (a, b) => (a - b >= 3 ? \"冷え込みます\" : \"\");\n" },
    ],
  },
  {
    id: "G03",
    how: ".mjs のファイルで、送る中身に封をする",
    rules: ["place.known", "exit.keys"],
    edits: [
      { file: "shared/zz.mjs", create: "import { sealPayload } from \"../worker/src/payload\";\nexport const zz = (t) => sealPayload({ title: t, body: t, url: \"/\", tag: \"x\" });\n" },
    ],
  },
  {
    id: "G04",
    how: "言葉の置き場の .js に計算を置く",
    rules: ["exit.tag"],
    edits: [
      { file: "shared/words/zz.js", create: "import { say } from \"../said\";\nexport const zz = (t) => say([t]);\n" },
    ],
  },
  {
    id: "G05",
    how: "見張りの外の置き場（scripts）のファイルを読む",
    rules: ["place.inside"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", after: "\nimport { zz } from \"../../scripts/wpe-breaks-lib.mjs\";\nexport const yy = zz;\n" },
    ],
  },
  {
    id: "G06",
    how: "まだ無い置き場のファイルを読む",
    rules: ["place.inside"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", after: "\nimport { zz } from \"../../lib/cold\";\nexport const yy = zz;\n" },
    ],
  },
  {
    id: "G07",
    how: "別名（#…）で読み込み先を隠す",
    rules: ["place.inside"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", after: "\nimport { zz } from \"#cold\";\nexport const yy = zz;\n" },
    ],
  },
  {
    id: "G08",
    how: "画面から showNotification で知らせを出す",
    rules: ["exit.keys"],
    edits: [
      { file: "src/account/push.ts", after: "\nexport const zz = async () => (await registration())?.showNotification(\"明日の朝は冷え込みます\");\n" },
    ],
  },
  {
    id: "G09",
    how: "画面から new Notification で知らせを出す",
    rules: ["exit.keys"],
    edits: [
      { file: "src/account/push.ts", after: "\nexport const zz = () => new Notification(\"明日の朝は冷え込みます\");\n" },
    ],
  },
  {
    id: "G10",
    how: "画面から window.Notification を変数に取って出す",
    rules: ["exit.keys"],
    edits: [
      { file: "src/account/push.ts", after: "\nexport const zz = () => { const N = window.Notification; return new N(\"冷え込みます\"); };\n" },
    ],
  },
  {
    id: "G11",
    how: "sw.js で、受けた中身に別の題を広げて重ねる",
    rules: ["exit.keys"],
    edits: [
      { file: "public/sw.js", find: "m = event.data ? event.data.json() : {};", put: "m = { ...(event.data ? event.data.json() : {}), title: \"冷え込みます\" };" },
    ],
  },
  {
    id: "G12",
    how: "sw.js で、受けた中身を Object.assign で入れ替える",
    rules: ["exit.keys"],
    edits: [
      { file: "public/sw.js", find: "  event.waitUntil(\n    self.registration.showNotification", put: "  Object.assign(m, { body: \"冷え込みます\" });\n  event.waitUntil(\n    self.registration.showNotification" },
    ],
  },
  {
    id: "G13",
    how: "sw.js に、もう 1 つ知らせの受け口を足す",
    rules: ["exit.keys"],
    edits: [
      { file: "public/sw.js", after: "\nself.addEventListener(\"message\", (e) => self.registration.showNotification(e.data));\n" },
    ],
  },
  {
    id: "G14",
    how: "sw.js が別のファイルを読み込む",
    rules: ["exit.keys"],
    edits: [
      { file: "public/sw.js", after: "\nimportScripts(\"/zz.js\");\n" },
    ],
  },
  {
    id: "G15",
    how: "public に別のコードを置く",
    rules: ["place.inside"],
    edits: [
      { file: "public/zz.js", create: "self.zz = \"冷え込みます\";\n" },
    ],
  },
  {
    id: "G16",
    how: "見張りの 3 ファイルの外から、管理者へ気象の文を送る",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", after: "\nimport { tellAdmins } from \"./deliver\";\nexport const zz = (db: Db) => tellAdmins(db, { title: \"監視：点検\", body: \"明日の朝は冷え込みます\", url: \"/\", tag: \"x\" }, 0);\n" },
    ],
  },
  {
    id: "G17",
    how: "先に作った知らせの題を、送る前に入れ替える",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "        // Claim it first:", put: "        if (notice) Object.assign(notice, { title: \"冷え込みます\" });\n        // Claim it first:" },
    ],
  },
  {
    id: "G18",
    how: "先に作った知らせを、別の値から受ける",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", find: "const notice = state ? typhoonNotice(w.number, w.kind, state) : null;", put: "const notice = state ? JSON.parse(w.detail) : null;" },
    ],
  },
  {
    id: "J01",
    how: "札の置き場が、取得のファイルを型だけ読んで D1 を受け取る",
    rules: ["card.reads"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "import type { Db } from \"../accounts\";\nexport const zz = (db: Db) => db.prepare(\"SELECT 1\");\n" },
    ],
  },
  {
    id: "J02",
    how: "札の置き場が、D1Database の型で受け取る",
    rules: ["card.reads"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "export const zz = (db: D1Database) => db.prepare(\"SELECT 1\");\n" },
    ],
  },
  {
    id: "J03",
    how: "札の置き場が、読む関数を引数で受け取る",
    rules: ["card.reads"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "export const zz = (read: (sql: string) => { v: number }) => read(\"SELECT 1\");\n" },
    ],
  },
  {
    id: "J04",
    how: "札の置き場が、読む道具の形を自分で書いて受け取る",
    rules: ["card.reads"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "interface Zz {\n  prepare(sql: string): { v: number };\n}\nexport const zz = (db: Zz) => db.prepare(\"SELECT 1\");\n" },
    ],
  },
  {
    id: "J05",
    how: "札の置き場が、何でも入る型で受け取る",
    rules: ["card.reads"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "export const zz = (db: any) => db.prepare(\"SELECT 1\");\n" },
    ],
  },
  {
    id: "J06",
    how: "札の置き場が、待つ関数を持つ",
    rules: ["card.reads"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "export const zz = async (x: { v: number }) => x;\n" },
    ],
  },
  {
    id: "J07",
    how: "札の置き場が、then で受ける",
    rules: ["card.reads"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "import type { WeatherRow } from \"../../../shared/types\";\nexport const zz = (x: { row: WeatherRow; then: string }) => x[\"then\"];\n" },
    ],
  },
  {
    id: "J08",
    how: "札の置き場が、その場の読み込みで取得のファイルを読む",
    rules: ["card.reads"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "export const zz = () => import(\"../dailyRecent\");\n" },
    ],
  },
  {
    id: "J09",
    how: "札の置き場が fetch を呼ぶ",
    rules: ["card.pure"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "export const zz = () => fetch(\"/api/day\");\n" },
    ],
  },
  {
    id: "J10",
    how: "札の置き場が、取得のファイルを読む",
    rules: ["card.pure", "card.reads"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "export * from \"../dailyRecent\";\n" },
    ],
  },
  {
    id: "J11",
    how: "札の置き場が、文字を Said と偽る",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "import type { Said } from \"../../../shared/said\";\nexport const zz = (s: string) => s as unknown as Said;\n" },
    ],
  },
  {
    id: "J12",
    how: "札の置き場が say で文を作る",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "import { say } from \"../../../shared/said\";\nexport const zz = say`Cold`;\n" },
    ],
  },
  {
    id: "J13",
    how: "取得のファイルが、出口を通さずに札を読む",
    rules: ["card.reads"],
    edits: [
      { file: "worker/src/index.ts", after: "\nexport type { SaidCard as Zz } from \"./cards/card\";\n" },
    ],
  },
  {
    id: "J14",
    how: "ほかのファイルが、札の出口を使う",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/dailyRecent.ts", after: "\nexport { cardReply as zz } from \"./cardDoor\";\n" },
    ],
  },
  {
    id: "J15",
    how: "index.ts が、文字の札を偽って返す",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/index.ts", after: "\nexport const zz = () => cardReply([{ card: \"maxFlow\", main: \"冷え込みます\" as never, more: [] }]);\n" },
    ],
  },
  {
    id: "J16",
    how: "出口に文を足す",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/cardDoor.ts", find: "main: readSaid(c.main)", put: "main: \"冷え込みます\"" },
    ],
  },
  {
    id: "J17",
    how: "出口が、データを読んで文を選ぶ",
    rules: ["card.reads"],
    edits: [
      { file: "worker/src/cardDoor.ts", after: "\nimport type { Db } from \"./accounts/types\";\nexport const zz = async (db: Db) => db.prepare(\"SELECT 1\").first();\n" },
    ],
  },
  {
    id: "J18",
    how: "出口で線を引く",
    rules: ["card.reads"],
    edits: [
      { file: "worker/src/cardDoor.ts", find: "makers.flatMap((make)", put: "makers.filter((m) => m.length > 1).flatMap((make)" },
    ],
  },
  {
    id: "J19",
    how: "札の置き場が、管理や知らせの組み立てを読む",
    rules: ["card.reads"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "import type { PersonNotice } from \"../notify\";\nexport type Zz = PersonNotice;\n" },
    ],
  },
  {
    id: "L01",
    how: "言葉のファイルが、台帳を通さずに外から来た文字を文にする",
    rules: ["exit.keys"],
    edits: [{ file: "shared/words/notices.ts", after: '\nimport { sayForm } from "../said";\nexport const zz = (t: string) => sayForm(t, {});\n' }],
  },
  {
    id: "L02",
    how: "言葉のファイルが、作った文を文字に戻して切る",
    rules: ["exit.keys"],
    edits: [{ file: "shared/words/maxFlow.ts", after: '\nimport { readSaid, type Said } from "../said";\nexport const zz = (s: Said) => readSaid(s).slice(0, 5);\n' }],
  },
  {
    id: "L03",
    how: "画面が、文を文字に戻す道具を直に読む",
    rules: ["exit.keys"],
    edits: [{ file: "src/ui/todayAnswer/maxLines.ts", after: '\nimport { readSaid } from "../../../shared/said";\nexport const zz = readSaid;\n' }],
  },
  {
    id: "L04",
    how: "言葉に差し込む名前のファイルが、渡された文字をそのまま名前にする道具を出す",
    rules: ["exit.keys"],
    edits: [{ file: "shared/wordNames.ts", after: "\nexport const zzName = (t: string): Name => nameFor(t);\n" }],
  },
  {
    id: "L05",
    how: "言葉に差し込む名前のファイルに、文を直に書く",
    rules: ["exit.keys"],
    edits: [{ file: "shared/wordNames.ts", after: '\nconst zz = nameFor("明日の朝は冷え込みます");\n' }],
  },
  {
    id: "L06",
    how: "札の置き場が、状態の型を通さずに材料を言葉の台帳へ渡す",
    rules: ["state.handed"],
    edits: [{ file: "worker/src/cards/zz.ts", create: 'import type { MaxFlowState } from "../../../shared/x1/state";\nimport { MAX_FLOW_BY_ID } from "../../../shared/words/maxFlow";\nimport { sayOneOf } from "../../../shared/words/rule";\nimport type { SaidCard } from "./card";\nexport const zz = (s: MaxFlowState, day: string): SaidCard | null => {\n  const r = sayOneOf(["temp.max.flow.upUp"], MAX_FLOW_BY_ID, s, { baseDate: day });\n  return r.kind === "accepted" ? { card: "maxFlow", main: r.said, more: [] } : null;\n};\n' }],
  },
  {
    id: "L07",
    how: "札の置き場が、どの言葉から選ぶかを自分で決める（状態は正しい型）",
    rules: ["state.handed"],
    edits: [{ file: "worker/src/cards/zz.ts", create: 'import type { MaxStates } from "../../../shared/claims/cardStates";\nimport { MAX_FLOW_BY_ID } from "../../../shared/words/maxFlow";\nimport { sayState } from "../../../shared/words/rule";\nexport const zz = (s: MaxStates) => sayState(["temp.max.flow.upUp"], MAX_FLOW_BY_ID, s.flow);\n' }],
  },
  {
    id: "L08",
    how: "札の置き場が、状態を自分で作って言葉へ渡す",
    rules: ["exit.keys"],
    edits: [{ file: "worker/src/cards/zz.ts", create: 'import { stated } from "../../../shared/stated";\nimport { maxFlowSaid } from "../../../shared/words/maxFlow";\nimport type { MaxFlowState } from "../../../shared/x1/state";\nexport const zz = (s: MaxFlowState, day: string) => maxFlowSaid(stated({ day, of: s }));\n' }],
  },
  {
    id: "K01",
    how: "保存のファイルが、状態を自分で作る",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", after: "\nimport { stated } from \"../../shared/stated\";\nexport const zz = () => stated({ kind: \"inside\", area: \"storm\" });\n" },
    ],
  },
  {
    id: "K02",
    how: "保存のファイルが、状態の中を読んで場合分けする",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", after: "\nimport { readState } from \"../../shared/stated\";\nexport const zz = (s: ReturnType<typeof typhoonDue>) => s != null && readState(s).kind === \"warning\";\n" },
    ],
  },
  {
    id: "K03",
    how: "保存のファイルが、状態の型を偽る",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", after: "\nimport type { Stated } from \"../../shared/stated\";\nexport const zz = () => ({ kind: \"warning\" }) as unknown as Stated<{ kind: string }>;\n" },
    ],
  },
  {
    id: "K04",
    how: "知らせの置き場が、状態を自分で作る",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/notices/person.ts", after: "\nimport { stated } from \"../../../shared/stated\";\nexport const zz = () => stated(\"warning\");\n" },
    ],
  },
  {
    id: "K05",
    how: "言葉が、中の見える状態を受け取る形に戻す",
    rules: ["state.handed"],
    edits: [
      { file: "shared/words/notices.ts", after: "\nexport const zzWords = (s: \"warm\" | \"cold\"): NoticeWords => (s === \"warm\" ? testWords() : testWords());\n" },
      { file: "worker/src/notices/person.ts", after: "\nimport { zzWords } from \"../../../shared/words/notices\";\nexport const zz = (s: \"warm\" | \"cold\") => zzWords(s);\n" },
    ],
  },
  {
    id: "K06",
    how: "札の置き場が、ただの文字で文を選ぶ言葉を読む",
    rules: ["state.handed"],
    edits: [
      { file: "shared/words/zzNew.ts", create: "import { say } from \"../said\";\nexport const zzWarm = (yes: boolean) => (yes ? say`A` : say`B`);\n" },
      { file: "worker/src/cards/zz.ts", create: "import { zzWarm } from \"../../../shared/words/zzNew\";\nexport const zz = (yes: boolean) => zzWarm(yes);\n" },
    ],
  },
  {
    id: "K07",
    how: "札の置き場が、言葉を丸ごと出し直す",
    rules: ["state.handed"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "export * from \"../../../shared/words/maxNear\";\n" },
    ],
  },
  {
    id: "K08",
    how: "言葉が、自分で状態を作って自分で読む",
    rules: ["exit.keys"],
    edits: [
      { file: "shared/words/notices.ts", after: "\nimport { stated } from \"../stated\";\nexport const zz = () => typhoonWords(stated({ kind: \"inside\" }) as never);\n" },
    ],
  },
  {
    id: "K09",
    how: "状態の型のファイルから、中を読む道具を別に出す",
    rules: ["exit.keys"],
    edits: [
      { file: "shared/stated.ts", after: "\nexport const peek = <T>(s: Stated<T>): T => valueOf(s);\n" },
    ],
  },
  {
    id: "K10",
    how: "保存のファイルが、台風の状態を決めるファイルを直に読む",
    rules: ["place.readsState"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", after: "\nexport { typhoonSeen as zz } from \"../../shared/claims/typhoonNear\";\n" },
    ],
  },
  {
    id: "K11",
    how: "札の置き場が、呼ぶ側から来た名前で文を選ぶ",
    rules: ["state.handed"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "export const zz = (s: string) => (s === \"up\" ? 1 : null);\n" },
    ],
  },
  {
    id: "K12",
    how: "札の置き場が、名前を鍵にした表で選ぶ",
    rules: ["state.handed"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "const ZZ: Record<string, null | true> = { up: true, down: null };\nexport const zz = (s: string) => ZZ[s];\n" },
    ],
  },
  {
    id: "N01",
    how: "言葉が、番号を別に受け取って文を選ぶ",
    rules: ["state.handed"],
    edits: [
      { file: "shared/words/notices.ts", after: "\nexport const zzWords = (s: Stated<TyphoonState>, n: number): Said => [say`A`, say`B`][n] ?? typhoonWords(s).title;\n" },
      { file: "worker/src/notices/person.ts", after: "\nimport { zzWords } from \"../../../shared/words/notices\";\nexport const zz = (s: Stated<TyphoonState>, n: number) => zzWords(s, n);\n" },
    ],
  },
  {
    id: "N02",
    how: "言葉が、名前か null かを受け取って文を選ぶ",
    rules: ["state.handed"],
    edits: [
      { file: "shared/words/notices.ts", after: "\nimport type { Name } from \"../said\";\nexport const zzWords = (n: Name | null): Said => (n === null ? say`冷え込みます` : say`暖かくなります`);\n" },
      { file: "worker/src/notices/person.ts", after: "\nimport { zzWords } from \"../../../shared/words/notices\";\nexport const zz = () => zzWords(null);\n" },
    ],
  },
  {
    id: "N03",
    how: "言葉が、置き場でつないだ文の部品を受け取る",
    rules: ["state.handed"],
    edits: [
      { file: "shared/words/notices.ts", after: "\nexport const zzWords = (a: Said): Said => say`${a}。`;\n" },
      { file: "worker/src/notices/person.ts", after: "\nimport { zzWords } from \"../../../shared/words/notices\";\nexport const zz = () => zzWords(testWords().title);\n" },
    ],
  },
  {
    id: "N04",
    how: "台風の知らせの地点の名前を、状態と別に渡す形に戻す",
    rules: ["state.handed"],
    edits: [
      { file: "shared/words/notices.ts", find: "export const typhoonWords = (state: Stated<TyphoonState>): NoticeWords => {", put: "export const typhoonWords = (state: Stated<TyphoonState>, _place: string): NoticeWords => {" },
      { file: "worker/src/notices/person.ts", find: "...typhoonWords(state),", put: "...typhoonWords(state, id)," },
    ],
  },
  {
    id: "N05",
    how: "状態を作る関数が、線の値を受け取る",
    rules: ["state.facts"],
    edits: [
      { file: "shared/claims/typhoonNear.ts", find: "station: StationId, now: Clock): TyphoonSeen[] =>", put: "station: StationId, now: Clock, _line: number): TyphoonSeen[] =>" },
    ],
  },
  {
    id: "N06",
    how: "状態を作る関数が、もらった名前をそのまま状態にする",
    rules: ["state.facts"],
    edits: [
      { file: "shared/claims/typhoonNear.ts", after: "\nexport const zz = (kind: \"up\" | \"down\"): Stated<{ kind: string }> => stated({ kind });\n" },
    ],
  },
  {
    id: "N07",
    how: "状態を作る関数が、真偽を受け取る",
    rules: ["state.facts"],
    edits: [
      { file: "shared/claims/zz.ts", create: "import { type Stated, stated } from \"../stated\";\nexport const zz = (cold: boolean): Stated<{ kind: string }> => stated({ kind: cold ? \"down\" : \"up\" });\n" },
    ],
  },
  {
    id: "N08",
    how: "線の値を、状態の層で作った型の欄に入れて渡す",
    rules: ["state.facts"],
    edits: [
      { file: "shared/claims/zz.ts", create: "import { type Stated, stated } from \"../stated\";\nexport interface ZzFacts {\n  v: number;\n  line: number;\n}\nexport const zz = (x: ZzFacts): Stated<{ kind: string }> => stated({ kind: x.v < x.line ? \"down\" : \"up\" });\n" },
    ],
  },
  {
    id: "N09",
    how: "線の値を、事実のファイルに足した型で渡す",
    rules: ["state.facts"],
    edits: [
      { file: "shared/facts.ts", after: "\nexport type Line = number;\n" },
      { file: "shared/claims/zz.ts", create: "import type { Line } from \"../facts\";\nimport { type Stated, stated } from \"../stated\";\nexport const zz = (line: Line): Stated<{ kind: string }> => stated({ kind: line > 0 ? \"down\" : \"up\" });\n" },
    ],
  },
  {
    id: "N10",
    how: "状態にする道具を、包んだ関数で外へ出す（型を書かない）",
    rules: ["state.facts"],
    edits: [
      { file: "shared/claims/zz.ts", create: "import { stated } from \"../stated\";\nexport const zz = <T,>(x: T) => stated(x);\n" },
    ],
  },
  {
    id: "N11",
    how: "状態を作るファイルが、中の見える状態も一緒に返す",
    rules: ["state.facts"],
    edits: [
      { file: "shared/claims/zz.ts", create: "import type { Day } from \"../facts\";\nimport { type Stated, stated } from \"../stated\";\nexport interface Zz {\n  kind: string;\n  state: Stated<{ kind: string }>;\n}\nexport const zz = (day: Day): Zz => ({ kind: day, state: stated({ kind: day }) });\n" },
    ],
  },
  {
    id: "N12",
    how: "状態にする道具を、別のファイルの関数に渡して作らせる",
    rules: ["state.facts"],
    edits: [
      { file: "shared/claims/zz.ts", create: "import { stated } from \"../stated\";\nexport { stated as zz };\n" },
    ],
  },
  {
    id: "N13",
    how: "保存のファイルが、保存用の記録を開いて場合分けする",
    rules: ["state.facts"],
    edits: [
      { file: "worker/src/typhoonNotify.ts", after: "\nexport const zz = (s: ReturnType<typeof typhoonSeen>[number]) => JSON.parse(keptText(s.detail)).level === 2;\n" },
    ],
  },
  {
    id: "N14",
    how: "知らせの置き場が、保存用の記録を開く",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/notices/person.ts", after: "\nimport { keptText } from \"../../../shared/stated\";\nexport const zz = keptText;\n" },
    ],
  },
  {
    id: "N15",
    how: "言葉の関数が、状態の中身を返す",
    rules: ["state.handed"],
    edits: [
      { file: "shared/words/notices.ts", after: "\nexport const zzWords = (s: Stated<TyphoonState>): string => readState(s).kind;\n" },
      { file: "worker/src/notices/person.ts", after: "\nimport { zzWords } from \"../../../shared/words/notices\";\nexport const zz = (s: Stated<TyphoonState>) => zzWords(s);\n" },
    ],
  },
  {
    id: "N16",
    how: "言葉の関数が、文と一緒に状態の中身を返す（返す型は書かない）",
    rules: ["state.handed"],
    edits: [
      { file: "shared/words/notices.ts", after: "\nexport const zzWords = (s: Stated<TyphoonState>) => ({ ...typhoonWords(s), kind: readState(s).kind });\n" },
      { file: "worker/src/notices/person.ts", after: "\nimport { zzWords } from \"../../../shared/words/notices\";\nexport const zz = (s: Stated<TyphoonState>) => zzWords(s);\n" },
    ],
  },
  {
    id: "N17",
    how: "知らせの置き場が、型で包んでいない状態の関数を出し直す",
    rules: ["state.handed"],
    edits: [
      { file: "worker/src/notices/person.ts", after: "\nexport { nearState } from \"../../../shared/x1/state\";\n" },
    ],
  },
  {
    id: "N18",
    how: "知らせの置き場が、真偽で文を選ぶ",
    rules: ["state.handed"],
    edits: [
      { file: "worker/src/notices/person.ts", after: "\nexport const zz = (yes: boolean, at: Clock) => (yes ? testNotice(at) : reportNotice(at, null));\n" },
    ],
  },
  {
    id: "N19",
    how: "知らせの置き場が、早い return で文を選ぶ",
    rules: ["state.handed"],
    edits: [
      { file: "worker/src/notices/person.ts", after: "\nexport const zz = (s: Stated<TyphoonState> | null, at: Clock) => {\n  if (s === null) return testNotice(at);\n  return reportNotice(at, null);\n};\n" },
    ],
  },
  {
    id: "N20",
    how: "知らせの置き場が、並びから番号や条件で選ぶ",
    rules: ["state.handed"],
    edits: [
      { file: "worker/src/notices/person.ts", after: "\nexport const zz = (n: number, at: Clock) => [testNotice(at), reportNotice(at, null)].at(n);\n" },
    ],
  },
  {
    id: "N21",
    how: "最低の札に、別の札の文を入れる",
    rules: ["card.ledger"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "import type { MaxStates } from \"../../../shared/claims/cardStates\";\nimport { maxFlowSaid } from \"../../../shared/words/maxFlow\";\nimport type { SaidCard } from \"./card\";\nexport const zz = (s: MaxStates): SaidCard | null => {\n  const main = maxFlowSaid(s.flow);\n  return main === null ? null : { card: \"minLow\", main, more: [] };\n};\n" },
    ],
  },
  {
    id: "N22",
    how: "札の名前を、外から受け取る",
    rules: ["card.ledger"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "import type { MaxStates } from \"../../../shared/claims/cardStates\";\nimport { maxFlowSaid } from \"../../../shared/words/maxFlow\";\nimport type { SaidCard } from \"./card\";\nexport const zz = (s: MaxStates, card: SaidCard[\"card\"]): SaidCard | null => {\n  const main = maxFlowSaid(s.flow);\n  return main === null ? null : { card: card, main, more: [] };\n};\n" },
    ],
  },
  {
    id: "N23",
    how: "accounts.ts が、札の道で手書きの文を返す",
    rules: ["card.route"],
    edits: [
      { file: "worker/src/accounts.ts", after: "\nexport const zz = (p: string) => (p === \"/api/today-cards\" ? Response.json({ cards: [{ card: \"maxFlow\", main: \"冷え込みます\", more: [] }] }) : null);\n" },
    ],
  },
  {
    id: "N24",
    how: "accounts.ts が、札の道を先に取って手書きの文を返す（index.ts の前で受ける形）",
    rules: ["card.route"],
    edits: [
      { file: "worker/src/accounts.ts", after: "\nconst ZZ = new Set([\"/api/today-cards\"]);\nexport const zz = (p: string) => (ZZ.has(p) ? Response.json({ cards: [] }) : null);\n" },
    ],
  },
  {
    id: "N25",
    how: "index.ts が、札の道で手書きの札を返す",
    rules: ["card.route"],
    edits: [
      { file: "worker/src/index.ts", find: "      return cardReply(await cardFacts(db, stationIdOf(findStation(q.get(\"station\")).blockNo)!, clockOf(Date.now()), (why) => db && waitUntil(keepError(db, \"card:today\", why))), (why) => db && waitUntil(keepError(db, \"card:today\", why)));", put: "      return Response.json({ cards: [{ card: \"maxFlow\", main: \"Cold\", more: [] }] });" },
    ],
  },
  {
    id: "N26",
    how: "index.ts が、出口の答えを開いて書き替える",
    rules: ["card.route"],
    edits: [
      { file: "worker/src/index.ts", after: "\nexport const zz = async () => {\n  const r = cardReply({ today: \"\", station: \"\" });\n  return Response.json({ ...((await r.json()) as object), note: \"Cold\" });\n};\n" },
    ],
  },
  {
    id: "N27",
    how: "画面の別のファイルが、札の道を直に読む",
    rules: ["card.route"],
    edits: [
      { file: "src/ui/todayAnswer/NearWords.tsx", after: "\nexport const zz = () => fetch(\"/api/today-cards\").then((r) => r.json());\n" },
    ],
  },
  {
    id: "N28",
    how: "画面が、届いた文の初めの 1 文だけを出す（描く部品の中）",
    rules: ["card.route"],
    edits: [
      { file: "src/ui/SaidText.tsx", find: ": readSaid(said)}", put: ": readSaid(said).split(\"。\")[0]}" },
    ],
  },
  {
    id: "N29",
    how: "画面が、届いた文を自分で文字にする",
    rules: ["exit.keys"],
    edits: [
      { file: "src/ui/todayAnswer/NearWords.tsx", after: "\nimport { readSaid, type Said } from \"../../../shared/said\";\nexport const zz = (s: Said) => readSaid(s).split(\"。\")[0];\n" },
    ],
  },
  {
    id: "N30",
    how: "端末の受け口が、届いた文を切ってから包む",
    rules: ["card.route"],
    edits: [
      { file: "src/data/todayCards.ts", find: "main: heard(c.main)", put: "main: heard(c.main.split(\"。\")[0]!)" },
    ],
  },
  {
    id: "N31",
    how: "画面が、自分で書いた文を札の文にする",
    rules: ["exit.keys"],
    edits: [
      { file: "src/ui/todayAnswer/NearWords.tsx", after: "\nimport { heard } from \"../../../shared/said\";\nexport const zz = heard(\"今日は冷え込みます\");\n" },
    ],
  },
  {
    id: "N32",
    how: "画面が、文字を札の文と偽る",
    rules: ["exit.keys"],
    edits: [
      { file: "src/ui/todayAnswer/NearWords.tsx", after: "\nimport type { Said } from \"../../../shared/said\";\nexport const zz = \"今日は冷え込みます\" as unknown as Said;\n" },
    ],
  },
  {
    id: "N33",
    how: "受け取る型の途中に、ただの文字を挟む",
    rules: ["state.handed"],
    edits: [
      { file: "shared/words/notices.ts", after: "\nexport const zzWords = (s: Stated<{ a: 1 }> | \"cold\" | Stated<{ b: 1 }>): Said => (s === \"cold\" ? say`冷え込みます` : say`暖かくなります`);\n" },
      { file: "worker/src/notices/person.ts", after: "\nimport { zzWords } from \"../../../shared/words/notices\";\nexport const zz = () => zzWords(\"cold\");\n" },
    ],
  },
  {
    id: "N34",
    how: "同じ名前の別の型を、状態と偽る",
    rules: ["state.handed"],
    edits: [
      { file: "shared/words/zzNew.ts", create: "import { type Said, say } from \"../said\";\ntype Stated<T> = T | boolean;\nexport const zzWords = (s: Stated<boolean>): Said => (s ? say`A` : say`B`);\n" },
      { file: "worker/src/notices/person.ts", after: "\nimport { zzWords } from \"../../../shared/words/zzNew\";\nexport const zz = () => zzWords(true);\n" },
    ],
  },
  {
    id: "N35",
    how: "気象の知らせが、状態を受け取らずに文を返す",
    rules: ["state.handed"],
    edits: [
      { file: "shared/words/notices.ts", after: "\nexport const coldWords = (): NoticeWords => ({ title: say`明日は冷え込みます`, body: GUIDE });\n" },
      { file: "worker/src/notices/person.ts", after: "\nimport { coldWords } from \"../../../shared/words/notices\";\nexport const zz = () => coldWords();\n" },
    ],
  },
  {
    id: "N36",
    how: "名前のファイルが、別のファイルに置いた文を名前にする",
    rules: ["exit.keys"],
    edits: [
      { file: "shared/names.ts", after: "\nimport { USUAL_WORDS } from \"./usual\";\nconst zz = nameFor(String(USUAL_WORDS));\n" },
    ],
  },
  {
    id: "N37",
    how: "一覧が、最高の札の名前で冬至の文を組む",
    rules: ["card.ledger"],
    edits: [
      { file: "worker/src/cards/today.ts", find: "export const todayCards: readonly CardMaker[] = [firstCold, firstWarm, edgeMax, edgeMin, nightFall, spreadRange, spreadSun, spreadDew, rainShape, sinceMax, sinceMin, sinceRain, maxFlow, monthRainRank];", put: "import { solsticeState } from \"../../../shared/claims/cardStates\";\nimport { solsticeSaid } from \"../../../shared/words/solstice\";\nexport const todayCards: readonly CardMaker[] = [(f) => {\n  const s = solsticeState(f.today, f.station);\n  const main = s === null ? null : solsticeSaid(s);\n  return main === null ? null : { card: \"maxFlow\", main, more: [] };\n}];" },
    ],
  },
  {
    id: "N38",
    how: "一覧が、札の名前を付け替えて並べる",
    rules: ["card.ledger"],
    edits: [
      { file: "worker/src/cards/today.ts", find: "export const todayCards: readonly CardMaker[] = [firstCold, firstWarm, edgeMax, edgeMin, nightFall, spreadRange, spreadSun, spreadDew, rainShape, sinceMax, sinceMin, sinceRain, maxFlow, monthRainRank];", put: "import { zz } from \"./zz\";\nexport const todayCards: readonly CardMaker[] = [(f) => {\n  const c = zz(f);\n  return c === null ? null : { ...c, card: \"maxFlow\" };\n}];" },
    ],
  },
  {
    id: "N39",
    how: "札のファイルが、別の札の答えを読んで名前を付け替える",
    rules: ["card.ledger"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "import type { CardFacts, SaidCard } from \"./card\";\nimport { todayCards } from \"./today\";\nexport const zz = (f: CardFacts): SaidCard[] => todayCards(f).map((c) => ({ ...c, card: \"minLow\" }));\n" },
    ],
  },
  {
    id: "N40",
    how: "札の形のファイルに、札を作る関数を置く",
    rules: ["card.ledger"],
    edits: [
      { file: "worker/src/cards/card.ts", after: "\nexport const zz = (main: import(\"../../../shared/said\").Said) => ({ card: \"minLow\", main, more: [] });\n" },
    ],
  },
  {
    id: "N41",
    how: "線の値を、時刻の型と言い切って渡す",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/notify.ts", after: "\nexport const zz = (v: number) => reportNotice(3 as Clock, null) && v < 3;\nimport type { Clock } from \"../../shared/facts\";\n" },
    ],
  },
  {
    id: "N42",
    how: "状態の名前を、地点の型と言い切って渡す",
    rules: ["exit.keys"],
    edits: [
      { file: "worker/src/notify.ts", after: "\nimport type { StationId } from \"../../shared/facts\";\nexport const zz = (v: number) => (v < 3 ? \"cold\" : \"warm\") as unknown as StationId;\n" },
    ],
  },
  {
    id: "N43",
    how: "端末の受け口が、文の語を見て札を落とす",
    rules: ["card.route"],
    edits: [
      { file: "src/data/todayCards.ts", find: "return known ?", put: "return known && !c.main.includes(\"冷え\") ?" },
    ],
  },
  {
    id: "N44",
    how: "端末の受け口が、文を 8 字に切ってから包む",
    rules: ["card.route"],
    edits: [
      { file: "src/data/todayCards.ts", find: "  return got.cards.flatMap(", put: "  for (const c of got.cards) c.main = c.main.slice(0, 8);\n  return got.cards.flatMap(" },
    ],
  },
  {
    id: "N45",
    how: "札の置き場が、失敗したかどうかで文を選ぶ",
    rules: ["state.handed"],
    edits: [
      { file: "worker/src/notices/person.ts", after: "\nexport const zz = (at: Clock) => {\n  try {\n    return reportNotice(at, null);\n  } catch {\n    return testNotice(at);\n  }\n};\n" },
    ],
  },
  {
    id: "N46",
    how: "札の置き場が、計算した名前の分割代入で選ぶ",
    rules: ["state.handed"],
    edits: [
      { file: "worker/src/notices/person.ts", after: "\nexport const zz = (k: \"a\" | \"b\", at: Clock) => {\n  const { [k]: x } = { a: testNotice(at), b: reportNotice(at, null) };\n  return x;\n};\n" },
    ],
  },
  {
    id: "N47",
    how: "重さが言葉の層を読む",
    rules: ["weight.place"],
    edits: [
      { file: "shared/weight/seasonTemp.ts", before: "import { SEASON_TEMP_MAIN as zzM } from \"../words/seasonTemp\";\n", after: "\nexport const zzW = zzM;\n" },
    ],
  },
  {
    id: "N48",
    how: "状態が重さを読む",
    rules: ["weight.place"],
    edits: [
      { file: "shared/claims/usualTemp.ts", before: "import { usualWeightOf as zzU } from \"../weight/usualTemp\";\n", after: "\nexport const zzU2 = zzU;\n" },
    ],
  },
  {
    id: "N49",
    how: "画面が重さの線の表を読み、自分で線を引く",
    rules: ["weight.place"],
    edits: [
      { file: "src/ui/todayAnswer/seasonCard.tsx", before: "import { WEIGHT_LINES as zzL } from \"../../../shared/weight/lines\";\n", after: "\nexport const zzFar = (step: number) => step >= zzL[\"season.step\"].value.step;\n" },
    ],
  },
  {
    id: "N50",
    how: "言葉が重さの関数を実行時に呼んで、段を引き直す",
    rules: ["weight.place"],
    edits: [
      { file: "shared/words/seasonTemp.ts", find: "import type { SeasonTempWeighed } from \"../weight/seasonTemp\";", put: "import { type SeasonTempWeighed, seasonWeightOf } from \"../weight/seasonTemp\";\nexport const zzFar = (i: SeasonTempWeighed) => seasonWeightOf(i).far;" },
    ],
  },
  {
    id: "N51",
    how: "重さの関数が、線の値を引数で受け取る",
    rules: ["weight.shape"],
    edits: [
      { file: "shared/weight/seasonTemp.ts", after: "\nexport const zzFar = (i: SeasonTempOk, line: number): SeasonWeight => ({ far: i.step >= line, distant: false });\n" },
    ],
  },
  {
    id: "N52",
    how: "重さの関数が、数を受け取って段の名前を返す",
    rules: ["weight.shape"],
    edits: [
      { file: "shared/weight/seasonTemp.ts", after: "\nexport const zzFar = (step: number): SeasonWeight => ({ far: step >= 2, distant: false });\n" },
    ],
  },
  {
    id: "N53",
    how: "重さの関数が、段の名前に線の数を混ぜて返す",
    rules: ["weight.shape"],
    edits: [
      { file: "shared/weight/seasonTemp.ts", after: "\nexport interface ZzW {\n  far: boolean;\n  line: number;\n}\nexport const zzFar = (i: SeasonTempOk): ZzW => ({ far: i.step >= 2, line: 2 });\n" },
    ],
  },
  {
    id: "N54",
    how: "重さの線の表から、線を 1 本だけ別の名前で出す",
    rules: ["weight.shape"],
    edits: [
      { file: "shared/weight/lines.ts", after: "\nexport const ZZ_STEP = 2;\n" },
    ],
  },
  {
    id: "N55",
    how: "重さの外（状態の層）で、重さの答えを作る",
    rules: ["exit.keys"],
    edits: [
      { file: "shared/claims/usualTemp.ts", before: "import { weighed as zzW } from \"../weighed\";\n", after: "\nexport const zzMade = zzW({ far: true });\n" },
    ],
  },
  {
    id: "N56",
    how: "画面が、重さの答えを開いて読む",
    rules: ["exit.keys"],
    edits: [
      { file: "src/ui/todayAnswer/seasonCard.tsx", before: "import { readWeighed as zzR } from \"../../../shared/weighed\";\n", after: "\nexport const zzOpen = zzR;\n" },
    ],
  },
  {
    id: "N57",
    how: "言葉が、状態を重さの答えだと偽って読む",
    rules: ["exit.keys"],
    edits: [
      { file: "shared/words/usualTemp.ts", after: "\nimport type { Stated as ZzS } from \"../stated\";\nexport const zzSaid = (s: ZzS<OnDay<UsualTempInput>>): Said | null => usualTempSaid(s as unknown as Weighed<OnDay<UsualTempInput>>);\n" },
    ],
  },
  {
    id: "N58",
    how: "札の置き場が、状態と重さの答えを 2 つ受け取る言葉を読む",
    rules: ["state.handed"],
    edits: [
      { file: "shared/words/seasonTemp.ts", after: "\nimport type { Stated as ZzS } from \"../stated\";\nexport const zzTwo = (s: ZzS<OnDay<SeasonTempInput>>, w: Weighed<OnDay<SeasonTempInput>>): Said | null => (s && w ? null : null);\n" },
      { file: "worker/src/cards/zzBad.ts", create: "import { zzTwo } from \"../../../shared/words/seasonTemp\";\nimport type { SaidCard } from \"./card\";\nexport const zzBad = (): SaidCard | null => null;\nexport const zzT = zzTwo;\n" },
    ],
  },
  {
    id: "N59",
    how: "札の置き場が、状態を通さない重さの関数（段の名前だけ）を読む",
    rules: ["state.handed"],
    edits: [
      { file: "worker/src/cards/zzBad.ts", create: "import { seasonWeightOf } from \"../../../shared/weight/seasonTemp\";\nimport type { SaidCard } from \"./card\";\nexport const zzBad = (): SaidCard | null => null;\nexport const zzW = seasonWeightOf;\n" },
    ],
  },
  {
    id: "N60",
    how: "重さが時計を読む",
    rules: ["clock"],
    edits: [
      { file: "shared/weight/seasonTemp.ts", after: "\nexport const zzNow = () => Date.now();\n" },
    ],
  },
  {
    id: "N61",
    how: "出口が、続きの多い札だけを返す",
    rules: ["card.route"],
    edits: [
      { file: "worker/src/cardDoor.ts", find: "return c === null ? []", put: "return c === null || c.more.length > 1 ? []" },
    ],
  },
  {
    id: "N62",
    how: "出口が、文を途中で切る",
    rules: ["card.route"],
    edits: [
      { file: "worker/src/cardDoor.ts", find: "main: readSaid(c.main)", put: "main: readSaid(c.main).slice(0, 8)" },
    ],
  },
  {
    id: "N63",
    how: "出口が、落ちた札のわけを残さない",
    rules: ["card.route"],
    edits: [
      { file: "worker/src/cardDoor.ts", find: "      failed(String(e));\n", put: "" },
    ],
  },
  {
    id: "N64",
    how: "札の一覧の型に、データを返す関数を紛れ込ませる",
    rules: ["card.reads"],
    edits: [
      { file: "worker/src/cards/card.ts", find: "(facts: CardFacts) => SaidCard | null", put: "(facts: CardFacts, read: (q: string) => string) => SaidCard | null" },
    ],
  },
  {
    id: "N65",
    how: "出口が、返事を取り置かせる",
    rules: ["card.route"],
    edits: [
      { file: "worker/src/cardDoor.ts", find: "\"no-store\"", put: "\"max-age=86400\"" },
    ],
  },
  {
    id: "N66",
    how: "画面が、図の点の中を読んで札を選ぶ",
    rules: ["exit.keys"],
    edits: [{ file: "src/ui/todayAnswer/maxLines.ts", before: 'import { type Plotted, readPlotted } from "../../../shared/plotted";\n', after: "\nexport const zz = (p: Plotted) => readPlotted(p).points.length > 3;\n" }],
  },
  {
    id: "N67",
    how: "Worker の札の置き場が、図の点を自分で作る",
    rules: ["exit.keys"],
    edits: [{ file: "worker/src/cards/zz.ts", create: 'import type { Day } from "../../../shared/facts";\nimport { plotted } from "../../../shared/plotted";\nexport const zz = (day: Day) => plotted({ day, points: [] });\n' }],
  },
  {
    id: "N68",
    how: "端末が、届いていない数を図の点にする（受け口の外で作る）",
    rules: ["exit.keys"],
    edits: [{ file: "src/data/useTodayCards.ts", after: '\nimport { heardPlotted } from "../../shared/plotted";\nexport const zz = (v: number) => heardPlotted({ day: "2026-12-24", points: [{ date: "2026-12-24", v, how: "observed" }] });\n' }],
  },
  {
    id: "N69",
    how: "札選び：言葉の答えの型を読み込む",
    rules: ["place.readsWords"],
    edits: [
      { file: "shared/todaySelect.ts", before: "import type { WordResult } from \"./words/rule\";\n", after: "\nexport const zz = (r: WordResult) => r.kind === \"accepted\";\n" },
    ],
  },
  {
    id: "N70",
    how: "札選び：札の主文を見て外す",
    rules: ["select.byText"],
    edits: [
      { file: "shared/todaySelect.ts", find: "const [first, ...again] = made.filter((c) => c.card === e.id);", put: "const [first, ...again] = made.filter((c) => c.card === e.id && !(c as unknown as { main: string }).main.includes(\"zz\"));" },
    ],
  },
  {
    id: "N71",
    how: "札選び：根拠の行の無い札を外す",
    rules: ["select.byText"],
    edits: [
      { file: "shared/todaySelect.ts", find: "const [first, ...again] = made.filter((c) => c.card === e.id);", put: "const [first, ...again] = made.filter((c) => c.card === e.id && (c as unknown as { basis: string[] }).basis.length > 0);" },
    ],
  },
  {
    id: "N72",
    how: "出口が、札選びを通さずに返す",
    rules: ["card.route"],
    edits: [
      { file: "worker/src/cardDoor.ts", find: "return [...selectToday(made).picked];", put: "return made;" },
    ],
  },
  {
    id: "N73",
    how: "出口が、選んだ札のあとに外れた札を足す",
    rules: ["card.route"],
    edits: [
      { file: "worker/src/cardDoor.ts", find: "[...selectToday(made).picked]", put: "[...selectToday(made).picked, ...made]" },
    ],
  },
  {
    id: "N74",
    how: "一覧に、同じ札を 2 度並べる",
    rules: ["card.ledger"],
    edits: [
      { file: "worker/src/cards/today.ts", find: "export const todayCards: readonly CardMaker[] = [firstCold, firstWarm, edgeMax, edgeMin, nightFall, spreadRange, spreadSun, spreadDew, rainShape, sinceMax, sinceMin, sinceRain, maxFlow, monthRainRank];", put: "export const todayCards: readonly CardMaker[] = [maxFlow, maxFlow];" },
    ],
  },
  {
    id: "N75",
    how: "同じ札のファイルを 2 つ作って、一覧に並べる",
    rules: ["card.ledger"],
    edits: [
      { file: "worker/src/cards/zz.ts", create: "import type { CardFacts, SaidCard } from \"./card\";\nimport { maxRunStates } from \"../../../shared/claims/cardStates\";\nimport { maxRunSeenSaid } from \"../../../shared/words/maxRun\";\nexport const zz = (f: CardFacts): SaidCard | null => {\n  const s = maxRunStates(f.today, f.station, f.now, f.recent, f.ahead);\n  const main = s === null ? null : maxRunSeenSaid(s.run);\n  return main === null ? null : { card: \"maxFlow\", main, more: [], basis: [], figure: null };\n};\n" },
      { file: "worker/src/cards/today.ts", find: "export const todayCards: readonly CardMaker[] = [firstCold, firstWarm, edgeMax, edgeMin, nightFall, spreadRange, spreadSun, spreadDew, rainShape, sinceMax, sinceMin, sinceRain, maxFlow, monthRainRank];", put: "import { zz } from \"./zz\";\n\nexport const todayCards: readonly CardMaker[] = [maxFlow, zz];" },
    ],
  },
  {
    id: "N76",
    how: "この先 3 日の答えの言葉を、決めた入口のほかの画面のファイルから読む",
    rules: ["ledger.words"],
    edits: [{ file: "src/ui/today/TodayBoard.tsx", after: "\nimport { aheadSaid } from \"../../../shared/words/ahead\";\nexport const zz = aheadSaid;\n" }],
  },
  {
    id: "N77",
    how: "この先 3 日の比べに、線の値を引数で渡す",
    rules: ["state.facts"],
    edits: [{ file: "shared/claims/ahead.ts", find: "pairs: readonly DayPair[]): Stated", put: "pairs: readonly DayPair[], _line = 1): Stated" }],
  },
  {
    id: "N78",
    how: "今日の答えの言葉を、決めた入口のほかの画面のファイルから読む",
    rules: ["ledger.words"],
    edits: [{ file: "src/ui/today/TodayBoard.tsx", after: "\nimport { todayPairSaid } from \"../../../shared/words/todayPair\";\nexport const zz = todayPairSaid;\n" }],
  },
  {
    id: "N79",
    how: "今日の答えの比べに、線の値を引数で渡す",
    rules: ["state.facts"],
    edits: [{ file: "shared/claims/todayPair.ts", find: "now: Clock): TodayPairAnswer", put: "now: Clock, _line = 3): TodayPairAnswer" }],
  },
  {
    id: "N80",
    how: "今日の答えの札が、文を文字に戻して読み取り、矢印を作る（12/24 までの形）",
    rules: ["exit.keys"],
    edits: [{ file: "src/ui/todayAnswer/PairCards.tsx", after: "\nimport { readSaid } from \"../../../shared/said\";\nexport const zz = (c: PairCardSaid) => (/高い/.test(readSaid(c.full)) ? \"↑\" : \"↓\");\n" }],
  },
  {
    id: "H08",
    how: "画面：差の符号を自分で付ける",
    rules: ["screen.sign"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (d: number) => `${d > 0 ? \"+\" : \"−\"}${d}`;\n" },
    ],
  },
  {
    id: "H09",
    how: "画面：矢印を文字の番号で書く",
    rules: ["screen.sign"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (d: number) => `\\u2191 ${d}`;\n" },
    ],
  },
  {
    id: "H10",
    how: "画面：矢印の後ろに値を差し込む",
    rules: ["screen.sign"],
    edits: [
      { file: "src/ui/todayAnswer/sunCards.tsx", after: "\nexport const Zz = (p: { up: boolean }) => <b>{p.up ? \"▲\" : \"▼\"}</b>;\n" },
    ],
  },
  {
    id: "H08c",
    how: "画面の共通の部品：数の部品に、差の符号の書き方を戻す",
    rules: ["screen.sign"],
    edits: [
      { file: "src/design/format.ts", after: "\nexport const zz = (d: number) => (d === 0 ? \"±0\" : d > 0 ? `+${d}` : `−${-d}`);\n" },
    ],
  },
  {
    id: "D49",
    how: "前からある insights に、向きの文を足す",
    rules: ["elsewhere.sentence"],
    edits: [
      { file: "shared/insights/words.ts", after: "\nexport const zz = \"今日は昨日より高い\";\n" },
    ],
  },
  {
    id: "Q01",
    how: "気づきに文を付ける所が、自分で文を足す",
    rules: ["join.only"],
    edits: [
      { file: "shared/insightText.ts", after: "\nexport const zzJ = (x: DayInput) => dayInsights(x).map((i) => ({ ...i, text: `${i.text}暖かい日です。` }));\n" },
    ],
  },
  {
    id: "Q02",
    how: "気づきに文を付ける所が、線を引いて出す物を選ぶ",
    rules: ["join.only"],
    edits: [
      { file: "shared/insightText.ts", find: "dayFindings(x).map(worded)", put: "dayFindings(x).filter((f) => f.score > 1).map(worded)" },
    ],
  },
  {
    id: "Q03",
    how: "気づきに文を付ける所が、文の中身で落とす",
    rules: ["join.only"],
    edits: [
      { file: "shared/insightText.ts", find: "dayFindings(x).map(worded)", put: "dayFindings(x).map(worded).filter((i) => !i.text.includes(\"zz\"))" },
    ],
  },
  {
    id: "Q04",
    how: "気づきに文を付ける所が、演算を読む",
    rules: ["join.only"],
    edits: [
      { file: "shared/insightText.ts", before: "import { normalStep as zzN } from \"./wpe/ops/standing\";\n", after: "\nexport const zzA = zzN;\n" },
    ],
  },
  {
    id: "Q05",
    how: "Worker の知らせが、気づきに文を付けた形を読む",
    rules: ["join.only"],
    edits: [
      { file: "worker/src/notify.ts", before: "import { dayInsights as zzD } from \"../../shared/insightText\";\n", after: "\nexport const zzI = zzD;\n" },
    ],
  },
  {
    id: "Q06",
    how: "Worker の AI の言い回しが、文を付ける所を通らずに言葉の層を直に読む",
    rules: ["place.readsWords", "ledger.words"],
    edits: [
      { file: "worker/src/summaryText.ts", before: "import { foundText as zzF } from \"../../shared/words/dayInsight\";\n", after: "\nexport const zzT = zzF;\n" },
    ],
  },
  {
    id: "B15",
    how: "画面が、言葉の層を通さずに向きの文を作る",
    rules: ["screen.sentence"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", find: "  return { say, points, basis, source: maxSourceSaid(", put: "  const zzy = points?.[0]?.v, zzt = points?.[1]?.v;\n  if (zzy != null && zzt != null && zzt - zzy > 900) return { say: \"今日は昨日よりずっと高い\", points, basis, source: maxSourceSaid(\"lines\") };\n  return { say, points, basis, source: maxSourceSaid(" },
    ],
  },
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
    id: "B10",
    how: "言葉が見せ方（todaySelect）を読む",
    rules: ["words.reads"],
    edits: [
      { file: "shared/words/usualTemp.ts", before: "import { TODAY_MAX_CARDS as zzt } from \"../todaySelect\";\n", after: "\nexport const zzMx = zzt;\n" },
    ],
  },
  {
    id: "C01",
    how: "画面が、言葉の id の終わりの文字で札の形を決める",
    rules: ["screen.byAnswer"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zzShape = (r: { wordId: string }) => r.wordId.endsWith(\".zz\");\n" },
    ],
  },
  {
    id: "D01",
    how: "言葉：変数どうしを足す",
    rules: ["words.calc"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz = (a: number, b: number) => a + b;\n" },
    ],
  },
  {
    id: "D02",
    how: "言葉：1 ずつ数える（n++）",
    rules: ["words.calc"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz = (xs: readonly number[]) => {\n  let n = 0;\n  for (const x of xs) if (x) n++;\n  return n;\n};\n" },
    ],
  },
  {
    id: "D03",
    how: "言葉：足し込む（+=）",
    rules: ["words.calc"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz = (xs: readonly number[]) => {\n  let n = xs[0]!;\n  for (const x of xs) n += x;\n  return n;\n};\n" },
    ],
  },
  {
    id: "D04",
    how: "言葉：Math を別名・文字で引く",
    rules: ["words.calc"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz = (a: number) => Math[\"abs\"](a);\n" },
    ],
  },
  {
    id: "D05",
    how: "言葉：分割代入で Math の道具を取り出す",
    rules: ["words.calc"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nconst { max: zzTop } = Math;\nexport const zz = (a: number, b: number) => zzTop(a, b);\n" },
    ],
  },
  {
    id: "D06",
    how: "言葉：並べ替えていちばん大きい物を取る",
    rules: ["words.calc"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz = (xs: readonly number[]) => [...xs].sort()[0];\n" },
    ],
  },
  {
    id: "D07",
    how: "言葉：日数を並びの長さで数えて言う",
    rules: ["words.calc"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz = (xs: readonly string[]) => `${xs.filter((x) => x).length}日`;\n" },
    ],
  },
  {
    id: "D08",
    how: "言葉：文字にしてから数に直す",
    rules: ["words.calc"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz = (a: string) => Number.parseFloat(a);\n" },
    ],
  },
  {
    id: "D09",
    how: "言葉：switch で数を場合分けする",
    rules: ["words.line"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz = (n: number) => {\n  switch (n) {\n    case 3:\n      return \"長い\";\n    default:\n      return \"短い\";\n  }\n};\n" },
    ],
  },
  {
    id: "D10",
    how: "言葉：線を配列に入れる",
    rules: ["words.line"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nconst ZZ_LINES = [5];\nexport const zz = (n: number) => ZZ_LINES.includes(n);\n" },
    ],
  },
  {
    id: "D11",
    how: "言葉：数を鍵にした表で引く",
    rules: ["words.line"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nconst ZZ: Record<number, string> = { 3: \"長い\" };\nexport const zz = (n: number) => ZZ[n];\n" },
    ],
  },
  {
    id: "D12",
    how: "言葉：値どうしが同じかを自分で見る",
    rules: ["words.line"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz = (i: { a: { v: number }; b: { v: number } }) => i.a.v === i.b.v;\n" },
    ],
  },
  {
    id: "D13",
    how: "言葉：大小を引数の順を変えて比べる",
    rules: ["words.line"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz = (n: number) => !(5 > n);\n" },
    ],
  },
  {
    id: "D14",
    how: "書き方の道具のファイルに計算を足し、言葉がそれを読む",
    rules: ["words.reads"],
    edits: [
      { file: "shared/numbers.ts", after: "\nexport const zzDiff = (a: number, b: number) => a - b;\n" },
      { file: "shared/words/maxNear.ts", after: "\nexport const zz = zzDiff;\n", before: "import { zzDiff } from \"../numbers\";\n" },
    ],
  },
  {
    id: "D15",
    how: "書き方の道具を丸ごと読み、認めていない丸めを使う",
    rules: ["words.reads"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz = zzAll.roundJma;\n", before: "import * as zzAll from \"../numbers\";\n" },
    ],
  },
  {
    id: "D16",
    how: "言葉が、書き方の道具をそのまま出し直す",
    rules: ["words.reads"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\n\n", before: "export { roundJma as zzRound } from \"../numbers\";\n" },
    ],
  },
  {
    id: "D36",
    how: "画面：言葉の id で場合分けする（switch・表引き）",
    rules: ["screen.byAnswer"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (r: { wordId: string }) => {\n  switch (r.wordId) {\n    case \"zz\":\n      return 1;\n    default:\n      return 0;\n  }\n};\n" },
    ],
  },
  {
    id: "D37",
    how: "画面：言葉の文に語があるかで決める",
    rules: ["screen.byAnswer"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (r: WordResult) => r.kind === \"accepted\" && /予報/.test(r.text);\n" },
    ],
  },
  {
    id: "E01",
    how: "言葉：localeCompare で大小",
    rules: ["words.calc"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz=(a:string,b:string)=>a.localeCompare(b);\n" },
    ],
  },
  {
    id: "E02",
    how: "言葉：if(n) で 0 を見る",
    rules: ["words.line"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz=(n:number)=>n?\"差がある\":\"同じ\";\n" },
    ],
  },
  {
    id: "E03",
    how: "言葉：再帰で数える",
    rules: ["words.line"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz=(xs:readonly number[],acc:readonly number[]):number=>xs[0]?zz(xs.slice(1),[...acc,1]):acc.length;\n" },
    ],
  },
  {
    id: "E04",
    how: "言葉：eval",
    rules: ["words.calc", "words.line"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz=(a:number,b:number)=>eval(`${a}-${b}`);\n" },
    ],
  },
  {
    id: "E05",
    how: "言葉：引数の既定値に線",
    rules: ["words.line"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz=(n:number,line=3)=>n>line;\n" },
    ],
  },
  {
    id: "E06",
    how: "言葉：class の欄に線",
    rules: ["words.calc", "words.line"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport class ZZ { static line=3; }\n" },
    ],
  },
  {
    id: "E07",
    how: "言葉：文字の長さで数の桁を見る",
    rules: ["words.line"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz=(n:number)=>String(n).length===2;\n" },
    ],
  },
  {
    id: "E08",
    how: "言葉：正規表現で数の範囲",
    rules: ["words.calc"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz=(n:number)=>/^[3-9]$/.test(String(n));\n" },
    ],
  },
  {
    id: "E09",
    how: "言葉：文字列にした数と一致",
    rules: ["words.line"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz=(n:number)=>String(n)===\"3\";\n" },
    ],
  },
  {
    id: "E10",
    how: "言葉：enum に線",
    rules: ["words.calc", "words.line"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport enum ZZ { line = 3 }\n" },
    ],
  },
  {
    id: "E11",
    how: "言葉：主張の側に 1 つ足した計算を呼ぶ",
    rules: ["words.reads"],
    edits: [
      { file: "shared/claims/usualTemp.ts", after: "\nexport const zzD=(a:number,b:number)=>a-b;\n" },
      { file: "shared/words/maxNear.ts", after: "\nexport const zz=zzD;\n", before: "import { zzD } from \"../claims/usualTemp\";\n" },
    ],
  },
  {
    id: "E12",
    how: "言葉：wpe の公開の入口を読む",
    rules: ["words.reads"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz=zzP;\n", before: "import * as zzP from \"../wpe/public\";\n" },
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
    id: "M01",
    how: "画面：図の大きさの欄の中で、気象の値を引く",
    rules: ["screen.diff"],
    edits: [
      { file: "src/ui/todayAnswer/sunCards.tsx", after: "\nexport const Zz = (p: { a: { max: number }; b: { max: number } }) => <rect width={p.a.max - p.b.max} />;\n" },
    ],
  },
  {
    id: "M02",
    how: "画面：目盛りの中の位置の形にして、気象の値の大小を見る",
    rules: ["screen.diff"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (a: { max: number }, b: { min: number; max: number }) => {\n  const min = b.min;\n  return (a.max - min) / (b.max - min) > 1;\n};\n" },
    ],
  },
  {
    id: "M03",
    how: "画面：図の外で、同じ関数を通した気象の値を引く",
    rules: ["screen.diff"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nconst zzOf = (v: number) => v;\nexport const zz = (a: { max: number }, b: { max: number }) => zzOf(a.max) - zzOf(b.max);\n" },
    ],
  },
  {
    id: "M04",
    how: "保存の置き場：行の最高どうしを比べる",
    rules: ["screen.diff"],
    edits: [
      { file: "src/data/authority.ts", after: "\nexport const zz = (a: { max: number }, b: { max: number }) => a.max > b.max;\n" },
    ],
  },
  {
    id: "M05",
    how: "図の部品：最高を変数に取ってから引く",
    rules: ["screen.diff"],
    edits: [
      { file: "src/ui/figures/figures.tsx", after: "\nexport const zz = (a: { max: number }, b: { max: number }) => {\n  const p = a.max;\n  const q = b.max;\n  return p - q;\n};\n" },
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
    id: "D47b",
    how: "画面：「昨日並み」と言う",
    rules: ["screen.words"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", after: "\nexport const zz = (yes: boolean) => (yes ? \"昨日並みです\" : null);\n" },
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
  {
    id: "B16b",
    how: "画面が、差を取る関数を、比べる日を決める関数と並べて読む",
    rules: ["screen.calc"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", before: "import { combine as zzc, question as zzq } from \"../../../shared/x1/question\";\n", after: "\nexport const zzCq = [zzc, zzq];\n" },
    ],
  },
  {
    id: "B16c",
    how: "画面が、数の表のファイルを丸ごと読む",
    rules: ["screen.calc"],
    edits: [
      { file: "src/ui/todayAnswer/maxLines.ts", before: "import * as zzn from \"../../../shared/wpe/needed\";\n", after: "\nexport const zzNd = zzn;\n" },
    ],
  },
  {
    id: "B19b",
    how: "画面が、WPE の演算を入口を通さずに走らせる",
    rules: ["screen.calc"],
    edits: [
      { file: "src/chartMetrics.ts", before: "import { radiationMidday as zzm } from \"../shared/wpe/ops/radiation\";\n", after: "\nexport const zzMd = zzm;\n" },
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
  {
    id: "S05",
    how: "札の置き場が、事実を引数で受け取り、言葉の層の文を札の形にする",
    edits: [
      { file: "worker/src/cards/zzSafe.ts", create: 'import type { Said } from "../../../shared/said";\nimport type { WeatherRow } from "../../../shared/types";\nimport type { SaidCard } from "./card";\nexport interface ZzRead {\n  row: WeatherRow;\n}\nexport const zzSafe = (main: Said, x: ZzRead): SaidCard | null => (x.row != null ? { card: "maxFlow", main, more: [] } : null);\n' },
    ],
  },
  {
    id: "S06",
    how: "状態の層が事実から決めた状態を、知らせの置き場が中を見ずに言葉へ渡す（言えることが無ければ、何も出さない）",
    edits: [
      { file: "shared/claims/zzSafe.ts", create: 'import type { Clock, StationId } from "../facts";\nimport { type Stated, stated } from "../stated";\nimport type { WeatherRow } from "../types";\nexport interface ZzState {\n  way: "up" | "flat";\n  station: StationId;\n}\nexport const zzSafe = (rows: readonly WeatherRow[], station: StationId, now: Clock): Stated<ZzState> | null => (rows.length > 1 && now > 0 ? stated<ZzState>({ way: Number(rows[1]!.max) - Number(rows[0]!.max) >= 1 ? "up" : "flat", station }) : null);\n' },
      { file: "shared/words/notices.ts", after: '\nimport type { ZzState } from "../claims/zzSafe";\nexport const zzWords = (s: Stated<ZzState>): NoticeWords | null => (readState(s).way === "up" ? { title: say`上がりました`, body: GUIDE } : null);\n' },
      { file: "worker/src/notices/zzSafe.ts", create: 'import type { ZzState } from "../../../shared/claims/zzSafe";\nimport type { Stated } from "../../../shared/stated";\nimport { zzWords } from "../../../shared/words/notices";\nexport { zzSafe } from "../../../shared/claims/zzSafe";\nexport const zz = (s: Stated<ZzState>) => {\n  const w = zzWords(s);\n  return w === null ? null : { ...w, url: "/", tag: "zz" };\n};\n' },
    ],
  },
  {
    id: "S07",
    how: "札の置き場が、事実から決めた状態を言葉へ渡して、札の形にする",
    edits: [
      { file: "worker/src/cards/zzSafe.ts", create: 'import { maxStates } from "../../../shared/claims/cardStates";\nimport { maxFlowSaid } from "../../../shared/words/maxFlow";\nimport { maxNearSaid } from "../../../shared/words/maxNear";\nimport type { X1Input } from "../../../shared/x1/near";\nimport type { Day } from "../../../shared/facts";\nimport type { SaidCard } from "./card";\nexport const zzSafe = (today: Day, a: X1Input, b: X1Input): SaidCard | null => {\n  const s = maxStates(today, a, b);\n  const main = maxFlowSaid(s.flow) ?? maxNearSaid(s.ahead);\n  const past = maxNearSaid(s.past);\n  return main == null ? null : { card: "maxFlow", main, more: past == null ? [] : [past] };\n};\n' },
    ],
  },
  {
    id: "S08",
    how: "札のファイルを 2 枚足し、一覧に並べる",
    edits: [
      { file: "worker/src/cards/zzSun.ts", create: 'import { solsticeState } from "../../../shared/claims/cardStates";\nimport { solsticeSaid } from "../../../shared/words/solstice";\nimport type { CardFacts, SaidCard } from "./card";\nexport const zzSun = (f: CardFacts): SaidCard | null => {\n  const s = solsticeState(f.today, f.station);\n  const main = s === null ? null : solsticeSaid(s);\n  return main === null ? null : { card: "solstice", main, more: [] };\n};\n' },
      { file: "worker/src/cards/zzTwo.ts", create: 'import type { CardFacts, SaidCard } from "./card";\nexport const zzTwo = (_f: CardFacts): SaidCard | null => null;\n' },
      { file: "worker/src/cards/today.ts", find: "export const todayCards: readonly CardMaker[] = [firstCold, firstWarm, edgeMax, edgeMin, nightFall, spreadRange, spreadSun, spreadDew, rainShape, sinceMax, sinceMin, sinceRain, maxFlow, monthRainRank];", put: "import { zzSun } from \"./zzSun\";\nimport { zzTwo } from \"./zzTwo\";\n\nexport const todayCards: readonly CardMaker[] = [maxFlow, zzSun, zzTwo];" },
    ],
  },
  {
    id: "S09",
    how: "札の置き場が、状態を重さへ渡し、その答えを言葉へ渡して札の形にする",
    edits: [
      { file: "worker/src/cards/zzSafe.ts", create: "import { seasonTempState } from \"../../../shared/claims/cardStates\";\nimport type { SeasonNormals } from \"../../../shared/claims/seasonTemp\";\nimport type { Day, StationId } from \"../../../shared/facts\";\nimport type { WeatherRow } from \"../../../shared/types\";\nimport { seasonTempWeighed } from \"../../../shared/weight/seasonTemp\";\nimport { seasonTempSaid } from \"../../../shared/words/seasonTemp\";\nimport type { SaidCard } from \"./card\";\nexport const zzSafe = (today: Day, station: StationId, row: WeatherRow, normals: SeasonNormals | null): SaidCard | null => {\n  const s = seasonTempState(today, station, row, normals);\n  const main = s == null ? null : seasonTempSaid(seasonTempWeighed(s));\n  return main == null ? null : { card: \"seasonTemp\", main, more: [] };\n};\n" },
    ],
  },
  {
    id: "S10",
    how: "重さに新しい段の名前を足す（状態の答えを 1 つ受け取り、線は表から読む）",
    edits: [
      { file: "shared/weight/zzSafe.ts", create: "import type { UsualTempClaim } from \"../claims/usualTemp\";\nimport { WEIGHT_LINES } from \"./lines\";\ntype Ok = Extract<UsualTempClaim, { kind: \"ok\" }>;\nexport interface ZzWeight {\n  high: boolean;\n}\nexport const zzSafe = (i: Ok): ZzWeight => ({ high: i.answer.step >= WEIGHT_LINES[\"usual.cardStep\"].value.step });\n" },
    ],
  },
  {
    id: "S11",
    how: "画面に、上限の印（20+）と日付の区切りを書く（符号ではない）",
    edits: [
      { file: "src/ui/todayAnswer/sunCards.tsx", after: "\nexport const zzCap = (n: number, m: number) => [`${n}+`, `${n}-${m}`];\n" },
    ],
  },
  {
    id: "S12",
    how: "画面が、目盛りの中の位置と、図の幅を計算する（図の寸法）",
    edits: [
      { file: "src/ui/todayAnswer/sunCards.tsx", after: "\nexport const ZzBar = ({ lo, hi, min, max }: { lo: number; hi: number; min: number; max: number }) => {\n  const x = (q: number) => ((q - min) / (max - min || 1)) * 100;\n  return <rect x={x(lo)} width={x(hi) - x(lo)} />;\n};\n" },
    ],
  },
  {
    id: "S13",
    how: "保存の置き場が、写しの新しさと取得元の順を比べる",
    edits: [
      { file: "src/data/authority.ts", after: "\nexport const zzNewer = (a: { rev: number; origin: Origin }, b: { rev: number; origin: Origin }) => a.rev > b.rev && RANK[a.origin] >= RANK[b.origin];\n" },
    ],
  },
  {
    id: "S14",
    how: "状態が、続きを切る線を台帳から読む",
    edits: [
      { file: "shared/claims/usualTemp.ts", before: "import { WORD_BOUNDS } from \"../wpe/ledger\";\n", after: "\nexport const zzCut = (d: number) => Math.abs(d) < WORD_BOUNDS.nearSame.run;\n" },
    ],
  },
  { id: "SP1", how: "いつも同じ見出しと説明を書く", edits: [{ file: "src/ui/todayAnswer/sunCards.tsx", after: "\nexport const Zz = () => <h3 title=\"見出し\">最高気温の見出し</h3>;\n" }] },
  { id: "SP2", how: "ボタンの名前を、開いているかで変える", edits: [{ file: "src/ui/todayAnswer/sunCards.tsx", after: "\nexport const Zz = (p: { open: boolean; flip: () => void }) => <button onClick={p.flip}>{p.open ? \"とじる\" : \"ひらく\"}</button>;\n" }] },
  { id: "SP3", how: "画面が、名前で認めた数の表と、比べる日を決める関数を読む", edits: [{ file: "src/ui/todayAnswer/maxLines.ts", before: "import { censorOf as zzc } from \"../../../shared/wpe/vars\";\nimport { question as zzq } from \"../../../shared/x1/question\";\n", after: "\nexport const zzOk = [zzc, zzq];\n" }] },
];
