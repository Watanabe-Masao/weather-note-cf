// 気温の下がりの候補（WPE M3b 土台、12/8 設計審査）：研究済みの型 temp.fallSharp@2 の定義で、その日に終わる 2 時間の気温の変化から、
// 下がった区間（成立）・下がらなかった区間（不成立）・端が使えない区間（不明）を、すべて返す。
// M3a（recipe.rainCool@1）と M3b（1日の気温グラフ）は、どちらもここだけを使う（演算・品質の処理を複製しない：試験 A）。
//   - 計算：temp.change@2 の共通の計算（tempChangePairs：正常値だけ・疑問値を除く・0.1℃ に丸める）。Reference（いつもの上がり）は使わない。
//   - 定義：幅と閾値は temp.fallSharp@2 の定義から読む（数をここに書かない）。
//   - 時間：対象の期間に終わる組だけ（前の日の値は、変化を求めるために借りるだけ。MI-03）。
//   - 判定できないわけ：構造（Missing）が正本。文字（tempWhyText）は構造から作る（M1b B）。
// rainCool.ts から移しただけ（M3a の golden は変わらない）。
import { MS_H, gridOf, isoOf, strictMsOf } from "./grid";
import { analysisFrame, type AnalysisFrame } from "./intervals";
import { checkSeries, type Op, usable } from "./op";
import { tempChange, tempChangePairs } from "./ops/tempChange";
import { PATTERNS, patternName } from "./patterns";
import type { Evidence, Series } from "./types";

/** 気温の下がりの定義を借りる研究済みの型（名前と版で固定）。 */
export const TEMP_FALL = "temp.fallSharp@2";

/**
 * 判定できないわけ 1 つ（M1b B、12/8 渡辺さん）：どの観測時刻の値が、どの記号で使えなかったか。
 * 正本はこの構造。理由の文字（why）は、この構造から作る（別々に作らない）。
 * code は WPE が外した理由の記号そのまま（absent・欠測・quality:…・doubtful など。op.ts の usable の excluded）。
 */
export interface Missing {
  t: string;
  code: string;
}

/** 気温の端の理由の文字（構造から作る。M1a からの文字と同じ）。 */
export const tempWhyText = (m: readonly Missing[]) => `気温の端が使えない：${m.map((x) => `${x.t}（${x.code}）`).join("・")}`;

/** 研究済みの型の、下がりの幅（時間）と閾値（℃）。 */
export function tempFallDef(): { win: number; maxFall: number } {
  const d = PATTERNS.find((p) => patternName(p) === TEMP_FALL);
  const cond = d?.all.find((c) => c.feature === "maxFall");
  const win = d?.features?.win;
  if (!d || !cond || typeof win !== "number") throw new Error(`${TEMP_FALL} の定義が無い`);
  return { win, maxFall: cond.value };
}

/** 気温の下がりの候補 1 つ（観測の間の区間）。ok：下がった（true）・下がらなかった（false）・端が使えない（null）。 */
export interface FallCandidate {
  /** 区間の始まり・終わり（ms）。 */
  start: number;
  end: number;
  /** 変化量（℃、終わり − 始まり。0.1℃ に丸めた値）。端が使えなければ null。 */
  d: number | null;
  ok: boolean | null;
  /** 端が使えないときだけ。 */
  missing?: Missing[];
}

/**
 * 対象の期間（from〜to、ms）に終わる 2 時間の気温の変化を、すべて候補にする。
 * temp の期間は、対象の期間の始まりの win 時間前から（前の日を借りる）。満たさなければ投げる。who は投げるときの名前。
 */
export function tempFallCandidates(temp: Series, from: number, to: number, who: string): FallCandidate[] {
  checkSeries(tempChange as Op<string>, temp);
  const { win, maxFall } = tempFallDef();
  const tu = usable(temp, tempChange);
  const tg = gridOf(temp, tu.points);
  const k = Math.round(win / tg.stepH);
  if (Math.abs(k * tg.stepH - win) > 1e-9) throw new Error(`${who}：気温の刻み（${tg.stepH} 時間）が幅 ${win} 時間に合わない`);
  if (strictMsOf(temp.frame!.from) > from - win * MS_H) throw new Error(`${who}：temp の期間は、対象の期間の ${win} 時間前から（前の日を借りる。${temp.frame!.from}）`);
  const tempWhy = new Map(tu.excluded.map((x) => [strictMsOf(x.t), x.why]));
  return tempChangePairs(tg, k)
    .filter((x) => x.end > from && x.end <= to)
    .map((x) =>
      x.d === null
        ? { start: x.start, end: x.end, d: null, ok: null, missing: x.missing.map((ms) => ({ t: isoOf(ms), code: tempWhy.get(ms) ?? "欠測" })) }
        : { start: x.start, end: x.end, d: x.d, ok: -x.d >= maxFall },
    );
}

/** 気温の下がりの候補 1 つ（結果の形。時刻は ISO）。why は missing から作った文字（M1b B：構造が正本）。 */
export interface TempFallDrop {
  start: string;
  end: string;
  d: number | null;
  ok: boolean | null;
  why?: string;
  missing?: Missing[];
}

/** その日の気温の下がり（temp.fallSharp@2 を、すべての組で）。 */
export interface TempFallResult {
  asset: string;
  frame: AnalysisFrame;
  params: { win: number; maxFall: number };
  /** その日に終わる組すべて（成立・不成立・不明）。時刻の順。 */
  drops: TempFallDrop[];
  counts: { fall: number; no: number; unknown: number };
  /** 不明の組が無い（成り立つ組をすべて見つけた）。 */
  complete: boolean;
  /** 成り立った組の両端の観測の点（詳細で両端の値を示す：M3b-D03）。 */
  evidence: Evidence[];
}

/**
 * その日の気温の下がりを、すべての組で求める（M3b）。temp は対象の期間の win 時間前から終わりまで（analysisFrame で、期間を覆うことを確かめる：M3b-P03）。
 * 期間の中で値の無い時刻は、格子の上で欠けた時刻になり、その時刻を端に持つ組は「不明」になる（少ない候補だけで「該当しない」にしない）。
 */
export function runTempFall(temp: Series, target: { from: string; to: string }): TempFallResult {
  if (temp.var !== "hour.temp") throw new Error(`${TEMP_FALL}：hour.temp の系列を渡す（${temp.var} が来た）`);
  const frame = analysisFrame({ temp }, target, TEMP_FALL);
  const c = tempFallCandidates(temp, strictMsOf(target.from), strictMsOf(target.to), TEMP_FALL);
  const drops: TempFallDrop[] = c.map((x) => ({
    start: isoOf(x.start),
    end: isoOf(x.end),
    d: x.d,
    ok: x.ok,
    ...(x.missing ? { why: tempWhyText(x.missing), missing: x.missing } : {}),
  }));
  const ends = new Set(c.filter((x) => x.ok === true).flatMap((x) => [x.start, x.end]));
  const evidence = usable(temp, tempChange).evidence.filter((e) => ends.has(strictMsOf(e.t)));
  const unknown = drops.filter((x) => x.ok === null).length;
  return {
    asset: TEMP_FALL,
    frame,
    params: tempFallDef(),
    drops,
    counts: { fall: drops.filter((x) => x.ok === true).length, no: drops.filter((x) => x.ok === false).length, unknown },
    complete: unknown === 0,
    evidence,
  };
}
