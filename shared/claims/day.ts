// 実例 1：今日（ある日）の最高・最低・雨の主張（段2 工程2、移すだけ）。日の行から作る。
// 最高・最低は日の行の値（dayHighLow：どの画面もここから。時間ごとの値から計算し直さない）。雨は日の行の量。
// 印は項目ごと（SA-03）：予報の行なら、その項目に「予報」。資料不足（気象庁の表の「]」）・現象なし（「--」）も項目ごと。
// 今日の行で観測に替えた最高・最低（src/data/observed.ts の observed）は、行が予報でも、その項目は観測（12/14 意味の鍵の審査 MK-06）。
import type { BandMiss } from "./bandMiss";
import { whyMissing } from "../availability";
import { closingPending } from "../closing";
import type { WeatherRow } from "../types";
import { setOf } from "./period";
import { rulesOf } from "./rules";
import { DAY_REV, type Claim, type ClaimMarks, type ClaimValue, type UnknownWhy } from "./types";

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * 日の主張の対象（12/15 意味の鍵の再審査 MK-06）：1 日の観測・今日ここまでの観測・1 日の予報は、同じ日・同じ項目でも別の問い。
 * 定義の id で分ける：day.max（1 日の観測）、day.max.soFar（今日ここまでの観測）、day.max.forecast（1 日の予報）。
 * 日時が進んで観測が増えるのは、同じ対象の別の入力（取得時刻や極値は鍵に足さない）。
 */
export type DayTarget = "observed" | "soFar" | "forecast";
const DEF_TAIL: Readonly<Record<DayTarget, string>> = { observed: "", soFar: ".soFar", forecast: ".forecast" };
export const dayDef = (item: "max" | "min" | "rain", t: DayTarget): string => `day.${item}${DEF_TAIL[t]}`;

/** その行のその項目が、どの対象の値か。今日の行で観測に替えた最高・最低は、行が予報でも「今日ここまでの観測」（MK-06）。 */
export function dayTargetOf(row: WeatherRow, item: "max" | "min" | "rain"): DayTarget {
  const all = row.observed && typeof row.observed === "object" ? (row.observed as Record<string, unknown>) : null;
  if (item !== "rain" && all && typeof all[item] === "object" && all[item] != null) return "soFar";
  return row.type === "forecast" ? "forecast" : "observed";
}

/** 0 時の締めの前の速報の最高・最低か（正本は shared/closing.ts。ここから読む所のために出す）。 */
export { closingPending };

/**
 * 1 日の 1 項目の単独の値。鍵は地点・その日・時間帯（bands。時間ごとの値から作った帯の行なら、その帯）を持つ（12/14 意味の鍵の独立審査 MK-04）。
 * 帯の行と 1 日まるごとの行は、同じ日でも別の鍵。地点を空にして作らない（呼ぶ側が持っている地点を渡す）。
 * 帯の行の主張は、出どころを「時間ごとの記録から」と言い、値にしなかった日は帯の入口のわけ（miss）を持つ（12/15 再審査 2 回目 MK-03 の残り）。
 */
export function dayValueClaim(row: WeatherRow, place: string, item: "max" | "min" | "rain", bands: Iterable<string> | null = null, miss: BandMiss | null = null): Claim {
  if (!place) throw new Error("日の主張：地点が無い（鍵と無いわけの正本が地点を要る。MK-04）");
  // 時間帯は一度だけ読む（一度しか読めない反復子を、集まりと決まりの版で 2 回読まない。K2-03 と同じ）。
  const bs = bands == null ? [] : [...bands];
  const all = row.observed && typeof row.observed === "object" ? (row.observed as { upTo?: number } & Record<string, { n?: number } | number | undefined>) : null;
  const obs = item !== "rain" && all && typeof all[item] === "object" ? (all[item] as { n?: number }) : null;
  const target = dayTargetOf(row, item);
  const seen = target === "soFar";
  const fc = target === "forecast";
  const q = row.quality?.[item];
  // 0 時の締めの前の速報（worker/src/amedas.ts aggregateRecentDay：締めの観測の最高・最低がまだ無く、10 分ごとの観測から作った途中の値。
  // 品質は partial）：その日の最高は「少なくとも」、最低は「これ以下」（12/16 渡辺さん、段3 中の決まり①）。気象庁の表の「)」（準正常値）は
  // 気象庁が出した日の値なので、ここには入れない（出どころが JMA-recent のときだけ）。
  const early = item !== "rain" && !seen && closingPending(row, item);
  const v = num(row[item]);
  const unit = item === "rain" ? "mm" : "℃";
  const band = bs.length > 0;
  const value: ClaimValue =
    v == null && band && miss
      ? { kind: "unknown", v: null, unit, why: "bandGap" }
      : v != null
      ? // 今日ここまでの観測と締めの前の速報：最高は「少なくとも」、最低は「これ以下」（判断 4）。ほかは確定の値。
        { kind: seen || early ? (item === "max" ? "lower" : "upper") : "fixed", v, unit }
      : // 無いわけは値が無いわけの正本から（× は欠測、/// は観測値なし、空欄は判定できない。段3 の最初の条件 1）。資料不足だけは主張の側。
        { kind: "unknown", v: null, unit, why: q === "insufficient" ? "insufficient" : (whyMissing({ field: item, date: row.date, state: "ready", rows: [row], forecast: fc, station: place }) ?? "undetermined") };
  const marks: ClaimMarks = {
    ...(fc ? { forecast: true as const } : {}),
    ...(q === "insufficient" ? { insufficient: true as const } : {}),
    ...(!fc && q === "none" ? { noPhenomenon: true as const } : {}),
    // soFarUntil は気温を観測した最後の時刻、soFarAt はその極値の時刻（K2-04・R05：前は極値の時刻を「まで」に入れていた）。
    ...(seen ? { soFar: true as const, ...(typeof all?.upTo === "number" ? { soFarUntil: all.upTo } : {}), ...(typeof obs?.n === "number" ? { soFarAt: obs.n } : {}) } : {}),
  };
  return {
    key: { place, item, grain: "day", span: setOf([row.date], bs), side: "value", def: dayDef(item, seen ? "soFar" : fc ? "forecast" : "observed"), rev: DAY_REV, rules: rulesOf("day.target", bs.length > 0 && "band.complete") },
    value,
    marks,
    conds: v == null && band && miss ? { bandMiss: miss } : {},
    guarantee: fc ? "forecast" : "observed",
    source: band
      ? `時間ごとの記録から（選んだ時間帯の${item === "rain" ? "和" : item === "max" ? "最高" : "最低"}。予定した時刻がそろった日だけ値にする。src/bandRow.ts bandDayOf）`
      : item === "rain" ? "日の行の雨（WeatherRow.rain）" : seen ? "今日ここまでの観測（src/data/observed.ts、予報に届いたので観測を優先）" : "日の行の最高・最低（src/sourceTag.ts dayHighLow と同じ値）",
  };
}

/** 行の無い日の 1 項目の主張：値は不明で、わけは店の届き具合から（src/data/dayClaimOf.ts が決めて渡す）。 */
export function noRowClaim(o: { station: string; item: "max" | "min" | "rain"; date: string; target: "forecast" | "observed"; why: UnknownWhy }): Claim {
  return {
    // 値の無い主張も、問いの対象を持つ（MK-06）：今日と先の日は 1 日の予報、過ぎた日は 1 日の観測。
    key: { place: o.station, item: o.item, grain: "day", span: { from: o.date, to: o.date }, side: "value", def: dayDef(o.item, o.target), rev: DAY_REV, rules: rulesOf("day.target") },
    value: { kind: "unknown", v: null, unit: o.item === "rain" ? "mm" : "℃", why: o.why },
    marks: {},
    conds: {},
    guarantee: o.target,
    source: "日の状態（src/data/dayStates.ts dayStateOf）",
  };
}

/** 今日（ある日）の最高・最低・雨の 3 つ。 */
export const dayClaims = (row: WeatherRow, place: string): Claim[] => (["max", "min", "rain"] as const).map((k) => dayValueClaim(row, place, k));
