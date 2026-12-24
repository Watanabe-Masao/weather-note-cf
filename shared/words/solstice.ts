// 朝と夕方の折り返しの言葉（第 2 版の設計と統合審査 R-01〜R-04・R-10）。
// 主張：shared/claims/solstice.ts の SolsticeClaim（kind ok）。言葉の層は型だけを読み、比べない・計算し直さない。
// 主文 6 つは、主張が決めた段（now.stage）の名前だけで分かれる。段は 1 つなので、作りで排他になる（R-01：sayOneOf の順に頼らない）。
// 添える行・分け・読み上げ・図の字（sunSaid）も同じ状態から言う。数は主張の数のまま入れる。
// 言わないこと：冬至を「昼がいちばん短い日」と言わない／1 日あたりの秒の差に数を付けない／折り返しの日は「ごろ」を付ける／
// 表示の時刻が止まっている間に「まだ遅くなります」と言わない（R-03）。
import type { SolsticeClaim, SolsticeStage, SunShift, SunShifts, SunWay } from "../claims/solstice";
import { type Said, say, sayClock } from "../said";
import type { OnDay, Stated } from "../stated";
import { type Condition, type FormKey, sayState, type WordRule } from "./rule";
import type { Verdict } from "./verdict";

export type SolsticeInput = Extract<SolsticeClaim, { kind: "ok" }>;

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
/** "2026-12-05" → "12/5"。 */
const md = (d: string): Said => say`${+d.slice(5, 7)}/${+d.slice(8, 10)}`;

type Cond = Condition<SolsticeInput>;
const BASE: Cond = { id: "base", says: "主張の基準日が言葉の基準日と同じ", risks: ["K07"], evaluate: (i, ctx) => yes(i.base === ctx.baseDate) };
/** 段ごとの、人が読む説明。 */
const STAGE_SAYS: Readonly<Record<SolsticeStage, string>> = {
  before: "期間の中で冬至の日より前、表示の日の出がまだ遅くなり、今日の昼が前の日より短い（丸める前）",
  day: "冬至の日で、表示の日の出がまだ遅くなる",
  afterEarly: "冬至の日より後で、切り替えの日より前（切り替えの日が無ければ前とみる）、表示の日の出がまだ遅くなる",
  afterLonger: "切り替えの日か、その後（表示の昼が冬至の日より 1 分以上長いまま）で、表示の日の出がまだ遅くなる",
  riseFlat: "冬至の日より後で、表示の日の出がいちばん遅い分の日の中（最初〜最後）",
  bothLonger: "期間の中で、表示の日の出が 1 分以上早くなった最初の日か、その後",
};
const inStage = (stage: SolsticeStage): Cond => ({ id: "stage", says: STAGE_SAYS[stage], risks: ["K07", "K10", "K16"], evaluate: (i) => yes(i.now?.stage === stage) });

/** 冬至の日を言う文は冬至の出どころ（暦要項＝convention、計算＝computed）。時刻だけを言う文は computed。 */
const solForm = (i: SolsticeInput): FormKey | null => (i.solstice.guarantee === "convention" ? "convention" : i.solstice.guarantee === "computed" ? "computed" : null);
const timeForm = (i: SolsticeInput): FormKey | null => (i.times === "computed" ? "computed" : null);
const both = (t: string) => ({ convention: t, computed: t });

/**
 * 分けの向きの言い方（12/21 読み物の 2 回目のレビュー Q02：札と記事で呼び方と向きをそろえる）。
 * 札でも読み物でも、時刻の向きで言う：日の出「11 分遅く」、日の入り「4 分遅く」、昼の長さ「7 分短く」。
 */
const WAY: Readonly<Record<SunWay, Said>> = { same: say`変わらず`, later: say`分遅く`, earlier: say`分早く`, longer: say`分長く`, shorter: say`分短く` };
/** 分けの読み上げの 1 つ：「 11 分遅く」「変わらず」。 */
const part = (s: SunShift): Said => (s.way === "same" ? WAY.same : say` ${s.min} ${WAY[s.way]}`);
/** 起点の言い方：折り返しは丸める前のいちばんの日なので「ごろ」、冬至は暦の日なので付けない。 */
const since = (s: SunShifts): Said => (s.origin === "solstice" ? say`冬至の ${md(s.from)} から` : say`${md(s.from)} ごろから`);
/** 読み上げの文（図の代わり）。 */
export const shiftSpeech = (s: SunShifts): Said =>
  s.moved
    ? say`${since(s)}今日まで、日の出は${part(s.morning)}、日の入りは${part(s.evening)}、昼の長さは${part(s.day)}なりました`
    : say`${since(s)}今日まで、日の出と日の入りの時刻は変わっていません`;

/** 分けの 1 つの字：名前と向き、変わらないときは数を出さない（min が null）。light は明るい時間の増減。 */
export interface ShiftCell {
  key: "morning" | "evening" | "day";
  name: Said;
  min: number | null;
  word: Said;
  light: SunShift["light"];
}
const cell = (key: ShiftCell["key"], name: Said, s: SunShift): ShiftCell => ({ key, name, min: s.way === "same" ? null : s.min, word: WAY[s.way], light: s.light });
export const shiftCells = (s: SunShifts): readonly ShiftCell[] => [cell("morning", say`日の出`, s.morning), cell("evening", say`日の入り`, s.evening), cell("day", say`昼の長さ`, s.day)];

/** 主文に添える行。 */
const noteOf = (i: SolsticeInput, stage: SolsticeStage, away: number): Said => {
  switch (stage) {
    case "before":
      return say`冬至まであと ${away} 日`;
    case "day":
      return say`朝と夕方で、折り返す日が違います`;
    case "afterEarly":
    case "afterLonger":
      return say`冬至から ${away} 日`;
    case "riseFlat":
      return say`日の出は ${sayClock(i.turns.rise)} のままです`;
    case "bothLonger":
      return say`日の出も、いちばん遅かったころより早くなりました`;
  }
};
/** 図の 1 本（夕方・朝）の字。turn は谷底の日と時刻で、狭い図（narrow）では「ごろ」と「同じ」の括弧を省く。 */
export interface LaneSaid {
  name: Said;
  /** 線の向き（S29）：夕方は上ほど遅い、朝は下ほど遅い（どちらも明るい時間が長い方が上）。 */
  hint: Said;
  turn: Said;
  narrow: Said;
}
/** 図の字。 */
export interface SunFigureSaid {
  solstice: Said;
  set: LaneSaid;
  rise: LaneSaid;
}
export const sunFigureSaid = (i: SolsticeInput): SunFigureSaid => {
  const [setDay, riseDay, set, rise, flat] = [md(i.setTurn.date), md(i.riseTurn.date), sayClock(i.turns.set), sayClock(i.turns.rise), i.turns.riseFlat];
  const about = say`${riseDay} ごろ ${rise}`;
  return {
    solstice: say`冬至 ${md(i.solstice.date)}`,
    set: { name: say`夕方（日の入り）`, hint: say`上ほど遅い`, turn: say`${setDay} ごろ ${set}`, narrow: say`${setDay} ${set}` },
    rise: { name: say`朝（日の出）`, hint: say`下ほど遅い`, turn: flat ? say`${about}（${md(flat.from)}〜${md(flat.to)} 同じ）` : about, narrow: say`${riseDay} ${rise}` },
  };
};
/** 根拠の行：時刻は計算、冬至の日時は暦要項か計算。 */
const basisOf = ({ solstice: s }: SolsticeInput): Said => say`日の出・日の入りは計算・冬至 ${md(s.date)} ${sayClock(s.at.replace(/^0/, ""))}（${s.source === "naoj" ? say`暦要項` : say`計算`}）`;

/** 主文のほかの、札の字。どの段にも入らない日は null。 */
export interface SunSaid {
  note: Said;
  /** 分けの見出し：「12/5 ごろから今日まで」。 */
  lead: Said;
  cells: readonly ShiftCell[];
  speech: Said;
  figure: SunFigureSaid;
  basis: Said;
}
export const sunSaid = (i: SolsticeInput): SunSaid | null =>
  i.now && {
    note: noteOf(i, i.now.stage, i.now.away),
    lead: say`${since(i.now.shifts)}今日まで`,
    cells: shiftCells(i.now.shifts),
    speech: shiftSpeech(i.now.shifts),
    figure: sunFigureSaid(i),
    basis: basisOf(i),
  };

const evidence = (i: SolsticeInput) => [`solstice@${i.station}:${i.base}`, i.solstice.ref, i.timesRef, `rev${i.conds.rev}`];
const rule = (id: string, stage: SolsticeStage, forms: WordRule<SolsticeInput>["forms"], formOf: (i: SolsticeInput) => FormKey | null): WordRule<SolsticeInput> => ({
  id,
  version: 1,
  mainIndicator: "sun.turn",
  conditions: [BASE, inStage(stage)],
  forms,
  formOf,
  bind: () => ({}),
  evidence,
  tests: ["test/words/solstice.test.ts"],
  fallbackIds: [],
});

export const SOLSTICE_WORDS: readonly WordRule<SolsticeInput>[] = [
  rule("sun.turn.before", "before", both("昼はまだ短くなっていますが、日の入りはもう遅くなっています"), solForm),
  rule("sun.turn.day", "day", both("今日は冬至。夕方はもう延びていて、朝はまだ遅くなります"), solForm),
  rule("sun.turn.after.early", "afterEarly", both("冬至を過ぎました。夕方はもう延びていて、朝はまだ遅くなります"), solForm),
  rule("sun.turn.after.longer", "afterLonger", { computed: "昼は長くなってきましたが、朝はまだ遅くなります" }, timeForm),
  rule("sun.turn.riseFlat", "riseFlat", { computed: "日の出はいちばん遅いころです。このあと朝も早くなっていきます" }, timeForm),
  rule("sun.turn.bothLonger", "bothLonger", { computed: "朝も夕方も、明るい時間が延びています" }, timeForm),
];
export const SOLSTICE_WORDS_BY_ID: ReadonlyMap<string, WordRule<SolsticeInput>> = new Map(SOLSTICE_WORDS.map((r) => [r.id, r]));
/** 主文（作りで互いに排他）。 */
export const SOLSTICE_MAIN: readonly string[] = SOLSTICE_WORDS.map((r) => r.id);

/** Worker の札の文：朝と夕方の折り返し。 */
export const solsticeSaid = (s: Stated<OnDay<SolsticeInput>>): Said | null => sayState(SOLSTICE_MAIN, SOLSTICE_WORDS_BY_ID, s);
