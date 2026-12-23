// まだ違反が残る決まりの、壊して確かめる記録（読み方は breaks.ts）。決まりが rules.ts に移ったら、その分も breaks.ts へ移す。
import type { Break } from "./breaks";

export const PENDING_BREAKS: readonly Break[] = [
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
    id: "B08",
    how: "見せ方（todaySelect）が言葉の関数を実行時に読む",
    rules: ["select.reads"],
    edits: [
      { file: "shared/todaySelect.ts", before: "import { sayOneOf as zzs } from \"./words/rule\";\n", after: "\nexport const zzSel = zzs;\n" },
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
    id: "B13",
    how: "主張（状態）が、言葉の境目 WORD_BOUNDS を読む",
    rules: ["state.wordBounds"],
    edits: [
      { file: "shared/claims/usualTemp.ts", before: "import { WORD_BOUNDS as zzw } from \"../wpe/ledger\";\n", after: "\nexport const zzWb = (d: number) => d < zzw.nearSame;\n" },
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
    id: "B19",
    how: "画面が、shared の別のファイルを挟んで WPE の内部を読む",
    rules: ["screen.calc"],
    edits: [
      { file: "shared/zzOp.ts", create: "export { run } from \"./wpe/op\";\n" },
      { file: "src/ui/todayAnswer/maxLines.ts", before: "import { run as zzr } from \"../../../shared/zzOp\";\n", after: "\nexport const zzU = zzr;\n" },
    ],
  },
  {
    id: "B21",
    how: "許す一覧に WPE の部品を足して、同じ変更で読む（見張りを緩める）",
    rules: ["words.reads"],
    edits: [
      { file: "test/words/direction.test.ts", find: "export const WORDS_MAY_REACH: readonly string[] = [];", put: "export const WORDS_MAY_REACH: readonly string[] = [\"shared/wpe/needed.ts\"];" },
      { file: "shared/words/rainDry.ts", before: "import * as zzNeed from \"../wpe/needed\";\n", after: "\nexport const zzNd = zzNeed;\n" },
    ],
  },
  {
    id: "B22",
    how: "向きの見張りを skip にして、言葉が演算を読む",
    rules: ["words.reads"],
    edits: [
      { file: "test/words/direction.test.ts", find: "  it(\"shared/words の実行時の閉包", put: "  it.skip(\"shared/words の実行時の閉包" },
      { file: "test/words/direction.test.ts", find: "  it(\"許す一覧は、実際に", put: "  it.skip(\"許す一覧は、実際に" },
      { file: "shared/words/seasonTemp.ts", before: "import { normalStep as zzN } from \"../wpe/ops/standing\";\n", after: "\nexport const zzA = zzN;\n" },
    ],
  },
  {
    id: "B24",
    how: "言葉が、元の行（WeatherRow）の値を読んで判定する",
    rules: ["words.line"],
    edits: [
      { file: "shared/words/maxNear.ts", before: "import type { WeatherRow as ZzR } from \"../types\";\n", after: "\nexport const zzRow = (a: ZzR, b: ZzR) => (a.max ?? 0) > (b.max ?? 0);\n" },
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
    id: "D31",
    how: "言葉：jstToday を時刻を渡さずに使う",
    rules: ["words.reads"],
    edits: [
      { file: "shared/words/maxNear.ts", after: "\nexport const zz = () => jstToday();\n", before: "import { jstToday } from \"../dates\";\n" },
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
    id: "D49",
    how: "前からある insights に、向きの文を足す",
    rules: ["elsewhere.sentence"],
    edits: [
      { file: "shared/insights/words.ts", after: "\nexport const zz = \"今日は昨日より高い\";\n" },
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
];

/** 後で決めると渡辺さんが言った物（見出し・説明・押す物の名前）と、向きでない記号では鳴らない。 */
export const PENDING_SAFE: readonly Omit<Break, "rules">[] = [
  { id: "SP1", how: "いつも同じ見出しと説明を書く", edits: [{ file: "src/ui/todayAnswer/sunCards.tsx", after: "\nexport const Zz = () => <h3 title=\"見出し\">最高気温の見出し</h3>;\n" }] },
  { id: "SP2", how: "ボタンの名前を、開いているかで変える", edits: [{ file: "src/ui/todayAnswer/sunCards.tsx", after: "\nexport const Zz = (p: { open: boolean; flip: () => void }) => <button onClick={p.flip}>{p.open ? \"とじる\" : \"ひらく\"}</button>;\n" }] },
  { id: "SP3", how: "上限の印（20+）と日付の区切りを書く", edits: [{ file: "src/ui/todayAnswer/sunCards.tsx", after: "\nexport const zzCap = (n: number, m: number) => [`${n}+`, `${n}-${m}`];\n" }] },
];
