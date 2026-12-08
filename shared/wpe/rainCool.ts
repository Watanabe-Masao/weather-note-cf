// 組み合わせ「雨と冷え込み」（recipe.rainCool@1、WPE M1a PR 4、設計 第3版 8章、中間審査 MI-03・04・12・14、2026-12-06）。
// M1a の見本：今ある雨と気温で、入力 → 区間 → 型 → 最小の複合 → 結果と根拠・由来、を一本通す。画面にはまだ出さない（M3a）。
//
// 言うこと（主張は overlaps だけ）：「雨の積算区間と、気温が 3.5℃ 以上下がった観測の間の区間が、時間の上で重なった」。
//   区間の重なりを確かめただけで、雨と冷え込みが実際に同時に起きたこと・雨が冷やしたこと（原因）・前線の通過は言わない（MD-01）。
// 研究済みの計算を使う（MD-17）：気温の変化は temp.change@2 の共通の計算（tempChangePairs：正常値だけ・疑問値を除く・0.1℃ に丸める）、
//   下がりの閾値と幅は、研究済みの型 temp.fallSharp@2 の定義から読む（数をここに書かない）。閾値だけ同じにした別の計算は作らない。
// 時間（MI-03）：判定する日（対象の期間）に終わった変化だけを数える。変化を求めるために、前の日の値を借りる（入力の期間）。
//   雨は、対象の期間の中の時間だけ。
// 欠測（MD-03・中間審査 7章）：
//   - 気温：両端の一方が欠けた組は「不明」の候補（中の欠測は、両端があれば計算する：T12）。
//   - 雨：値のある時間で、at 以上なら雨の候補（成立）、at 未満なら候補にしない。欠測の時間は「降ったかもしれない」不明の候補。
//   - 雨の意味（M1a 完了審査 MF-04、数と単位の正本 N5、補修 3）：雨の区間は「1時間の降水量が正（0 mm より多い）で、rainAt 以上の時間」。
//     rainAt は正の数だけ（0 や負は断る：0 mm の「降水なし」を雨にしない）。観測の刻み（気象庁の 0.5 mm）の倍数にする制限は付けない。
//     at 未満の正の量は「条件に届かない」で、「降水なし」とは別（どちらも候補にしないが、意味を混ぜない）。
// 入口（MC-01・MF-05・MF-09）：雨と気温は既存の入力の契約（checkSeries：単位・粒度・有限・時刻・取得元）を通す。
//   時刻は厳しく読む（strictMsOf）。対象の期間の端は、系列の時間の格子（刻み）にそろったものだけ。
//     雨がすべて正常な 0 mm なら候補が無く、不成立と決まる。雨がすべて欠測なら、気温しだいで不明。
// 全体の答えと一覧の完全さは relateAll（intervals.ts）で分ける。
import { MS_H, gridOf, isoOf, strictMsOf } from "./grid";
import { analysisFrame, type AnalysisFrame, type Candidate, type Pair, relateAll, type Tolerance } from "./intervals";
import { checkSeries, type Op, opName, type Param, usable } from "./op";
import { seriesFeatures } from "./ops/features";
import { tempChange, tempChangePairs } from "./ops/tempChange";
import { PATTERNS, patternName } from "./patterns";
import { type FetchState, type InputOrigin, provenanceOf, type Traced } from "./provenance";
import type { Recipe } from "./recipes";
import type { Evidence, Series } from "./types";

/** 気温の下がりの定義を借りる研究済みの型（名前と版で固定。版が変われば、この組み合わせも版を上げる）。 */
export const RAIN_COOL_DROP = "temp.fallSharp@2";

export const RAIN_COOL: Recipe = {
  id: "recipe.rainCool",
  version: 1,
  label: "雨の積算区間と、気温の急な下がり（観測の間の区間）が、時間の上で重なった",
  uses: [opName(seriesFeatures), opName(tempChange)],
  patterns: [RAIN_COOL_DROP],
  file: "shared/wpe/rainCool.ts",
  params: {
    // 下限は意味で決める：雨は正の量（0 mm の降水なしは雨でない）。rainAt は 0 より大きい数だけ（runRainCool の入口で確かめる）。
    rainAt: { value: 0.5, unit: "mm", basis: "雨の区間＝1時間の降水量が正で、これ以上の時間。既定の 0.5 は気象庁の観測のいちばん小さい単位（観測ではこれより少ない正の量は記録されない。予報の刻みは未確認）。仮" },
    lag: { value: 0, unit: "時間", basis: "雨の区間の前後に、これだけずれても重なりとみなす許す差（0＝実際の重なりだけ。仮）", min: 0, max: 6 },
  },
};

type Key = "rainAt" | "lag";

/** 研究済みの型の、下がりの幅と閾値。 */
function dropDef(): { win: number; maxFall: number } {
  const d = PATTERNS.find((p) => patternName(p) === RAIN_COOL_DROP);
  const cond = d?.all.find((c) => c.feature === "maxFall");
  const win = d?.features?.win;
  if (!d || !cond || typeof win !== "number") throw new Error(`recipe.rainCool：${RAIN_COOL_DROP} の定義が無い`);
  return { win, maxFall: cond.value };
}

/** 構成資産に実際に効く値（公開の入口が、依存の研究済みの値と照らす。MF-06）。 */
export function rainCoolComponentParams(): Record<string, Record<string, number>> {
  const { win, maxFall } = dropDef();
  return { [RAIN_COOL_DROP]: { win, maxFall }, [opName(tempChange)]: { win } };
}

/**
 * 判定できないわけ 1 つ（M1b B、12/8 渡辺さん）：どの観測時刻の値が、どの記号で使えなかったか。
 * 正本はこの構造。理由の文字（why）は、この構造から rainWhyText・tempWhyText で作る（別々に作らない）。
 * code は WPE が外した理由の記号そのまま（absent・欠測・quality:… など。op.ts の usable の excluded）。
 */
export interface Missing {
  t: string;
  code: string;
}

/** 雨の時間の理由の文字（構造から作る。M1a からの文字と同じ）。 */
export const rainWhyText = (m: readonly Missing[]) => m.map((x) => `${x.t} の雨が使えない（${x.code}）`).join("・");
/** 気温の端の理由の文字（構造から作る。M1a からの文字と同じ）。 */
export const tempWhyText = (m: readonly Missing[]) => `気温の端が使えない：${m.map((x) => `${x.t}（${x.code}）`).join("・")}`;

export interface RainCoolPair {
  /** missing：判定できない側だけに付く（why と同じ時に付く。足した欄：M1b B、版は @1 のまま）。 */
  rain: { start: string; end: string; ok: boolean | null; why?: string; missing?: Missing[] };
  drop: { start: string; end: string; d: number | null; ok: boolean | null; why?: string; missing?: Missing[] };
  by?: "actual" | "tolerance";
  common?: { start: string; end: string };
  why?: string;
}

export interface RainCoolResult {
  recipe: string;
  /** 主張の種類（区間の関係だけ。現象の同時の発生・原因は言わない）。 */
  claim: "overlaps";
  state: "match" | "no" | "unknown";
  /** 不明の組が残らない（成り立つ組をすべて見つけた）。 */
  complete: boolean;
  frame: AnalysisFrame;
  params: Record<Key, number> & { win: number; maxFall: number };
  matches: RainCoolPair[];
  unknown: RainCoolPair[];
  counts: { rain: number; rainUnknown: number; drops: number; dropUnknown: number; pairs: number; no: number };
  /** 成り立った組の根拠になった観測の点（雨の時間と、気温の両端）。 */
  evidence: Evidence[];
}

const iso = (ms: number) => isoOf(ms);

/**
 * 雨と冷え込みを、1つの対象の期間（ふつうはその日：YYYY-MM-DDT00:00〜翌日 00:00）で判定する。
 * rain の期間は対象の期間を覆う。temp の期間は、対象の期間の始まりの win 時間前から（前の日を借りる）。
 * 地点・観測と予報・asOf・区切りがそろわなければ投げる（analysisFrame）。
 */
export function runRainCool(rain: Series, temp: Series, target: { from: string; to: string }, over: Partial<Record<Key, number>> = {}): RainCoolResult {
  if (rain.var !== "hour.rain") throw new Error(`recipe.rainCool：rain に hour.rain の系列を渡す（${rain.var} が来た）`);
  if (temp.var !== "hour.temp") throw new Error(`recipe.rainCool：temp に hour.temp の系列を渡す（${temp.var} が来た）`);
  for (const [k, v] of Object.entries(over)) {
    const def = (RAIN_COOL.params as Record<string, Param>)[k];
    if (!def) throw new Error(`recipe.rainCool：知らないパラメータ ${k}`);
    if (typeof v !== "number" || !Number.isFinite(v) || (def.min !== undefined && v < def.min) || (def.max !== undefined && v > def.max)) throw new Error(`recipe.rainCool：${k} の値が範囲の外（${v}）`);    if (k === "rainAt" && !(v > 0)) throw new Error(`recipe.rainCool：rainAt は 0 より大きい数（0 mm の「降水なし」を雨にしない。${v}）`);
  }
  // 既存の入力の契約（MC-01）：単位・粒度・有限・時刻・取得元・材料の変数
  checkSeries(seriesFeatures as Op<string>, rain);
  checkSeries(tempChange as Op<string>, temp);
  const frame = analysisFrame({ rain, temp }, target, "recipe.rainCool");
  const p = { rainAt: RAIN_COOL.params.rainAt.value, lag: RAIN_COOL.params.lag.value, ...over } as Record<Key, number>;
  const { win, maxFall } = dropDef();
  const from = strictMsOf(target.from);
  const to = strictMsOf(target.to);

  // 雨の候補：対象の期間の中の時間。at 以上が続く時間を1つの区間に。欠測の時間は不明の候補。
  const ru = usable(rain, seriesFeatures);
  const rg = gridOf(rain, ru.points);
  // 対象の期間の端は、雨の時間の格子にそろったものだけ（MF-05：10:30 のような端で、区間の途中から数えない）
  for (const [what, ms] of [["始まり", from], ["終わり", to]] as const) {
    if (!rg.slots.some((x) => x.start === ms || x.end === ms)) throw new Error(`recipe.rainCool：対象の期間の${what}（${iso(ms)}）が雨の時間の格子（${rg.stepH} 時間ごと）にそろっていない`);
  }
  const rainWhy = new Map(ru.excluded.map((x) => [strictMsOf(x.t), x.why]));
  const rainC: Candidate[] = [];
  /** 候補ごとの判定できないわけ（rainC と同じ並び）。 */
  const rainM: (Missing[] | undefined)[] = [];
  let run: { start: number; end: number } | null = null;
  const flush = () => {
    if (run) (rainC.push({ span: { start: run.start, end: run.end, meaning: "accumulation" }, ok: true }), rainM.push(undefined));
    run = null;
  };
  for (const s of rg.slots) {
    if (s.start < from || s.end > to) continue;
    // 雨＝正の量で rainAt 以上（rainAt は正なので、0 mm は届かない）
    if (s.v !== null && s.v > 0 && s.v >= p.rainAt) {
      if (run && run.end === s.start) run.end = s.end;
      else (flush(), (run = { start: s.start, end: s.end }));
      continue;
    }
    flush();
    if (s.v === null) {
      const m = [{ t: iso(s.end), code: rainWhy.get(s.end) ?? "欠測" }];
      rainC.push({ span: { start: s.start, end: s.end, meaning: "accumulation" }, ok: null, why: rainWhyText(m) });
      rainM.push(m);
    }
  }
  flush();

  // 気温の候補：temp.change@2 の共通の計算。対象の期間に終わる組だけ（前の日の値は借りるだけ）。
  const tu = usable(temp, tempChange);
  const tg = gridOf(temp, tu.points);
  const k = Math.round(win / tg.stepH);
  if (Math.abs(k * tg.stepH - win) > 1e-9) throw new Error(`recipe.rainCool：気温の刻み（${tg.stepH} 時間）が幅 ${win} 時間に合わない`);
  if (strictMsOf(temp.frame!.from) > from - win * MS_H) throw new Error(`recipe.rainCool：temp の期間は、対象の期間の ${win} 時間前から（前の日を借りる。${temp.frame!.from}）`);
  const tempWhy = new Map(tu.excluded.map((x) => [strictMsOf(x.t), x.why]));
  const pairs = tempChangePairs(tg, k).filter((x) => x.end > from && x.end <= to);
  const dropC: Candidate[] = [];
  const dropD: (number | null)[] = [];
  const dropM: (Missing[] | undefined)[] = [];
  for (const x of pairs) {
    const span = { start: x.start, end: x.end, meaning: "betweenObservations" as const };
    if (x.d === null) {
      const m = x.missing.map((ms) => ({ t: iso(ms), code: tempWhy.get(ms) ?? "欠測" }));
      dropC.push({ span, ok: null, why: tempWhyText(m) });
      dropM.push(m);
    } else (dropC.push({ span, ok: -x.d >= maxFall }), dropM.push(undefined));
    dropD.push(x.d);
  }

  const tol: Tolerance = { beforeH: p.lag, afterH: p.lag };
  const r = relateAll(rainC, dropC, "overlaps", tol);
  const pairOf = (q: Pair): RainCoolPair => {
    const a = rainC[q.a];
    const b = dropC[q.b];
    return {
      rain: { start: iso(a.span.start), end: iso(a.span.end), ok: a.ok, ...(a.why ? { why: a.why } : {}), ...(rainM[q.a] ? { missing: rainM[q.a] } : {}) },
      drop: { start: iso(b.span.start), end: iso(b.span.end), d: dropD[q.b], ok: b.ok, ...(b.why ? { why: b.why } : {}), ...(dropM[q.b] ? { missing: dropM[q.b] } : {}) },
      ...(q.related.by ? { by: q.related.by } : {}),
      ...(q.related.common ? { common: { start: iso(q.related.common.start), end: iso(q.related.common.end) } } : {}),
      ...(q.why ? { why: q.why } : {}),
    };
  };
  const matches = r.matches.map(pairOf);

  // 根拠：成り立った組の、雨の時間（積算の区間の終わりの時刻）と、気温の両端の観測（区間の始まり・終わりの時刻の値）。
  const rainT = new Set<number>();
  const tempT = new Set<number>();
  for (const q of r.matches) {
    const a = rainC[q.a].span;
    for (let t = a.start + MS_H; t <= a.end; t += MS_H) rainT.add(t);
    tempT.add(dropC[q.b].span.start).add(dropC[q.b].span.end);
  }
  const msT = strictMsOf;
  const evidence = [...ru.evidence.filter((e) => rainT.has(msT(e.t))), ...tu.evidence.filter((e) => tempT.has(msT(e.t)))];

  return {
    recipe: `${RAIN_COOL.id}@${RAIN_COOL.version}`,
    claim: "overlaps",
    state: r.state,
    complete: r.complete,
    frame,
    params: { ...p, win, maxFall },
    matches,
    unknown: r.unknown.map(pairOf),
    counts: {
      rain: rainC.filter((c) => c.ok === true).length,
      rainUnknown: rainC.filter((c) => c.ok === null).length,
      drops: dropC.filter((c) => c.ok === true).length,
      dropUnknown: dropC.filter((c) => c.ok === null).length,
      pairs: r.counts.pairs,
      no: r.counts.no,
    },
    evidence,
  };
}

/** 雨と冷え込みを走らせ、由来（入力の指紋・構成資産と実際の値・再現の区分）を外側に付ける（中間審査 MI-12）。 */
export function runRainCoolTraced(
  rain: Series,
  temp: Series,
  target: { from: string; to: string },
  origin: InputOrigin,
  over: Partial<Record<Key, number>> = {},
  fetched: { rain?: FetchState[]; temp?: FetchState[] } = {},
): Traced<RainCoolResult> {
  const result = runRainCool(rain, temp, target, over);
  const { win, maxFall, rainAt, lag } = result.params;
  return {
    result,
    provenance: provenanceOf(`${RAIN_COOL.id}@${RAIN_COOL.version}`, { rainAt, lag }, { rain, temp }, origin, fetched as Record<string, FetchState[]>, [
      { asset: opName(seriesFeatures), kind: "op" },
      { asset: opName(tempChange), kind: "op", params: { win } },
      { asset: RAIN_COOL_DROP, kind: "pattern", params: { win, maxFall } },
    ]),
  };
}
