// 言葉の台帳の形と判定（言葉の成立条件の共通仕様 第 3 版 8 章、WS-06・W2-03）。
// 台帳は型付きの TypeScript。条件は名前の付いた関数の並びで、人が読む説明（says）はその条件に付ける。独自の記述言語は作らない。
// 言い分け（確定・下限・範囲・符号）は forms で分けず、別の言葉（ID）にして、値の種類と符号はその言葉の条件にする（案 A）。
// これで、条件を 1 つずつ外す試験（WT-18）が全部の言い分けに届く。
import { readSaid, type Said, sayForm, type Slot } from "../said";
import { type OnDay, readState, type Stated } from "../stated";
import { readWeighed, type Weighed } from "../weighed";
import { type FallbackNode, firstSatisfied } from "./fallback";
import { type Verdict, allOf } from "./verdict";

/**
 * 保証の言い方の鍵（8 章の表：形ごとに何の欄から決まるか）。
 * outlook は観測と予報をつないだ流れ（昨日は観測、今日と明日は予報。maxFlow.ts、12/19 渡辺さん「流れの言葉を足す」）。
 * 〜Provisional は、使った値に確定前（速報）の日を含むときの言い方（R4-05、12/18 渡辺さん「成立する事実は表示し、必要に応じて確定前と添える」）。
 * convention は暦の公表（冬至の日、暦要項）、computed は定義・モデル・入力からの計算（日の出・日の入り、表に無い年の冬至）。
 * 計算の言い方の決まり（12/19 冬至の札の外部設計レビュー）：根拠は定義・モデル・入力／過去・今・先のどれにも使える／観測とも気象の予報とも
 * 別に言う／計算と表示の精度を超えて言い切らない／条件を満たさなければ言わない／公表された暦を計算で上書きしない。
 * 観測の平均のような、観測を根拠にする演算は computed にしない（observed のまま）。
 */
export type FormKey =
  | "observed"
  | "forecast"
  | "soFar"
  | "observedProvisional"
  | "soFarProvisional"
  | "outlook"
  | "outlookProvisional"
  | "convention"
  | "computed";

/** 呼ぶ側が渡す文脈。基準日は入口の引数で、言葉の層は時計を読まない（4 章の 8、W2-01）。 */
export interface WordContext {
  /** 基準日（YYYY-MM-DD）。X1 の question に渡す today と同じ値。 */
  baseDate: string;
}

export interface Condition<I> {
  /** 例 "frame.toBase"。WT-18 の結果を条件ごとに追うための名前。 */
  id: string;
  /** 人が読む説明（台帳の表はここから作る）。 */
  says: string;
  /** 当たる危険因子（K01〜K22）。 */
  risks: readonly string[];
  evaluate: (input: I, ctx: WordContext) => Verdict;
}

export interface WordRule<I> extends FallbackNode {
  version: number;
  /** 主指標（言葉の向きが何の向きか）。補助の指標は条件の中で読む。 */
  mainIndicator: string;
  conditions: readonly Condition<I>[];
  /** 言い方。{名前} は bindings から入れる。持たない保証の組は断る（5 章、W2-04）。 */
  forms: Partial<Record<FormKey, string>>;
  /** 読んだ主張の保証の言い方の鍵。決められなければ null（断る）。 */
  formOf: (input: I) => FormKey | null;
  /**
   * 文に差し込む値：数・名前・Said だけ（ただの文字は型が合わない。外から来た文字を文に入れないため、said.ts）。
   * 言葉の層は気象の値どうしを引かない（暦の日数を数えるのはよい、1 章の 3）。
   */
  bind: (input: I, ctx: WordContext) => Readonly<Record<string, Slot>>;
  /** 文に差し込まない、画面のための添え物（一言の分け・根拠の行・読み上げ）。 */
  parts?: (input: I, ctx: WordContext) => Readonly<Record<string, string | number>>;
  /** 使った主張への参照（どの主張から成り立ったかを追うため）。 */
  evidence: (input: I) => readonly string[];
  tests: readonly string[];
}

/**
 * 言葉の答え。said が文の正本で、Worker の札はこれだけを受け取る（SaidCard）。
 * text は said を文字にした物で、札が Worker に移るまでの、今の画面のため。bindings は差し込んだ値（文字か数）と parts。
 */
export type WordResult =
  | { kind: "accepted"; wordId: string; version: number; above: readonly string[]; said: Said; text: string; form: FormKey; bindings: Record<string, string | number>; evidence: readonly string[]; tried: readonly string[] }
  | { kind: "suppressed"; tried: readonly string[]; verdicts: Record<string, Record<string, Verdict>>; reason: string };

/** 1 つの言葉の判定：条件の三値のまとめと、言い方を持つ保証か。条件ごとの答えも返す。 */
export function judgeWord<I>(rule: WordRule<I>, input: I, ctx: WordContext): { verdict: Verdict; each: Record<string, Verdict> } {
  const each: Record<string, Verdict> = {};
  for (const c of rule.conditions) each[c.id] = c.evaluate(input, ctx);
  const form = rule.formOf(input);
  // 言い方を持たない保証の組は、不明ではなく断る（不成立）。範囲の判定が成り立っても出さない（W2-04）。
  each["form"] = form != null && rule.forms[form] != null ? "satisfied" : "violated";
  return { verdict: allOf(Object.values(each)), each };
}

/** 差し込んだ値を、画面が読む文字か数に戻す。 */
const plain = (slots: Readonly<Record<string, Slot>>): Record<string, string | number> => Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, typeof v === "number" ? v : readSaid(sayForm("{v}", { v }))]));

/** 台帳から言葉を選ぶ：start から縮退の並びをたどり、最初に成り立った言葉を返す（7 章）。 */
export function sayWord<I>(start: string, rules: ReadonlyMap<string, WordRule<I>>, input: I, ctx: WordContext): WordResult {
  const verdicts: Record<string, Record<string, Verdict>> = {};
  const hit = firstSatisfied(start, rules, (id) => {
    const r = rules.get(id);
    if (!r) return "violated";
    const j = judgeWord(r, input, ctx);
    verdicts[id] = j.each;
    return j.verdict;
  });
  if (hit.id == null) return { kind: "suppressed", tried: hit.tried, verdicts, reason: "成り立つ言葉が無い" };
  const r = rules.get(hit.id)!;
  const form = r.formOf(input)!;
  const slots = r.bind(input, ctx);
  const said = sayForm(r.forms[form]!, slots);
  return { kind: "accepted", wordId: r.id, version: r.version, above: hit.above, said, text: readSaid(said), form, bindings: { ...plain(slots), ...r.parts?.(input, ctx) }, evidence: r.evidence(input), tried: hit.tried };
}

/**
 * 並んだ言葉（縮退ではなく、互いに排他の言い分け。例：高い・低い・同じ、確定・範囲・少なくとも）から、最初に成り立った言葉を返す。
 * 仕組みの分け（R4-15）：互いに排他の言い分けはこの並びで選ぶ。fallbackIds（sayWord）は、元の言葉が言えないときに「言うことを減らした」
 * 別の言葉に落とす縮退だけに使う。並びの中で 2 つ以上が同時に成り立たないことは、言葉ごとの試験で照らす。
 */
export function sayOneOf<I>(starts: readonly string[], rules: ReadonlyMap<string, WordRule<I>>, input: I, ctx: WordContext): WordResult {
  const tried: string[] = [];
  const verdicts: Record<string, Record<string, Verdict>> = {};
  for (const s of starts) {
    const r = sayWord(s, rules, input, ctx);
    if (r.kind === "accepted") return { ...r, tried: [...tried, ...r.tried] };
    tried.push(...r.tried);
    Object.assign(verdicts, r.verdicts);
  }
  return { kind: "suppressed", tried, verdicts, reason: "成り立つ言葉が無い" };
}

/** 状態の層が決めた状態から言う（Worker の札が使う入口。言葉のファイルごとの 〜Said が、並びと台帳を決めて呼ぶ）。言えなければ null。 */
export function sayState<I>(starts: readonly string[], rules: ReadonlyMap<string, WordRule<I>>, state: Stated<OnDay<I>>): Said | null {
  const { day, of } = readState(state);
  const r = sayOneOf(starts, rules, of, { baseDate: day });
  return r.kind === "accepted" ? r.said : null;
}

/** 重さの層が状態と段の名前を包んだ答えから言う（重さの要る札の入口。sayState と同じく、言えなければ null）。 */
export function sayWeighed<I>(starts: readonly string[], rules: ReadonlyMap<string, WordRule<I>>, w: Weighed<OnDay<I>>): Said | null {
  const { day, of } = readWeighed(w);
  const r = sayOneOf(starts, rules, of, { baseDate: day });
  return r.kind === "accepted" ? r.said : null;
}
