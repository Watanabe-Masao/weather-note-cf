// 日ごとの値の出どころの札（2026-11-23 渡辺さん「実績も何の実績、暫定も同様」「一つ一つデータの出典が分かるように」）。
//
//   確定：気象庁 過去の気象データ（確定値）       暫定：気象庁 過去の気象データ（暫定値）
//   速報：気象庁 アメダスの速報（表に載る前）     府県・週間：気象庁の府県・週間天気予報（src/data/official.ts）
//   補完：Open-Meteo（気象庁の予報が無い日）
// 気象庁の予報の日でも、気象庁に無い項目（平均・雨の量 …）は Open-Meteo：その値だけ印を付ける（omValue）。
// 今日は、ここまでの観測が予報の最高・最低を超えたら観測を優先（src/data/observed.ts、2026-11-24）：その値の出典は観測。
// 札は短く、説明はふだん隠して ⓘ で出す（同じ日、2026-11-23「こういう部分は基本的に隠して必要に応じて取り出せるように」）。

import type { Observed } from "../shared/claims/observedSoFar";
import { type ConfidenceLevel, issueOf, partsOf, type SourcePart, type SourceTag, type ValueSource } from "../shared/claims/source";
import { confSourceText, valueSourceText } from "../shared/words/source";
import type { JmaSource, JmaSources } from "./data/official";
import { splitOf } from "../shared/daySplit";
import { formatNumber } from "../shared/numbers";
import type { WeatherRow } from "../shared/types";
import { seriesInsufficient, withInsufficientMark } from "./compareBoardRead";

/** 出どころの言葉の入口。画面はここから受け取る。 */
export { OM_BIAS_NOTE } from "../shared/words/omBias";
export { BOARD_SOURCE, camsWord, confText, hoursMeanText, provisionalLead, sourceKindWord, sourceName, sourceText, sourceTitle } from "../shared/words/source";

const sourcesOf = (row: WeatherRow | null | undefined): JmaSources | null =>
  row?.type === "forecast" && row.jmaSources && typeof row.jmaSources === "object" ? (row.jmaSources as JmaSources) : null;

/** 今日、観測に替えた最高・最低（観測を優先、src/data/observed.ts）。 */
const observedOf = (row: WeatherRow | null | undefined): Observed =>
  row?.type === "forecast" && row.observed && typeof row.observed === "object" ? (row.observed as Observed) : {};

/** 観測に替えた値の出典。「N時まで」は気温を観測した最後の時刻（upTo）。極値の時刻（n）ではない（12/15 意味の鍵の再審査 K2-04）。upTo の無い前の形は n。 */
const seenOf = (o: { n: number; at?: string }, all: Observed): SourcePart => ({ upTo: all.upTo ?? o.n, ...(o.at && all.upToAt ? { at: all.upToAt } : {}) });
const issuePart = (s: JmaSource): SourcePart => issueOf(s.kind, s.issuedAt, s.placeName);

/** 気象庁の予報の値が重なった予報の日か。 */
/**
 * 信頼度が気象庁の信頼度か（週間天気予報の日）。そうでなければ、補完の日に Weather Note がアンサンブルのばらつきから計算した印。
 * 説明の言葉を出どころで分けるのに使う（12/14 保守：気象庁の C を「計算のばらつきが大きい」と、アプリの定義で説明していた。design-system 4.0a）。
 */
export const isJmaConfidence = (row: WeatherRow | null | undefined) => !!sourcesOf(row)?.confidence;

export const isJmaForecastDay = (row: WeatherRow | null | undefined) => {
  const s = sourcesOf(row);
  return !!s && Object.keys(s).length > 0;
};

/**
 * 1日の札。実績は provider と確定かどうかで、予報は重なった気象庁の値の発表の種類で（気温の出どころを先に：
 * 明後日は天気が府県天気予報、気温が週間天気予報で、表の数字は気温だから）。
 */
export function sourceTag(row: WeatherRow | null | undefined, kind: "fixed" | "variable" | null | undefined): SourceTag | "" {
  if (!row) return "";
  if (row.type === "forecast") {
    const s = sourcesOf(row);
    const lead = s?.max ?? s?.min ?? s?.dayWeather ?? s?.probability;
    if (!lead) return "filled";
    return lead.kind === "VPFD51" ? "pref" : "weekly";
  }
  if (kind === "fixed") return "fixed";
  const recent = row.provider === "JMA-recent" || row.provider === "JMA-amedas" || (row.provisional === true && row.provider !== "JMA");
  return recent ? "flash" : "provisional";
}

/** 表の行（系列の key）が、気象庁の予報のどの項目から来るか。無い行は Open-Meteo。 */
const JMA_FIELDS: Record<string, (keyof JmaSources)[]> = {
  max: ["max"],
  min: ["min"],
  range: ["max", "min"],
  probability: ["probability"],
};

/** 気象庁の予報の日に、この行の値だけ Open-Meteo か（点線の印）。補完の日（日ぜんぶ Open-Meteo）は札で分かるので false。 */
export function omValue(row: WeatherRow | null | undefined, key: string): boolean {
  const s = sourcesOf(row);
  if (!s || !Object.keys(s).length) return false;
  const fields = JMA_FIELDS[key];
  const obs = observedOf(row) as Record<string, unknown>;
  return !fields || fields.some((f) => !s[f] && !obs[f]);
}

/** 日の表の1つの項目の出どころ。予報でない行は null（札で足りる）。 */
export function valueSourceOf(row: WeatherRow | null | undefined, field: keyof JmaSources | string): ValueSource | null {
  if (row?.type !== "forecast") return null;
  const s = sourcesOf(row);
  const fields = JMA_FIELDS[field] ?? (field === "dayWeather" || field === "confidence" ? [field as keyof JmaSources] : null);
  const split = field === "rain" || field === "sun" ? splitOf(row, field) : null;
  if (split) return { kind: "split", upTo: split.upTo, ...(split.at ? { at: split.at } : {}) };
  const obs = observedOf(row);
  if (fields?.some((f) => f in obs) && fields.every((f) => f in obs || s?.[f])) return { kind: "jma", parts: partsOf(fields.map((f) => ((f === "max" || f === "min") && obs[f] ? seenOf(obs[f]!, obs) : issuePart(s![f]!)))), made: null };
  const from = fields?.map((f) => s?.[f]).filter((x): x is JmaSource => !!x) ?? [];
  // 降水確率（1 項目だけ）が 6 時間ごとから来たときは、Weather Note が選んだ値。
  if (from.length && from.length === fields?.length) return { kind: "jma", parts: partsOf(from.map(issuePart)), made: from[0]!.pop6?.length ? "topPop6" : null };
  return { kind: "filled", jmaDay: isJmaForecastDay(row) };
}
/** その出典の 1 行（ⓘ で出す）。 */
export const valueSource = (row: WeatherRow | null | undefined, field: keyof JmaSources | string): string | null => {
  const s = valueSourceOf(row, field);
  return s && valueSourceText(s);
};
/** 信頼度の出典の 1 行（気象庁の信頼度は発表の名前から。補完の日は Open-Meteo のリンクのあとにつなぐ）。 */
export const confSource = (row: WeatherRow | null | undefined, conf: ConfidenceLevel): string => confSourceText(conf, isJmaConfidence(row) ? valueSourceOf(row, "confidence") : null);

/** 表の行の値が気象庁の予報の値か（出典の札・目安の文に使う。書き方の桁は変えない、11/29）。 */
export function jmaValue(row: WeatherRow | null | undefined, key: string): boolean {
  const s = sourcesOf(row);
  const fields = JMA_FIELDS[key];
  return !!s && !!fields && fields.every((f) => !!s[f]);
}

/**
 * 日の値の書き方は、どの画面でも同じ（2026-11-24 渡辺さん「揃えてください」「テストで仕様として固める」）：
 * 表・1日の見出し・項目の札・比較のまとめ・日のまとめは、同じ日の同じ項目なら同じ数字を出す。
 * 桁は項目ごとに 1 つ（formatValue の桁）。出どころで変えない（2026-11-29 渡辺さん「20 と 20.3 ではなく 20.0。
 * その表示ブロックで丸めるなら丸める、丸めないなら丸めない」）。前は気象庁の予報の値だけ整数のまま（「20」）だった。
 * 資料不足の値には、どの項目でも気象庁の表と同じ「]」を添える（DS-10。12/24：前は最高・最低・雨だけで、日照・風・湿度・平均気温は印なしだった）。
 * 気象庁の予報が 1℃ 単位であることは、出典の札（府県・週間）と ⓘ で伝える。
 */
export const dayText = (row: WeatherRow | null | undefined, key: string, text: string) => withInsufficientMark(text, seriesInsufficient(row, key));

/** dayText の数から：v を digits 桁で書く。 */
export const dayFigure = (_row: WeatherRow | null | undefined, _key: string, v: number | null | undefined, digits = 1) =>
  v == null || !Number.isFinite(v) ? "—" : formatNumber(v, digits);

/**
 * その日の最高・最低（日の行の値。どの画面もここから：2026-11-24）。今日も同じで、1時間ごとの観測と予報から
 * 計算し直さない（そうすると表の気象庁の値と食い違う）。時間ごとの線と「ここまで／このあと」は時間の値のまま。
 */
export function dayHighLow(row: WeatherRow | null | undefined): { max: number | null; min: number | null } {
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return { max: n(row?.max), min: n(row?.min) };
}

/** 寒暖差の出典：最高・最低が両方気象庁なら「気象庁の値から Weather Note が計算」。 */
export function rangeSource(row: WeatherRow | null | undefined): string | null {
  const s = sourcesOf(row);
  const obs = observedOf(row);
  const part = (f: "max" | "min") => (obs[f] ? seenOf(obs[f]!, obs) : s?.[f] ? issuePart(s[f]!) : null);
  const [max, min] = [part("max"), part("min")];
  return max && min && valueSourceText({ kind: "jma", parts: partsOf([max, min]), made: "range" });
}

/** Open-Meteo のリンク（CC BY 4.0：値のそばにリンクとライセンス、FS-02）。 */
export const OPEN_METEO_URL = "https://open-meteo.com/";
export const OPEN_METEO_LICENCE_URL = "https://creativecommons.org/licenses/by/4.0/";
/** 気象庁 府県天気予報（高知県）のページ。 */
export const JMA_FORECAST_URL = "https://www.jma.go.jp/bosai/forecast/#area_type=offices&area_code=390000";
