// 正本管理: which copy of a day's weather the app keeps when a new one arrives.
//
// Sources, from most to least authoritative:
//   気象庁の確定値 (jma-fixed) ＞ 気象庁の暫定値 (jma) ＞ AMeDAS 速報 (amedas) ＞ 予報 (forecast)
//
// A new copy does not win on its source alone. The decision also looks at when each source was
// requested (an answer to an older request never replaces a newer one; `freshness`) and whether it
// is a correction (a whole JMA page with a newer ledger version replaces the old values, even when
// they were fixed; a broken page never does). The number of filled fields is not compared (R4-01). Gaps are filled from a
// lower source field by field, and each filled field keeps its own source in `origin`, so a day can
// mix measured temperatures with a forecast radiation without losing where each came from.
//
// Pure functions: no storage, no network. The store calls `decide*` for every write.

import { hasAllHours } from "../../shared/fixed";
import { consistentSky, wmoTextIfKnown } from "../../shared/wmoWeather";
import type { WeatherRow } from "../../shared/types";
import type { DayRecord, HourRecord, OriginTimes } from "./db";

/**
 * "jma-forecast"：気象庁の予報（府県・週間天気予報）の値を予報の日に重ねたもの（src/data/official.ts）。保存はせず、
 * 画面に出すときに重ねる：観測（amedas）より下、Open-Meteo の予報（forecast）より上。
 */
export type Origin = "jma-fixed" | "jma" | "amedas" | "jma-forecast" | "forecast";

export const RANK: Record<Origin, number> = { "jma-fixed": 4, jma: 3, amedas: 2, "jma-forecast": 1.5, forecast: 1 };

/**
 * What a forecast may lend to a measured row: only values the measuring source does not have at
 * all (AMeDAS has no solar radiation; 肌感（日なた） needs it). A forecast never stands in for a
 * measured value that is merely missing: that gap stays a gap. The forecast's weather for an
 * observed hour is kept too, marked as the forecast's, so a report can set what was forecast beside
 * what the person saw. AMeDAS reports the weather only where it is observed (気象台, hourly, 2026-11-21):
 * there the observed weather stays, and the forecast's is kept beside it as `forecastWeather`.
 */
const FORECAST_LENDS = new Set(["solar"]); // AMeDAS has no radiation. 天気の文と番号は forecastSky（R7-11）

/** Row keys that describe the row rather than hold a weather value. */
const META = new Set(["date", "n", "type", "provider", "raw", "quality", "unpublished", "provisional", "origin", "from", "solarSource", "confidence", "spread", "forecastWeather", "jmaSources", "jmaWeatherCode", "columns"]);

/** Where a day record as a whole came from. */
export function dayOrigin(r: Pick<DayRecord, "kind" | "source">): Origin {
  if (r.source === "forecast") return "forecast";
  if (r.source === "recent") return "amedas";
  return r.kind === "fixed" ? "jma-fixed" : "jma";
}

/**
 * Where one hourly row came from. Each saved row carries its own source (`from`), because a day's
 * hours can mix observations and forecast; the record's source is only a summary. Rows saved
 * before `from` existed fall back to the row type and the record.
 */
export function hourOrigin(row: WeatherRow, rec: Pick<HourRecord, "kind" | "source">): Origin {
  if (typeof row.from === "string" && row.from in RANK) return row.from as Origin;
  if (row.type === "forecast") return "forecast";
  if (rec.source === "jma") return rec.kind === "fixed" ? "jma-fixed" : "jma";
  return "amedas";
}

/** 行の欄ごとの出どころ（origin）。行の型では決まっていない欄なので、形の確かめと型の言い方をここ 1 か所にまとめる（12/16 外部レビュー 1-2）。 */
const originOf = (row: WeatherRow): Partial<Record<string, Origin>> | undefined =>
  row.origin != null && typeof row.origin === "object" ? (row.origin as Partial<Record<string, Origin>>) : undefined;

/** A field without a value: empty, or still unpublished by its own source and not filled from another. */
const missing = (row: WeatherRow, k: string) =>
  row[k] == null || row[k] === "" || ((row.unpublished ?? []).includes(k) && !originOf(row)?.[k]);

/** 取得元が欠測とした欄（気象庁の表の「×」「///」。元の文字が残っている）。まだ出ていない空・対象外の空とは分ける。 */
export const confirmedMissing = (row: WeatherRow, k: string): boolean => row[k] == null && /^(×|\/\/\/)$/.test(String(row.raw?.[k] ?? ""));

/** Value fields of a row (not its description). */
export function valueFields(row: WeatherRow): string[] {
  return Object.keys(row).filter((k) => !META.has(k));
}

/** The source of one field of a row whose own source is `own`. */
export function fieldOrigin(row: WeatherRow, field: string, own: Origin): Origin {
  return originOf(row)?.[field] ?? own;
}

// ---- 責務2 欄の単位：どの値を採るか（計画 v0.4 3.5） ---------------------------------------------------------------

/**
 * 欄 `k` に、`fill`（出どころ fillOrigin）の値を採るか。`base` は持っている行。`newer` は取得元ごとの依頼の時刻で、`fill` の方が新しい取得元。
 * 値の有無・欄の実際の出どころ・順位・新旧・確定の写しの扱い・予報の補完の決まりを、ここだけで決める。
 */
function adopts(base: WeatherRow, baseOrigin: Origin, fill: WeatherRow, fillOrigin: Origin, k: string, newer: ReadonlySet<Origin> | undefined): boolean {
  if (missing(fill, k)) return false;
  // 観測の行に予報から貸す天気の文と番号は、1つのまとまりとして forecastSky で決める（R7-11）。
  if (base.type === "actual" && SKY.has(k) && fieldOrigin(fill, k, fillOrigin) === "forecast") return false;
  // 気象庁が確定の写しで欠測とした値（「×」「///」）は、下の取得元で埋めない。値が無いこと自体が確定した観測資料の事実
  // （外部レビュー第4回 R4-06：速報 → 確定の順だと速報で埋まり、確定 → 速報の順だと欠測で、届く順で答えが変わっていた）。
  const fixedBase = fieldOrigin(base, k, baseOrigin) === "jma-fixed";
  if (fixedBase && confirmedMissing(base, k)) return false;
  // 確定の写しは写しまるごとで採る：値の無い欄（空欄・欄なし。夜の日照など、意味を特定できないものも）を、観測の下の取得元
  // （暫定・速報）で埋めない（外部レビュー第4回・再審査 R4R-04：速報 → 確定の順だと速報の値が入り、確定 → 速報の順だと空のままで、
  // 届く順で答えが変わっていた。日の記録は前から埋めていない）。予報から借りる日射・天気（FORECAST_LENDS）は下の決まりのまま。
  if (fixedBase && RANK[fieldOrigin(fill, k, fillOrigin)] >= RANK.amedas) return false;
  // 前に下の取得元から埋めた値は、上の取得元の値が届いたら置き換える（12/2：昨日の 24時の天気に、予報から借りた天気が
  // 残り、あとで気象庁の表に出た「晴れ」が入らなかった。埋めた値も数に入るので、同じ取得元の新しい写しが「完全さで負けて」いた）。
  // 予報の新しい写しの空欄を、同じ予報の古い写しの値で埋めない（12/16 外部の点検 B16、段3 中の決まり①）。予報は写しまるごとが
  // その時の予報で、新しい写しに無い値は「今の予報では分からない」。古い値を入れると、取得の時刻は新しいのに中身は前の予報になり、
  // 時間数からも見抜けない（古い 0mm で「雨の予報はありません」と言えてしまう）。観測の行は別の決まり（下）のまま。
  if (missing(base, k) && baseOrigin === "forecast" && fieldOrigin(fill, k, fillOrigin) === "forecast" && !newer?.has("forecast")) return false;
  if (!missing(base, k)) {
    const was = fieldOrigin(base, k, baseOrigin);
    const now = fieldOrigin(fill, k, fillOrigin);
    // 上の取得元の値は置き換える。同じ取得元の値は、その取得元の依頼が新しい写しなら置き換える（`newer`：取得元ごとの依頼の時刻で
    // 比べた結果。外部レビュー第4回・再審査 R4R-01、KV-07・08：気象庁の行の欠けを埋めた速報の値が、依頼の新しい速報で置き換わらなかった）。
    // 確定の写しは写しまるごとなので、ここでは置き換えない。
    const higher = RANK[was] < RANK[now];
    const fresher = was === now && was !== "jma-fixed" && !!newer?.has(now);
    if (!higher && !fresher) return false;
  }
  // 予報が観測の行に貸すのは、観測に無い日射・天気だけ。前に借りた値は、依頼の新しい予報なら新しくする（再審査 R4R-05：
  // 取得元ごとの依頼の時刻の決まりと同じ。観測の値・未公表の欄は埋めない）。
  // 予報の決まりは、行の出どころではなく、その欄の実際の出どころで見る（外部レビュー第5回 R5-07：予報から借りた値を持つ速報の
  // 行から気象庁の行を埋めると、行の出どころが速報なので決まりが効かず、気象庁がまだ出していない日射に予報の値が入っていた）。
  const lent = fieldOrigin(fill, k, fillOrigin) === "forecast";
  const relend = fieldOrigin(base, k, baseOrigin) === "forecast" && !!newer?.has("forecast");
  if (lent && base.type === "actual" && (!FORECAST_LENDS.has(k) || (base[k] != null && !relend) || (base.unpublished ?? []).includes(k))) return false;
  // 日射は、行が測った日射（radiation、気象庁の表は MJ/㎡）を持つ・まだ出ていないときは貸さない（欄の名前が違うだけで観測の値。12/4）。
  if (lent && base.type === "actual" && k === "solar" && measuresRadiation(base, baseOrigin)) return false;
  return true;
}

/**
 * 行が日射を測っている：測った日射（radiation）がある、まだ出ていない、取得元が欠測とした（「×」「///」）、
 * 気象庁の1時間ごとの表に日射の列があり（行の columns）、その時間が空欄で未公表でないもの（取得は夜の空欄を未公表にしない：
 *   worker/src/jma-tables.ts の NIGHT_BLANK。日の出・日の入りのまわりの扱いは観測の側＝chartMetrics の observedRadiation が決める）。
 *   列があったか分からない行（columns の無い古い保存行・ほかの取得元）は、測っているとは言わない（これまでどおり借りる）。
 * どれも観測の項目があるので、予報の日射で埋めない（外部レビュー 12/4 11:43：欠測の行に予報の日射が入っていた。
 * 12/6 22:03 渡辺さん：暫定の日の夜に予報の日射が貸され、日の日射量が出なかった）。速報（アメダス）の行は日射の項目を持たないので、これまでどおり借りる。
 */
const measuresRadiation = (r: WeatherRow, own: Origin) =>
  (typeof r.radiation === "number" && fieldOrigin(r, "radiation", own) !== "forecast") ||
  (r.unpublished ?? []).includes("radiation") ||
  confirmedMissing(r, "radiation") ||
  (r.radiation == null && r.raw?.radiation === "" && Array.isArray(r.columns) && r.columns.includes("radiation") && fieldOrigin(r, "radiation", own) !== "forecast");

/**
 * 合わせたあとの行（out、なければ base）に、予報から借りた日射（solar）と、日射を測っている印（測った値・未公表・欠測）が同居して
 * いたら、借りた日射を外す。持っていた行の分も、保存行から欠けを埋めたときに一緒に入った分も（外部レビュー 12/4 11:43：前は元の
 * base を見ていたので、保存行から radiation と solar が一緒に入る道で戻っていた）。新しく貸さないことは adopts が決める。
 */
function dropLentSolar(out: WeatherRow | null, base: WeatherRow, baseOrigin: Origin): WeatherRow | null {
  const cur = out ?? base;
  if (cur.type !== "actual" || cur.solar === undefined || fieldOrigin(cur, "solar", baseOrigin) !== "forecast" || !measuresRadiation(cur, baseOrigin)) return out;
  const o = out ?? draft(base);
  delete o.solar;
  delete originOf(o)?.solar;
  delete o.raw.solar;
  delete o.quality.solar;
  return o;
}

// ---- 予報の天気の文と番号（DS-01、R5-15・R7-11、12/4 決定。段階3C） -------------------------------------------------

/** 予報の天気のまとまり：文と番号。 */
const SKY = new Set(["weather", "weatherCode"]);
type Sky = { text: string | null; code: number | null };

/** 行が持っている予報の天気の組（文は、借りた weather か、観測の天気の横の forecastWeather）。 */
function skyOf(r: WeatherRow, own: Origin): Sky {
  const text =
    fieldOrigin(r, "weather", own) === "forecast" && typeof r.weather === "string" && r.weather
      ? r.weather
      : typeof r.forecastWeather === "string" && r.forecastWeather
        ? r.forecastWeather
        : null;
  const code = fieldOrigin(r, "weatherCode", own) === "forecast" && typeof r.weatherCode === "number" ? r.weatherCode : null;
  return { text, code };
}

/**
 * 新しい候補の組を、採ってよい形にする（DS-01 の採り方の表）。そろっていて食い違わない → そのまま。番号だけ → 決まった変換（WMO）で
 * 文が決まれば組にする。文だけ → 番号は分からない（文から番号は決められない）。食い違う・何も無い → 採らない（null）。
 */
function usableSky(c: Sky): Sky | null {
  if (c.code != null) {
    const t = wmoTextIfKnown(c.code);
    if (!t) return null;
    if (c.text != null && c.text !== t) return null;
    return { text: t, code: c.code };
  }
  return c.text != null ? { text: c.text, code: null } : null;
}

/**
 * 観測の行（out、なければ base）に、予報の天気の組を置く。文の置き場所は、観測の天気が無ければ weather、観測の天気がある・
 * まだ出ていない・確定の欠測なら forecastWeather（観測の天気は上書きしない）。組は、まだ持っていなければ採り、持っていれば
 * 依頼の新しい予報でだけ一緒に新しくする。違う予報の文と番号を混ぜない。借りた天気の上に観測の天気が来たら、組を横に移す
 * （観測 → 予報の順と同じ答えにする：届く順から独立、不変条件 b）。変えるものが無ければ out をそのまま返す。
 */
function forecastSky(out: WeatherRow | null, base: WeatherRow, baseOrigin: Origin, fill: WeatherRow, fillOrigin: Origin, newer: ReadonlySet<Origin> | undefined): WeatherRow | null {
  if (base.type !== "actual") return out;
  const held = skyOf(base, baseOrigin);
  const has = held.text != null || held.code != null;
  const cand = usableSky(skyOf(fill, fillOrigin));
  // 持っている組は、食い違っていれば直してから使う（古いデータ：監査 B）。新しい候補が採れないときも、食い違った組のまま残さない。
  const want = cand && (!has || !!newer?.has("forecast")) ? cand : consistentSky(held.text, held.code);
  const cur = out ?? base;
  const wOrigin = fieldOrigin(cur, "weather", baseOrigin);
  const observed = cur.weather != null && cur.weather !== "" && wOrigin !== "forecast";
  // 観測の表が天気を書いていない（未公表の印）か、× ・/// と書いた時間は、予報の組を観測の欄に入れず横に置く。確定の写しに限らず、
  // 暫定の写しの記号も守る（外部レビュー第8回 R8-01：暫定の × ・/// が予報の天気で埋まり、元の記号も消えていた）。
  const blocked = (cur.unpublished ?? []).includes("weather") || confirmedMissing(cur, "weather");
  const slot = observed || blocked ? "forecastWeather" : "weather";
  const now = skyOf(cur, baseOrigin);
  const inSlot = slot === "weather" ? wOrigin === "forecast" && cur.weather === want.text : cur.forecastWeather === want.text && !(wOrigin === "forecast" && cur.weather != null);
  if (now.text === want.text && now.code === want.code && (want.text == null || inSlot)) return out;
  const o = out ?? draft(base);
  const origin = o.origin as Record<string, Origin>;
  const fromFill = cand != null && want === cand && fill.weather === want.text && fieldOrigin(fill, "weather", fillOrigin) === "forecast";
  if (slot === "weather") {
    if (want.text != null) {
      o.weather = want.text;
      origin.weather = "forecast";
      if (fromFill && fill.raw?.weather !== undefined) o.raw.weather = fill.raw.weather;
      else delete o.raw.weather;
      if (fromFill && fill.quality?.weather) o.quality.weather = fill.quality.weather;
      else delete o.quality.weather;
    } else if (wOrigin === "forecast") {
      o.weather = null;
      delete origin.weather;
      delete o.raw.weather;
      delete o.quality.weather;
    }
    delete o.forecastWeather;
    delete origin.forecastWeather;
  } else if (want.text != null) {
    o.forecastWeather = want.text;
    origin.forecastWeather = "forecast";
  } else {
    delete o.forecastWeather;
    delete origin.forecastWeather;
  }
  if (want.code != null) {
    o.weatherCode = want.code;
    origin.weatherCode = "forecast";
  } else if (fieldOrigin(o, "weatherCode", baseOrigin) === "forecast") {
    delete o.weatherCode;
    delete origin.weatherCode;
  }
  return o;
}

// ---- 責務3 記録への反映：採った値と付属の情報をそろえる -------------------------------------------------------------

/** 書き込み先（`base` の写し。元の文字・品質・出どころは別の箱）。 */
const draft = (base: WeatherRow): WeatherRow => ({ ...base, raw: { ...base.raw }, quality: { ...base.quality }, origin: { ...((base.origin as object) ?? {}) } });

/** 欄 `k` に `fill` の値を書き、元の文字・品質・出どころ・未公表を、その値と同じ候補のものにそろえる。 */
function writeField(out: WeatherRow, fill: WeatherRow, fillOrigin: Origin, baseOrigin: Origin, k: string): void {
  out[k] = fill[k];
  // 値の付属の情報（元の文字・品質）は、値と同じ候補のものにする。無ければ古い分を消す。置き換えたとき（#715 外部レビュー R2-01）も、
  // 欠けを埋めたとき（不変条件 g、KV-04：欠測「×」の品質 missing が、埋めた値に残っていた）も同じ。
  if (fill.raw?.[k] !== undefined) out.raw[k] = fill.raw[k];
  else delete out.raw[k];
  if (fill.quality?.[k]) out.quality[k] = fill.quality[k];
  else delete out.quality[k];
  const from = fieldOrigin(fill, k, fillOrigin);
  if (from === baseOrigin) {
    delete (out.origin as Record<string, Origin>)[k];
    // 自分の取得元の値になった欄は、その取得元がまだ出していない（unpublished）扱いのまま残さない（R2-02：出どころの印を外すと、
    // 「未公表で埋めた値も無い」として値が隠れる）。新しい写しでもまだ出ていないなら残す。
    if (!(fill.unpublished ?? []).includes(k) && (out.unpublished ?? []).includes(k)) out.unpublished = (out.unpublished as string[]).filter((u) => u !== k);
  } else (out.origin as Record<string, Origin>)[k] = from;
}

/**
 * `base` に、`fill` から採る欄（`adopts`）を書き入れた行。採る欄が無ければ `base` そのもの。
 * 埋めた欄・置き換えた欄は、出どころを `origin` に持つ。
 */
export function fillFrom(base: WeatherRow, baseOrigin: Origin, fill: WeatherRow | null, fillOrigin: Origin, newer?: ReadonlySet<Origin>): WeatherRow {
  if (!fill) return base;
  let out: WeatherRow | null = null;
  for (const k of valueFields(fill)) {
    if (!adopts(base, baseOrigin, fill, fillOrigin, k, newer)) continue;
    out ??= draft(base);
    writeField(out, fill, fillOrigin, baseOrigin, k);
  }
  // 予報の天気の文と番号は1つのまとまり（R7-11）。観測の天気がある時間は、文を「予報の天気」として横に残す（肌感の記録の
  // 「予報は何だったか」のため）。
  out = forecastSky(out, base, baseOrigin, fill, fillOrigin, newer);
  out = dropLentSolar(out, base, baseOrigin);
  if (out && !Object.keys(out.origin as object).length) delete out.origin;
  return out ?? base;
}

/**
 * 依頼の時刻の比べ方（計画 v0.4 3.5「新旧の比べ方は契約で一度だけ定める」、段階3B）。`n` が新しい写し、`o` が持っている写しの、
 * 同じ取得元の依頼の時刻（ms、0 は分からない）。
 *  - newer：新しい写しの依頼が新しい
 *  - older：新しい写しの依頼が古い（古い依頼の返事）
 *  - same：同じ依頼の時刻（分かっているとき）
 *  - unknown：どちらも分からない（0 どうし）
 * どう採るか（記録の単位・確定の時間の記録・欄の単位）は、それぞれの所で決める（外部レビュー第7回 R7-03：決まりは機械的にまとめない）。
 */
export type Freshness = "newer" | "older" | "same" | "unknown";
export function freshness(n: number, o: number): Freshness {
  if (n > o) return "newer";
  if (n < o) return "older";
  return n === 0 ? "unknown" : "same";
}

export type Verdict =
  /** Take the new copy (gaps filled from the old one). */
  | "replace"
  /** Keep the old copy (gaps filled from the new one). */
  | "keep";

/**
 * The rule, for one day (or one hour). `fetched` is when each copy was requested (ms; 0 if unknown).
 *  - A higher source replaces a lower one.
 *  - The same source replaces when it was requested no earlier: that is an update, or, for fixed
 *    data, an official correction. Its gaps are filled from the old copy (R4-01).
 *  - Otherwise the old copy stays, and only its gaps are filled from the new one.
 */
export function verdict(
  old: { origin: Origin; row: WeatherRow | null; fetched: number },
  next: { origin: Origin; row: WeatherRow | null; fetched: number },
): Verdict {
  if (!old.row) return "replace";
  if (!next.row) return "keep"; // "no row" never erases a row
  const a = RANK[old.origin];
  const b = RANK[next.origin];
  if (b > a) return "replace";
  if (b < a) return "keep";
  const f = freshness(next.fetched, old.fetched);
  if (f === "older") return "keep"; // answer to an older request
  // 同じ取得元・同じ依頼の時刻の写し：届いた順では決めず、持っている写しを残す（欠けだけ埋める。再審査 R4R-01-D）。
  // store は取得ごとに依頼の時刻を増やすので、ふつうは起きない。時刻が分からない（0）どうしは今までどおり新しく届いた方。
  if (f === "same") return "keep";
  // 同じ取得元で依頼が新しい写しは採る（欄の数では比べない：外部レビュー第4回 R4-01。欄の数で比べると、まだ出ていない欄がある
  // 新しい写しが、値のある欄ごと捨てられていた）。新しい写しに無い欄は、今の写しから埋める（呼ぶ側の fillFrom）。
  return "replace";
}

/**
 * 訂正の版（台帳の rev）を持てるのは、気象庁の表の写しだけ（外部レビュー第4回 R4-02。台帳は気象庁の表の訂正の一覧）。
 * 速報・予報の写しの rev は版として使わない（null）。取得元の違う版どうしは比べない。
 */
type Versioned = { rev?: number; kind?: string; source?: string };
const revOf = (r: Versioned): number | null => (r.source === "jma" ? (r.rev ?? 0) : null);
/** 台帳で、持っている写しのあとに訂正が載った（新しい写しが気象庁の表で、版が上）。持っている写しが気象庁の表でなければ版 0 と見る。 */
const corrected = (old: Versioned, next: Versioned) => {
  const n = revOf(next);
  return n != null && n > (revOf(old) ?? 0);
};
/**
 * 訂正の版が古い写し（不変条件 l、KV-03）：台帳で訂正されたあとの気象庁の写しを持っているところに、訂正の前の版の写しが届いた。
 * 依頼の時刻が新しくても（端末やエッジに残っていた古い写しなど）、訂正の前の値には戻さない。欠けも埋めない：訂正で取り消された値
 * （空・「×」）を、取り消しの前の値で埋め直さないため（R4-03）。比べるのは気象庁の写しどうしだけ。
 */
const stale = (old: Versioned, next: Versioned) => {
  const o = revOf(old);
  const n = revOf(next);
  return o != null && n != null && n < o;
};

/**
 * A correction is applied only from a whole JMA page. Empty values on a whole page are what JMA
 * now publishes (a withdrawn value is a correction too); a page with a missing row or hour is a
 * broken fetch and never replaces anything, whatever the ledger says.
 */
const wholeDay = (r: DayRecord) => r.source === "jma" && !!r.row && r.row.date === r.date;
const wholeHours = (r: HourRecord) => r.source === "jma" && hasAllHours(r.date, r.rows);

/** Every row records its own source, so it survives saving and reading back. */
function stamp(rec: HourRecord): HourRecord {
  if (rec.rows.every((r) => typeof r.from === "string")) return rec;
  return { ...rec, rows: rec.rows.map((r) => (typeof r.from === "string" ? r : { ...r, from: hourOrigin(r, rec) })) };
}

/**
 * 記録の版は、その記録の気象庁の表の写しの版だけ（外部レビュー第4回・再審査 R4R-03）。速報・予報の記録は版を持たない
 * （store は取得元に関わらず台帳の版を付けて渡すので、ここで外す）。
 */
function ownRev<T extends DayRecord | HourRecord>(rec: T): T {
  if (rec.source === "jma" || rec.rev == null) return rec;
  const { rev: _rev, ...rest } = rec;
  return rest as T;
}

/**
 * 記録の取得元ごとの依頼の時刻（再審査 R4R-01）。持っていればそれを使う。旧い記録（持っていない）は、取得元が1つなら記録の
 * 依頼の時刻を使い、取得元が混ざっていれば分からない（空。時刻を作らない：R4R-01-B）。分からない取得元は、次の取得で決まる。
 */
export function originTimes(rec: DayRecord | HourRecord): OriginTimes {
  if (rec.fetchedAtByOrigin) return rec.fetchedAtByOrigin;
  const seen = new Set<string>();
  const add = (row: WeatherRow, own: Origin) => {
    seen.add(own);
    for (const o of Object.values((row.origin as Record<string, string> | undefined) ?? {})) seen.add(o);
  };
  if ("rows" in rec) for (const r of rec.rows) add(r, hourOrigin(r, rec));
  else {
    seen.add(dayOrigin(rec));
    if (rec.row) add(rec.row, dayOrigin(rec));
  }
  return seen.size === 1 ? { [[...seen][0]]: rec.fetchedAt ?? 0 } : {};
}
const timeOf = (t: OriginTimes, o: Origin) => t[o] ?? 0;
function mergeTimes(a: OriginTimes, b: OriginTimes): OriginTimes {
  const out: OriginTimes = { ...a };
  for (const [o, t] of Object.entries(b)) if (t != null && t > (out[o] ?? -Infinity)) out[o] = t;
  return out;
}
/** 新しい写しの方が依頼の新しい取得元。 */
function newerOrigins(old: OriginTimes, next: OriginTimes): Set<Origin> {
  return new Set(Object.entries(next).flatMap(([o, t]) => (t != null && freshness(t, old[o] ?? 0) === "newer" ? [o as Origin] : [])));
}
const sameTimes = (a: OriginTimes | undefined, b: OriginTimes) => !!a && Object.keys(a).length === Object.keys(b).length && Object.entries(b).every(([o, t]) => a[o] === t);
function withTimes<T extends DayRecord | HourRecord>(rec: T, times: OriginTimes): T {
  return sameTimes(rec.fetchedAtByOrigin, times) ? rec : { ...rec, fetchedAtByOrigin: times };
}

// ---- 責務1 記録の単位：候補を採ってよいか（計画 v0.4 3.5） -------------------------------------------------------

/**
 * 記録の単位で決まる道：持っている記録が無い・訂正・訂正の前の版。決まれば採る記録を返し、欄ごとに合わせるなら null。
 * 時間と日で同じ決まり（表がそろったかの見方 `whole` と、採るときの整え方 `take`（時間は行ごとの出どころを付ける）だけが違う）。
 */
function byRecord<T extends DayRecord | HourRecord>(old: T | undefined, next: T, nT: OriginTimes, whole: (r: T) => boolean, take: (r: T) => T): T | null {
  if (!old) return withTimes(take(next), nT);
  // A correction listed in the ledger after `old` was saved: JMA's new copy is the authority, even
  // if it now has fewer values (a value withdrawn is also a correction) — but only from a whole page.
  if (corrected(old, next)) return whole(next) ? withTimes(take(next), nT) : old;
  // 訂正の前の版の写しは、確定でも暫定でも、持っている写しを置き換えず、欠けも埋めない（R4-02・R4-03）。
  if (stale(old, next)) return old;
  return null;
}

/**
 * 確定の記録を持っているとき（記録の単位、段階3B）：確定の記録は、依頼の新しい（または時刻の分からない）、そろった確定の写しでだけ
 * 置き換え、ほかの写しでは欄も埋めない（確定は写しまるごと）。同じ依頼の時刻（分かっているとき）は持っている写しを残す（R5-02）。
 * 時間と日で同じ決まり。「そろった」の見方 `whole`（時間は 24 時間、日は行がある）と、採るときの整え方 `take` だけが違う。
 */
function fixedHeld<T extends DayRecord | HourRecord>(old: T, next: T, oT: OriginTimes, nT: OriginTimes, whole: (r: T) => boolean, take: (r: T) => T): T {
  const f = freshness(timeOf(nT, "jma-fixed"), timeOf(oT, "jma-fixed"));
  return next.kind === "fixed" && whole(next) && (f === "newer" || f === "unknown") ? withTimes(take(next), nT) : old;
}

/** The day record to keep when `next` arrives while `old` is held. */
export function decideDay(old: DayRecord | undefined, nextIn: DayRecord): DayRecord {
  const next = ownRev(nextIn);
  const nT = originTimes(next);
  const decided = byRecord(old, next, nT, wholeDay, (r) => r);
  if (decided || !old) return decided ?? next;
  // 新旧は、取得元ごとの依頼の時刻で比べる（再審査 R4R-01）。
  const oT = originTimes(old);
  // 確定の記録（行がある）：時間の記録と同じ決まり。行の無い確定の記録は、行のある写しで置き換わる（下の verdict）。
  if (dayOrigin(old) === "jma-fixed" && old.row) return fixedHeld(old, next, oT, nT, (r) => dayOrigin(r) === "jma-fixed" && !!r.row, (r) => r);
  const o = { origin: dayOrigin(old), row: old.row, fetched: timeOf(oT, dayOrigin(old)) };
  const n = { origin: dayOrigin(next), row: next.row, fetched: timeOf(nT, dayOrigin(next)) };
  if (verdict(o, n) === "replace") {
    // A lower source never lends fields to a fixed copy: fixed means JMA has every value.
    if (!next.row || next.kind === "fixed") return withTimes(next, nT);
    // 持っている写しの欄のうち、同じ取得元で依頼が新しいもの（newerOrigins(nT, oT)）は、新しい写しの古い値より優先する。新しい写しが
    // 合わせ済みの記録のとき（下の取得元の値を持つ）だけ効く（外部レビュー第6回 R6-01 の判定器で見つけた）。
    return { ...next, row: fillFrom(next.row, n.origin, old.row, o.origin, newerOrigins(nT, oT)), fetchedAtByOrigin: mergeTimes(oT, nT) };
  }
  if (old.kind === "fixed" || !old.row || !next.row) return old; // "no row" tells nothing about the values
  const times = mergeTimes(oT, nT);
  const row = fillFrom(old.row, o.origin, next.row, n.origin, newerOrigins(oT, nT));
  return row === old.row ? withTimes(old, times) : { ...old, row, fetchedAtByOrigin: times };
}

/** The hour record to keep: decided hour by hour, so observed hours and forecast hours can meet. */
export function decideHours(old: HourRecord | undefined, nextIn: HourRecord): HourRecord {
  const next = ownRev(nextIn);
  const nT = originTimes(next);
  const decided = byRecord(old, next, nT, wholeHours, stamp);
  if (decided || !old) return decided ?? next;
  const oT = originTimes(old);
  // Whole-record rule for JMA tables: a fixed day is replaced only by a newer whole fixed copy (a
  // correction), never by a partial or older one.
  if (old.kind === "fixed") return fixedHeld(old, next, oT, nT, wholeHours, stamp);
  const newer = newerOrigins(oT, nT);
  // 置き換えるときに、持っている行のほうが依頼の新しい取得元（合わせ済みの記録が新しい写しとして来たときだけ起きる。R6-01）。
  const newerBack = newerOrigins(nT, oT);
  const byHour = new Map<number, { row: WeatherRow; origin: Origin; fetched: number }>();
  // Only rows that belong here (this day, hours 1–24) take part: a stray row from a broken page
  // saved earlier never survives a merge.
  const belongs = (r: WeatherRow) => r.date === next.date && Number.isInteger(r.n) && r.n >= 1 && r.n <= 24;
  let changed = old.rows.some((r) => !belongs(r));
  // 新旧は、行の取得元ごとの依頼の時刻で比べる（再審査 R4R-01、KV-06：記録の時刻が1つだと、間に入った速報の時刻で、
  // 依頼の新しい気象庁の写しが「古い」とされていた）。
  for (const row of old.rows) if (belongs(row)) byHour.set(row.n, { row, origin: hourOrigin(row, old), fetched: timeOf(oT, hourOrigin(row, old)) });
  for (const row of next.rows) {
    if (!belongs(row)) continue;
    const cand = { row, origin: hourOrigin(row, next), fetched: timeOf(nT, hourOrigin(row, next)) };
    const held = byHour.get(row.n);
    if (!held) {
      byHour.set(row.n, cand);
      changed = true;
      continue;
    }
    if (verdict(held, cand) === "replace") {
      byHour.set(row.n, { ...cand, row: fillFrom(row, cand.origin, held.row, held.origin, newerBack) });
      changed = true;
    } else {
      const filled = fillFrom(held.row, held.origin, row, cand.origin, newer);
      if (filled !== held.row) {
        byHour.set(row.n, { ...held, row: filled });
        changed = true;
      }
    }
  }
  // 予報の新しい写しに無い時刻の、古い予報の行は残さない（B16）。予報は今日を含めて 16 日分を丸ごと取る（worker/src/open-meteo.ts
  // forecast_days）ので、新しい写しに無い時刻は範囲の中の欠け。古い行が残ると、新しい取得の時刻のまま前の予報の値が数えられる。
  // 観測の行（予報より上の取得元）は消さない。新しい写しが予報の行を 1 つも持たないとき（観測だけの写し）は何もしない。
  const nextForecast = next.rows.some((r) => belongs(r) && hourOrigin(r, next) === "forecast");
  if (nextForecast) {
    const inNext = new Set(next.rows.filter(belongs).map((r) => r.n));
    const nF = timeOf(nT, "forecast");
    for (const [n, h] of byHour)
      if (h.origin === "forecast" && !inNext.has(n) && freshness(nF, h.fetched) === "newer") {
        byHour.delete(n);
        changed = true;
      }
  }
  if (!changed && next.kind === old.kind) return withTimes(old, mergeTimes(oT, nT));
  const rows = [...byHour.values()].map((h) => (h.row.from === h.origin ? h.row : { ...h.row, from: h.origin })).sort((a, b) => a.n - b.n);
  // The record's source is a summary (the best among its rows); each row keeps its own in `from`.
  const best = Math.max(...[...byHour.values()].map((h) => RANK[h.origin]));
  const source: HourRecord["source"] = best >= RANK.jma ? "jma" : best === RANK.amedas ? "current" : "forecast";
  const kind = source === "jma" && next.kind === "fixed" ? "fixed" : "variable";
  // 依頼の時刻は、確定の写しどうしを比べるのに使う（上の old.kind === "fixed" の分かれ道。ここに来る old は確定でない）。暫定・速報の記録に確定の写しが入って確定の
  // 記録になったときは、その確定の写しの依頼の時刻にする。暫定の写しの時刻を持ち越すと、あとから届いた依頼の新しい確定の写しが
  // 「古い」として入らなかった（外部レビュー第4回 R4-04 の試験群 C で見つけた反例 KV-05）。
  const fetchedAt = kind === "fixed" ? (next.fetchedAt ?? 0) : Math.max(old.fetchedAt ?? 0, next.fetchedAt ?? 0);
  // 記録の版は、気象庁の表の行の版（R4R-03）。速報・予報の写しを合わせても、持っている気象庁の版を失わない。ここに来るとき、
  // 両方が気象庁の表なら版は同じ（違えば上の corrected・stale で決まっている）。
  const rev = source !== "jma" ? undefined : revOf(next) != null ? next.rev : old.rev;
  const { rev: _rev, ...rest } = next;
  const fetchedAtByOrigin = kind === "fixed" ? nT : mergeTimes(oT, nT);
  return { ...rest, rows, source, kind, fetchedAt, fetchedAtByOrigin, ...(rev ? { rev } : {}) };
}
