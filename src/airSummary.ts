// 空気質の読み方（2026-11-25 渡辺さん「大気質の UI」）。数字はモデルの値（CAMS）か、実測（そらまめくん、管理者だけ）。
//
// 決まり（design-system 4.0a）：どれが誰の値かを文に書く。CAMS は「予測」（今日と先の日）または「モデルの値」（過ぎた日）。
// 環境省の基準（PM2.5 の環境基準 1日平均 35 µg/m³ 以下、注意喚起の暫定的な指針 1日平均 70 µg/m³ を超えるとき）は日平均の値なので、
// 日平均とだけ並べる（1時間ごとの値とは比べない）。黄砂には気象庁の µg/m³ の目安が無いので、多い・少ないは言わず、
// いちばん多い時刻と値だけを言う。1日の時間がそろっていなければ「取得できた範囲」と添える（thread-rules）。
// PM2.5 の時間がそろっていない日は「日平均」と言わず「取得できた N時間の平均」と書き、基準の内側・外側も言わない
// （基準は参考として並べるだけ。11/25 レビュー）。
import { MIN_HOURS } from "../shared/availability";
import { formatNumber, roundJma } from "../shared/numbers";
import { AIR_DAY_HOURS, airDayStats } from "../shared/airDay";
import { AIR_STANDARDS } from "../shared/airStandards";
import type { AirHour, MeasuredHour } from "../shared/airQuality";
import type { Usual } from "../shared/airUsual";
import { dustHighHours, hourSpans, usualLine } from "./airVerdict";

/** 1日の時間の数。 */
/** 1日分そろったとみなす時間の数（DS-09、shared/availability.ts MIN_HOURS）。 */
const DAY_HOURS = MIN_HOURS.fullDay;

/** 環境省の PM2.5 の環境基準（1日平均、µg/m³ 以下）と、注意喚起の暫定的な指針（1日平均がこれを超えるとき）。 */
/**
 * 日平均を基準と比べる：見せる桁（整数、気象庁の四捨五入 roundJma）に丸めてから比べる（P1c-2、12/9 渡辺さん。DS-11「比べは表示の桁で」）。
 * 35.3 は「35・内側」、35.5 は「36・超える」。数字と言葉が食い違わない。
 */
export const overShown = (v: number, limit: number, digits = 0) => roundJma(v, digits) > limit;
/** 基準値は shared/airStandards.ts の正本から（P1c-1）。 */
export const PM25_STANDARD = AIR_STANDARDS.pm25.dayMean;
export const PM25_ALERT = AIR_STANDARDS.pm25.alertDayMean;

export interface AirDay {
  /** PM2.5 の日平均（値のある時間の平均、無ければ null）と、その時間の数。 */
  pmMean: number | null;
  pmHours: number;
  /** 黄砂のいちばん多い時刻と値（値が無ければ null）。 */
  dustMax: { h: number; v: number } | null;
  dustHours: number;
}

const finite = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

export function airDay(hours: AirHour[]): AirDay {
  // 1 日の値は shared/airDay.ts の正本で（P1a）。黄砂の最大の同点は早い時刻（P1c-2、12/9 渡辺さん。前は並びの先：前段 差 5）。
  const pm = airDayStats(hours.map((x) => x.pm2_5));
  const dust = airDayStats(hours.map((x) => x.dust), 0, hours.map((x) => x.h));
  return {
    pmMean: pm.mean,
    pmHours: pm.n,
    dustMax: dust.max == null ? null : { h: hours[dust.maxAt].h, v: dust.max },
    dustHours: dust.n,
  };
}

/** 「予測」（今日と先の日）か「モデルの値」（過ぎた日）。 */
export const camsWord = (kind: "past" | "forecast") => (kind === "forecast" ? "CAMS の予測" : "CAMS のモデルの値");

const part = (n: number) => (n < DAY_HOURS ? "、取得できた範囲" : "");

/**
 * まとめの大気の行に足す1文（値が1時間も無い・読み込み中なら null：無いことを「少ない」とは言わない）。
 * 例：「PM2.5 日平均 13・黄砂 最大 15 µg/m³（CAMS の予測）」
 */
export function airSummaryText(r: { kind: "past" | "forecast"; hours: AirHour[]; usual?: Usual } | null): string | null {
  if (!r || !r.hours.length) return null;
  const d = airDay(r.hours);
  // 基準値も添える（11/25 渡辺さん「ふだんより多いだけではなく基準値が欲しい」）。PM2.5 は環境省の環境基準（日平均 35 以下）を、
  // 24時間そろった日平均にだけ（1時間ごと・途中の平均とは比べない）。黄砂には環境省・気象庁の µg/m³ の基準が無いので、
  // 「ふだんより多い」の境目（ふだんの 90% の値、Weather Note の集計）を「ふだんの目安」として、超えた時と並べる。
  const pm = d.pmMean != null ? `PM2.5 ${d.pmHours < DAY_HOURS ? "平均" : "日平均"} ${formatNumber(d.pmMean, 0)} µg/m³${d.pmHours < DAY_HOURS ? "" : `（環境基準は ${PM25_STANDARD} 以下）`}` : null;
  const hi = dustHighHours(r.hours, r.usual);
  const du = r.usual?.items?.dust;
  const dust = d.dustMax ? `黄砂 最大 ${formatNumber(d.dustMax.v, 0)} µg/m³${du ? `（ふだんの目安 ${usualLine(du)}${hi.length ? `、超えたのは ${hourSpans(hi)}` : ""}）` : ""}` : null;
  const parts = [pm, dust].filter(Boolean);
  if (!parts.length) return null;
  return `${parts.join("・")}。${camsWord(r.kind)}${part(Math.min(d.pmHours || DAY_HOURS, d.dustHours || DAY_HOURS))}`;
}

/**
 * まとめ（概要）の空気の欄の1行（11/30 渡辺さん）：数字・基準・出どころの細かい所は空気の面に任せ、ここは要点だけ。
 *   黄砂がふだんの目安を超える時間がある → 「黄砂は13時ごろ、ふだんの目安を超える見込み（CAMS の予測）」
 *   PM2.5 の日平均（24時間そろった日だけ）が環境基準を超える → そう言う
 *   どちらも内側と確かめられた → 「PM2.5 は環境基準の内側、黄砂はふだんの目安の内側」
 * 確かめられない（時間がそろわない・ふだんの目安が無い）ときは、今までの文（airSummaryText）のまま：無いことを「少ない」と言わない。
 * 誰の値かは必ず添える（design-system 4.0a）。
 */
export function airGistText(r: { kind: "past" | "forecast"; hours: AirHour[]; usual?: Usual } | null): string | null {
  if (!r || !r.hours.length) return null;
  const d = airDay(r.hours);
  const fc = r.kind === "forecast";
  const who = `（${camsWord(r.kind)}${part(Math.min(d.pmHours || DAY_HOURS, d.dustHours || DAY_HOURS))}）`;
  const hi = dustHighHours(r.hours, r.usual);
  const pmFull = d.pmMean != null && d.pmHours >= DAY_HOURS;
  const pmOver = pmFull && overShown(d.pmMean!, PM25_STANDARD);
  const said = [
    hi.length ? `黄砂は${hourSpans(hi)}ごろ、ふだんの目安を${fc ? "超える見込み" : "超えた"}` : null,
    pmOver ? `PM2.5 の日平均は環境基準（${PM25_STANDARD}）を${fc ? "超える見込み" : "超えた"}` : null,
  ].filter(Boolean);
  if (said.length) return `${said.join("。")}${who}`;
  const dustFull = d.dustHours >= DAY_HOURS && !!r.usual?.items?.dust;
  if (pmFull && dustFull) return `PM2.5 は環境基準の内側、黄砂はふだんの目安の内側${fc ? "の見込み" : ""}${who}`;
  return airSummaryText(r);
}

/** その時刻の値（無ければ null）。 */
export const airAt = (hours: AirHour[], h: number): AirHour | null => hours.find((x) => x.h === h) ?? null;

/** PM2.5 の日平均の読み方（環境省の基準と並べる）。1日そろっていなければ、取得できた時間の平均として基準は参考にとどめる。 */
export function pmReading(d: AirDay, kind: "past" | "forecast"): string | null {
  if (d.pmMean == null) return null;
  const v = formatNumber(d.pmMean, 0);
  const about = kind === "forecast" ? " くらい" : "";
  if (d.pmHours < DAY_HOURS)
    return `${camsWord(kind)}で、取得できた ${d.pmHours}時間の平均 ${v} µg/m³${about}。1日分そろっていないので日平均ではなく、環境省の基準（日平均 ${PM25_STANDARD} 以下）は参考です。`;
  const where = overShown(d.pmMean, PM25_ALERT) ? `注意喚起の目安（日平均 ${PM25_ALERT} を超える）に当たる値` : overShown(d.pmMean, PM25_STANDARD) ? `環境基準（日平均 ${PM25_STANDARD} 以下）を超える値` : `環境基準（日平均 ${PM25_STANDARD} 以下）の内側`;
  return `${camsWord(kind)}で日平均 ${v} µg/m³${about}。環境省の${where}です。`;
}

/** 黄砂の読み方：いちばん多い時刻と値だけ（多い・少ないは言わない）。 */
export function dustReading(d: AirDay, kind: "past" | "forecast"): string | null {
  if (!d.dustMax) return null;
  return `${camsWord(kind)}で、いちばん多いのは ${d.dustMax.h}時ごろ ${formatNumber(d.dustMax.v, 0)} µg/m³${d.dustHours < DAY_HOURS ? "（取得できた範囲）" : ""}`;
}

/** 実測：いちばん新しい PM2.5 のある時間（その1時間の終わりの時）と値。 */
export function latestMeasured(hours: MeasuredHour[]): MeasuredHour | null {
  return [...hours].reverse().find((x) => finite(x.pm2_5)) ?? null;
}

/**
 * 実測の PM2.5 の平均のラベル（P1c-2、集計の契約 Q5）：終わった日で延べ 20 時間以上なら「日平均」（24 時間に満たなければ時間の数を添える）。
 * 今日（途中）と 20 時間に満たない日は「N時間の平均」。値が無いときは「日平均」（値は —）。
 */
export function measuredLabel(m: { n: number } | null, done: boolean): string {
  if (!m) return "実測 PM2.5 日平均";
  if (done && m.n >= AIR_DAY_HOURS.measuredDone) return m.n < MIN_HOURS.fullDay ? `実測 PM2.5 日平均（${m.n}時間）` : "実測 PM2.5 日平均";
  return `実測 PM2.5 ${m.n}時間の平均`;
}

/** 実測の PM2.5 の日平均（値のある時間）と、その時間の数。 */
export function measuredMean(hours: MeasuredHour[]): { mean: number; n: number } | null {
  const s = airDayStats(hours.map((x) => x.pm2_5));
  return s.mean == null ? null : { mean: s.mean, n: s.n };
}

/** "YYYY-MM-DD HH"（HH はその1時間の終わり）を「11/24 21時台」に。 */
export function outLabel(newest: string): string {
  const [d, h] = newest.split(" ");
  return `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))} ${Number(h) - 1}時台`;
}

/**
 * 実測の無い日の言い方（11/25 ルールの見直し：「まだ出ていない」と「無い」を分ける）。速報値は遅れて出るので、
 * いちばん新しい取得で出ていた最後の時がその日より前なら「まだ出ていない」、そうでなければ「無い」。
 */
export function measuredMissing(date: string, newestOut: string | null | undefined): string {
  if (newestOut && newestOut.slice(0, 10) < date) return `まだ出ていません（介良局の速報値は ${outLabel(newestOut)}まで）`;
  if (newestOut && newestOut.slice(0, 10) === date) return `この日はまだ途中です（${outLabel(newestOut)}まで）`;
  return "この日の実測はありません";
}
