// 予報がこの先動きそうか（12/25 渡辺さん「この予報が今後どの程度変わりそうか？が知りたい」「土台の作成から入りましょう」）。
// ある対象日の、L 日前に出た気象庁の最高・最低の予報について、そのとき分かっていた手がかりを数え、段（level）を決める。
// 決めるのは状態だけで、文は持たない。呼ぶのは毎日の判定の記録（worker/src/records/forecastMove.ts）だけで、画面には出さない。
//
// 「外れやすい型」（shared/forecastTypes.ts）とは問いが違う：あちらは実際の気温と外れるか、こちらは前日の予報までに予報が動くか。
//
// 意味の契約：
//   動いた：L 日前の予報から前日の予報まで、2℃ 以上（予報の変化の要約と同じ線、shared/forecastChanges.ts TEMP_STEP）。
//   手がかり（どれも L 日前の時点で手に入る物だけ）：
//     models … モデルの真ん中が気象庁の予報から離れている。モデルは場所のくせ（直前の実測とのずれの平均）を引いてから比べる。
//     issue  … 気象庁の予報が、1 日前に出た予報から大きく動いたばかり。
//     rain   … 降水確率が高い。最高だけ（最低では関係があると言えなかった）。
//   予報どうしは混ぜない：モデルの値で気象庁の予報を直したり、平均したりしない。離れを手がかりとして数えるだけ。
//   材料が 1 つでも欠けたら決めない（unknown とわけ）。欠けを「手がかり無し」に数えない。
//   段：手がかりの数。最高は 0・1・2 以上、最低は 0・1 以上（最低の 2 つは件数が足りず、分けて言えない）。
//   決めるのは数えた 5 日前と 3 日前だけ。線の値と根拠は台帳（moveGrounds.ts の move.*、research/forecast-move/README.md）。
import { TEMP_STEP } from "../forecastChanges";
import { FORECAST_MODELS, type ForecastModel } from "../forecastModels";
import { MOVE_GROUNDS, type MoveGroundsId } from "./moveGrounds";

export type MoveItem = "max" | "min";
/** 数えた「何日前」。ほかの日数は決めない。 */
export const MOVE_LEADS = [5, 3] as const;
/** 使うモデル（Open-Meteo の名前）。そろわない日は決めない。 */
export const MOVE_MODELS = FORECAST_MODELS;
export type MoveModel = ForecastModel;

const MODELS = MOVE_GROUNDS["move.clue.models"].value;
const ISSUE = MOVE_GROUNDS["move.clue.issue"].value;
const RAIN = MOVE_GROUNDS["move.clue.rain"].value;

const finite = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);
const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** 1 時間ごとの気温（1〜24 時、順に）から日の最高・最低。24 時間そろわなければ null（一部の時間だけの最高を、日の最高にしない）。 */
export function rangeOfHours(hours: readonly (number | null | undefined)[]): Record<MoveItem, number> | null {
  if (hours.length !== 24 || !hours.every(finite)) return null;
  const xs = hours as readonly number[];
  return { max: Math.max(...xs), min: Math.min(...xs) };
}

/**
 * モデルの場所のくせ：同じモデル・同じ何日前の「予報 − 実測」の平均。errors は、予報を出した日の前日から順にさかのぼった biasDays 日分
 * （比べられない日は null）。それより前は見ない。比べられた日が biasMin 日に足りなければ null（くせが分からない）。
 */
export function biasOf(errors: readonly (number | null)[]): number | null {
  const e = errors.slice(0, MODELS.biasDays).filter(finite);
  return e.length >= MODELS.biasMin ? mean(e) : null;
}

export interface MoveInput {
  item: MoveItem;
  /** 何日前の予報か。 */
  lead: number;
  /** 気象庁の、L 日前に出た予報（℃）。 */
  issue: number | null;
  /** 気象庁の、同じ対象日の L+1 日前に出た予報（℃）。 */
  before: number | null;
  /** 気象庁の、L 日前に出た降水確率（％）。最低では見ない。 */
  pop: number | null;
  /** モデルごとの、L 日前の時点の予報（℃）と場所のくせ。 */
  models: Readonly<Partial<Record<MoveModel, { value: number | null; bias: number | null }>>>;
}

export type MoveClueId = "models" | "issue" | "rain";
export type MoveClue =
  /** gap：モデルの真ん中 − 気象庁の予報（℃）。side：モデルが気象庁より高い側か低い側か（手がかりが無ければ null）。 */
  | { id: "models"; on: boolean; gap: number; side: "higher" | "lower" | null }
  /** step：気象庁の予報 − 1 日前に出た予報（℃）。 */
  | { id: "issue"; on: boolean; step: number }
  | { id: "rain"; on: boolean; pop: number };
export type MoveMissing = "issue" | "before" | "pop" | "models" | "bias";
/** none：手がかり無し、some：あり（最高は 1 つ・最低は 1 つ以上）、many：2 つ以上（最高だけ）。 */
export type MoveLevel = "none" | "some" | "many";
export type MoveLook =
  | { status: "ok"; item: MoveItem; lead: number; level: MoveLevel; clues: MoveClue[]; groundsIds: MoveGroundsId[] }
  | { status: "unknown"; item: MoveItem; lead: number; missing: MoveMissing[] }
  | { status: "refused"; item: MoveItem; lead: number; reason: "lead" };

/** 真ん中（偶数個なら真ん中の 2 つの平均）。 */
function middleOf(xs: readonly number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
}

/** L 日前の時点の手がかりと段。 */
export function moveLookOf(x: MoveInput): MoveLook {
  const { item, lead } = x;
  if (!(MOVE_LEADS as readonly number[]).includes(lead)) return { status: "refused", item, lead, reason: "lead" };
  const missing: MoveMissing[] = [];
  if (!finite(x.issue)) missing.push("issue");
  if (!finite(x.before)) missing.push("before");
  if (item === "max" && !finite(x.pop)) missing.push("pop");
  const models = MOVE_MODELS.map((m) => x.models[m]);
  if (!models.every((m) => finite(m?.value))) missing.push("models");
  else if (!models.every((m) => finite(m?.bias))) missing.push("bias");
  if (missing.length) return { status: "unknown", item, lead, missing };

  const issue = x.issue as number;
  const gap = middleOf(models.map((m) => (m!.value as number) - (m!.bias as number))) - issue;
  const apart = Math.abs(gap) >= MODELS.gap;
  const step = issue - (x.before as number);
  const clues: MoveClue[] = [
    { id: "models", on: apart, gap, side: apart ? (gap > 0 ? "higher" : "lower") : null },
    { id: "issue", on: Math.abs(step) >= ISSUE.step, step },
  ];
  if (item === "max") clues.push({ id: "rain", on: (x.pop as number) >= RAIN.pop, pop: x.pop as number });
  const n = clues.filter((c) => c.on).length;
  return {
    status: "ok",
    item,
    lead,
    level: n === 0 ? "none" : item === "max" && n >= 2 ? "many" : "some",
    clues,
    groundsIds: clues.map((c) => `move.clue.${c.id}` as const),
  };
}

/** 答え合わせ：L 日前の予報から前日の予報まで、大きく動いたか（by：上がれば正）。どちらかが無ければ null。 */
export function moveOutcomeOf(issue: number | null, dayBefore: number | null): { moved: boolean; by: number } | null {
  if (!finite(issue) || !finite(dayBefore)) return null;
  const by = dayBefore - issue;
  return { moved: Math.abs(by) >= TEMP_STEP, by };
}
