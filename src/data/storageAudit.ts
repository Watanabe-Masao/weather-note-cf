// 端末の保存の点検（段階4 工程0、外部レビュー第8回 R8-06）：古い形・すでにある食い違いを、**読むだけで**数える。
// 書き換え・消去・描き直しはしない（Storage の読む関数だけを呼ぶ）。条件の番号は Project の
// 「段階4_工程0_保存の経路と古い形の棚卸し」4章の L1〜L6。L7（古い版のアプリが書いた保存）と L8（時計が戻ったあと）は、
// 保存の形からは見分けられないので数えない（工程2で試験にする）。

import { isFixedDay, isFixedHourlyDay } from "../../shared/fixed";
import type { WeatherRow } from "../../shared/types";
import { consistentSky } from "../../shared/wmoWeather";
import type { OfficialDay } from "../../shared/jmaOfficial";
import type { DayRecord, HourRecord, Storage } from "./db";
import { hasOfficial } from "./official";

export interface StorageAudit {
  /** 数えた記録の数。 */
  days: number;
  hours: number;
  /** L1：取得元ごとの依頼の時刻（fetchedAtByOrigin）の無い記録（#738 より前の保存）。 */
  noOriginTimes: { days: number; hours: number };
  /** L2：未公表の印があるのに、元の文字（raw）にその欄が無い行（古い取り込み）。行の数。 */
  markWithoutRaw: number;
  /** L3：「確定」として保存されたが、今の決まりでは確定でない記録（読むときに確定でなく扱われ、取り直しに回る）。 */
  staleFixed: { days: number; hours: number };
  /** L4：予報の天気の文と番号が、WMO の表で食い違う行（古い版の保存。判定のときに直る、#767）。 */
  mixedSky: number;
  /**
   * L5：気象庁の時間の記録で、天気を予報から借りていて、元の文字が空か無い時間（R8-01 の直しの前に × ・/// が埋まった
   * 時間の**候補**）。本当に空欄だった時間（借りてよい）と見分けられないので、候補の数だけ。確定とそれ以外に分ける。
   */
  lentSkyCandidates: { fixed: number; variable: number };
  /**
   * L6：最後に取った気象庁の予報（meta の official:<地点>）で、今日から先に気象庁の値のある日が1つも無いもの（期限切れ）。地点の数。
   * 本体（store の officialTask）が使うかどうかと同じ判定（`hasOfficial`）。日付だけの空欄の日は数えない（12/5 渡辺さん：日付だけ
   * 見ると、将来の日付が空欄だけの保存を「まだ使える」と数えていた）。取り消し（空の配列を保存）は期限切れと別なので数えない（#768）。
   */
  expiredOfficial: number;
}

const origin = (r: WeatherRow) => (r.origin ?? {}) as Record<string, string>;
const isText = (v: unknown): v is string => typeof v === "string" && v !== "";

/** 予報の天気の組の文：観測の天気があれば横の forecastWeather、無ければ予報から借りた weather。 */
function skyText(r: WeatherRow): string | null {
  if (isText(r.forecastWeather)) return r.forecastWeather;
  return origin(r).weather === "forecast" && isText(r.weather) ? r.weather : null;
}

function mixed(r: WeatherRow): boolean {
  const code = typeof r.weatherCode === "number" ? r.weatherCode : null;
  const text = skyText(r);
  if (code == null || text == null) return false;
  const fixed = consistentSky(text, code);
  return fixed.text !== text || fixed.code !== code;
}

function rowCounts(rows: WeatherRow[]): { markWithoutRaw: number; mixedSky: number } {
  let markWithoutRaw = 0;
  let mixedSky = 0;
  for (const r of rows) {
    if ((r.unpublished ?? []).some((k) => !(k in (r.raw ?? {})))) markWithoutRaw++;
    if (mixed(r)) mixedSky++;
  }
  return { markWithoutRaw, mixedSky };
}

/**
 * 端末の保存を数える。`stations`：気象庁の予報（official:<地点>）を見る地点。`today`：期限切れ・確定の判定の日。
 * 読むのは鍵の一覧・記録・meta だけ（試験で、書く関数を呼ばないことを確かめる）。
 */
export async function auditStorage(storage: Storage, stations: string[], today: string): Promise<StorageAudit> {
  const days: DayRecord[] = await storage.getDays(await storage.allDayKeys());
  const hours: HourRecord[] = await storage.getHours(await storage.allHourKeys());
  const out: StorageAudit = {
    days: days.length,
    hours: hours.length,
    noOriginTimes: { days: 0, hours: 0 },
    markWithoutRaw: 0,
    staleFixed: { days: 0, hours: 0 },
    mixedSky: 0,
    lentSkyCandidates: { fixed: 0, variable: 0 },
    expiredOfficial: 0,
  };
  for (const d of days) {
    if (!d.fetchedAtByOrigin) out.noOriginTimes.days++;
    if (d.kind === "fixed" && !(d.source === "jma" && isFixedDay(d.row, today))) out.staleFixed.days++;
    if (d.row) {
      const c = rowCounts([d.row]);
      out.markWithoutRaw += c.markWithoutRaw;
      out.mixedSky += c.mixedSky;
    }
  }
  for (const h of hours) {
    if (!h.fetchedAtByOrigin) out.noOriginTimes.hours++;
    if (h.kind === "fixed" && !(h.source === "jma" && isFixedHourlyDay(h.date, h.rows, today))) out.staleFixed.hours++;
    const c = rowCounts(h.rows);
    out.markWithoutRaw += c.markWithoutRaw;
    out.mixedSky += c.mixedSky;
    if (h.source === "jma") {
      for (const r of h.rows) {
        if (r.type !== "actual" || origin(r).weather !== "forecast") continue;
        if ((r.raw?.weather ?? "") !== "") continue;
        if (h.kind === "fixed") out.lentSkyCandidates.fixed++;
        else out.lentSkyCandidates.variable++;
      }
    }
  }
  for (const s of stations) {
    const kept = await storage.getMeta<{ at: number; days: OfficialDay[] }>(`official:${s}`);
    if (kept && kept.days.length > 0 && !kept.days.some((d) => d.date >= today && hasOfficial(d))) out.expiredOfficial++;
  }
  return out;
}

/** 管理者ページで貼れる形の文（メインのスレッドに貼る）。 */
export function auditText(a: StorageAudit, today: string): string {
  return [
    `端末の保存の点検（読むだけ、${today}）：日 ${a.days} 件・時間 ${a.hours} 件`,
    `L1 取得元ごとの時刻なし：日 ${a.noOriginTimes.days}・時間 ${a.noOriginTimes.hours}`,
    `L2 元の文字の無い未公表の印：${a.markWithoutRaw} 行`,
    `L3 今の決まりでは確定でない「確定」：日 ${a.staleFixed.days}・時間 ${a.staleFixed.hours}`,
    `L4 食い違った予報の天気の組：${a.mixedSky} 行`,
    `L5 予報で埋まった天気の候補（見分けられない）：確定 ${a.lentSkyCandidates.fixed}・それ以外 ${a.lentSkyCandidates.variable} 時間`,
    `L6 期限切れの気象庁の予報：${a.expiredOfficial} 地点`,
  ].join("\n");
}
