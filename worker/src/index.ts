// Weather Note API. Static files (the app) are served by Workers static assets;
// only /api/* reaches this code (see wrangler.jsonc).

import { clockOf, stationIdOf } from "../../shared/facts";
import { cardReply } from "./cardDoor";
import { cardFacts } from "./cardFacts";
import { handleClientReport } from "./clientErrors";
import { rainNow, rainTile } from "./rainNow";
import { isComputedItem } from "../../shared/computedItems";
import { addDays, daysBetween, FIRST_DAY, FORECAST_DAYS, isDay, isMonth, jstToday, lastDayOfMonth, monthOf } from "../../shared/dates";
import { correctionRev } from "../../shared/corrections";
import { inRevalidation, isFixedHourlyDay, isFixedMonth } from "../../shared/fixed";
import type { DailyMonthResponse, HourlyDay, HourlyResponse, Station, WeatherRow } from "../../shared/types";
import { observations } from "./amedas";
import { cachedFor, cachedJson, cachedValue, jsonResponse, RECHECK_TTL, storeValue } from "./cache";
import { SourceError } from "./errors";
import { fetchDailyMonth, fetchHourlyDay } from "./jma-tables";
import { CACHE_VERSION, HOURLY_CONCURRENCY, MAX_HOURLY_DAYS, stations } from "./config";
import { fetchForecast, fetchSunTimes } from "./open-meteo";
import type { AccountsEnv, Db } from "./accounts/types";
import { ensureSchema } from "./accounts/schema";
import { handleAccounts, isAccountPath } from "./accounts";
import { runSchedule } from "./notify";
import { activeTyphoons } from "./typhoon";
import { collectForecasts } from "./forecastArchive";
import { collectWarnings } from "./warningArchive";
import { collectWarningOutlook } from "./warningOutlook";
import { parseForecasts } from "./forecastParse";
import { forecastHistory, forecastIssue, forecastOfficial } from "./forecastHistory";
import { lookbackDays, readLookback } from "./lookback";
import { handleLookbackPublish } from "./lookbackPublish";
import { runDryAdvisory } from "./dryAdvisoryWatch";
import { runForecastTypes } from "./forecastTypeWatch";
import { runForecastMoves } from "./records/forecastMove";
import { watchForecastArchive } from "./forecastWatch";
import { copyTelegrams, saveCharts } from "./r2Archive";
import { radarFile, saveRadar } from "./radarArchive";
import { saveRainForecast } from "./rainForecastArchive";
import { saveAmedas } from "./amedasArchive";
import { recordArrival } from "./amedasArrival";
import { AIR_FIRST_DAY, saveAirQuality } from "./airQuality";
import { STATION_PLACES } from "../../shared/stationPlaces";
import { AIR_DAYS_MAX, AIR_FORECAST_DAYS, readAir, readAirDays, saveAirForecast } from "./airForecast";
import { saveMissMaterials } from "./missMaterials";
import { saveSatellite } from "./satelliteArchive";
import { saveModelForecasts } from "./modelForecasts";
import { recordForecastReceipt, saveSkyForecast, skyAsOfDay, dayBeforeCutoff } from "./skyHistory";
import type { RainAsOfResponse } from "../../shared/rainAsOf";
import { readMeasured, saveSoramame } from "./soramame";
import { collectLongRange } from "./longRangeArchive";
import { latestMonthForecast } from "./monthForecast";
import { isSeasonStart } from "../../shared/seasonHistory";
import { checkOpenMonth } from "./dailyGaps";
import { saveRecentDays } from "./dailyRecent";
import { collectComputedItems, COMPUTED_DAYS_MAX, computedItemsOf, STATION as COMPUTED_STATION } from "./computedItems";
import { collectDailyHistory, seasonHistoryOf } from "./dailyHistory";
import { collectNormals, normalsOf } from "./normals";
import { health, keepError, markStart, timed } from "./health";
import { claimHealthWatch, watchHealth } from "./healthWatch";
import { feelAskKey, feelAskOf, feelCompareAnswer, feelPairAnswer, feelPairAskOf, feelPairKey, type FeelSources, feelTodayAnswer } from "./answers/feelCompare";
import { claimWeeklyAudit, runWeeklyAudit } from "./weeklyAudit";
import { copyOffsite, wakeShelf } from "./offsite";
import { collectTyphoons } from "./typhoonArchive";
import { recentTracks, typhoonTelegrams } from "./typhoonRecent";
import { forecastCharts } from "../../shared/wxchart";
import { forecastChartsAt, wxchartFile } from "./wxchartSaved";
import { runTyphoonNotify } from "./typhoonNotify";
import { logTyphoonJson, watchTyphoonSources } from "./typhoonWatch";

class BadRequest extends Error {}

/** What the person sees: our own messages as they are; anything else is logged and summarised. */
function publicMessage(e: unknown): string {
  if (e instanceof SourceError) return e.message;
  console.error("weather-note: upstream failure", e);
  return (e as Error)?.name === "TimeoutError" ? "取得に時間がかかりすぎました。時間をおいて再試行してください。" : "取得に失敗しました。時間をおいて再試行してください。";
}

const FORECAST_TTL = 30 * 60; // seconds
const TYPHOON_TTL = 30 * 60;
const HISTORY_TTL = 10 * 60;
/** 雨の量（参考）の、締め切りまでに受け取った予報（締め切りを過ぎた答えは変わらない）。 */
const ASOF_TTL = 24 * 60 * 60;
// 空気質（/api/air）：予測は1時間ごとに取り直すので、端では10分だけ共有する。
const AIR_TTL = 10 * 60;
// 今の天気（アメダスの速報、/api/current・/api/recent）は、地点ごと・日ごとに端で1分だけ共有する（11/30 渡辺さん、#569）。
// 「変わりうるものは置かない」の例外。アメダスは10分ごとにしか変わらないので、遅れても1分。開き直しと、気象庁への問い合わせを減らす。
const CURRENT_TTL = 60;
// 終わった日の空気質（一昨日まで：終わった日の値が入り、もう変わらない）は、端で1日共有する（11/25 ルールの見直し。
// 気象庁の確定した日と同じ考え方で、変わらないものは取りに行かない）。昨日は終わった日の値を待つ間があるので10分のまま。
const AIR_PAST_TTL = 24 * 60 * 60;
/** 今（JST、"+09:00"）：発表の時刻と同じ書き方。 */
const jstNowIso = () => `${new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 19)}+09:00`;

const findStation = (id: string | null): Station => {
  const s = stations.find((x) => x.blockNo === id);
  if (!s) throw new BadRequest("観測地点を選んでください。");
  return s;
};

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

/** 終わった日の 1 時間ごとの値（気象庁の表）。確定した日は端に置く。読めなければ、わけつきで空。 */
async function hourlyDay(origin: string, station: Station, day: string, today: string, waitUntil: (p: Promise<unknown>) => void): Promise<HourlyDay> {
  const key = `${CACHE_VERSION}/hourly/${station.blockNo}/${day}/r${correctionRev(station.blockNo, day, day)}`;
  const hit = await cachedValue<HourlyDay>(origin, key);
  if (hit) return hit;
  try {
    const { rows } = await fetchHourlyDay(station, day);
    const result: HourlyDay = { date: day, rows, fixed: isFixedHourlyDay(day, rows, today) };
    if (result.fixed) storeValue(origin, key, result, waitUntil, inRevalidation(day, today) ? RECHECK_TTL : undefined);
    return result;
  } catch (e) {
    return { date: day, rows: [], fixed: false, error: publicMessage(e) };
  }
}

async function handle(req: Request, ctx: ExecutionContext, db?: Db, env: AccountsEnv = {}): Promise<Response> {
  const url = new URL(req.url);
  const q = url.searchParams;
  const today = jstToday();
  const waitUntil = (p: Promise<unknown>) => ctx.waitUntil(p);

  // 雨の見込み（確認用）：気象庁のタイルを地点のまわりだけ中継する（worker/src/rainNow.ts）。
  if (url.pathname.startsWith("/api/rain-tile/")) return rainTile(url.pathname, url.origin, waitUntil);
  // 保存した天気図の絵（R2、wxchartSaved.ts）。名前が1回の発表なので変わらない。
  if (url.pathname.startsWith("/api/wxchart-file/")) return wxchartFile(url.pathname, env.ARCHIVE);
  // 保存した雨雲レーダー・解析雨量の絵（R2、radarArchive.ts）。読むだけ。名前が1つの時刻なので変わらない。
  if (url.pathname.startsWith("/api/radar-file/")) return radarFile(url.pathname, env.ARCHIVE);

  // 観測の速報と予報の返事：それぞれの道と、体感を比べる API が、同じ端の置き場の同じ値を使う。
  const recentOf = (station: Station, day: string) => {
    return cachedFor(url.origin, `${CACHE_VERSION}/recent/${station.blockNo}/${day}`, CURRENT_TTL, waitUntil, async () => ({
      ...(await observations(station, day)),
      fetchedAt: new Date().toISOString(),
    }));
  };
  const currentOf = (station: Station) => {
    // 今日のキー：日付が変わったら別のもの（1分の枠でも、0時をまたいで前の日の答えを返さない）。
    return cachedFor(url.origin, `${CACHE_VERSION}/current/${station.blockNo}/${today}`, CURRENT_TTL, waitUntil, async () => ({
      ...(await observations(station)),
      fetchedAt: new Date().toISOString(),
    }));
  };
  const forecastOf = (station: Station) => {
    // The forecast (and its 51-member ensemble) changes a few times a day: share one fetch per
    // station for 30 minutes, so opening the app does not call Open-Meteo every time.
    // 受け取った予報は、空の答え合わせのための予報の履歴にも残す（skyHistory.ts、#540：画面と同じ取得の値を、受け取った時刻で）。
    return cachedFor(url.origin, `${CACHE_VERSION}/forecast/${station.blockNo}`, FORECAST_TTL, waitUntil, async () => {
      const f = await fetchForecast(station);
      if (db) waitUntil(recordForecastReceipt(db, station, f).catch((e) => console.error("weather-note: sky history", e)));
      return { ...f, fetchedAt: f.receivedAt };
    });
  };

  // 体感を比べる API の材料：いつもの観測と予報の道を、そのまま読む。
  const feelSources = (station: Station): FeelSources => {
    const read = async <T>(r: Promise<Response>) => (await (await r).json()) as T;
    return {
      table: (day) => hourlyDay(url.origin, station, day, today, waitUntil),
      recent: async (day) => (await read<{ rows: WeatherRow[] }>(recentOf(station, day))).rows,
      current: async () => (await read<{ rows: WeatherRow[] }>(currentOf(station))).rows,
      forecast: async () => (await read<{ hourlyRows: WeatherRow[] }>(forecastOf(station))).hourlyRows,
    };
  };

  switch (url.pathname) {
    case "/api/rain-now": {
      // 雨の見込み（確認用）：気象庁の一覧から組んだ地図のこま。一覧は1分ごとに変わるので、端に1分だけ置く。
      const station = findStation(q.get("station"));
      return cachedFor(url.origin, `${CACHE_VERSION}/rain-now/${station.blockNo}`, 60, waitUntil, () => rainNow(station.blockNo));
    }
    case "/api/stations":
      return jsonResponse(stations);

    case "/api/daily": {
      const station = findStation(q.get("station"));
      const month = q.get("month");
      if (!isMonth(month) || month < monthOf(FIRST_DAY) || month > monthOf(today))
        throw new BadRequest("月の指定が正しくありません。");
      // The key carries the corrections ledger's revision for this month: a listed correction
      // makes the edge read the month again; other months keep their copy.
      const rev = correctionRev(station.blockNo, `${month}-01`, lastDayOfMonth(month));
      return cachedJson<DailyMonthResponse>(url.origin, `${CACHE_VERSION}/daily/${station.blockNo}/${month}/r${rev}`, waitUntil, async () => {
        const { rows, source } = await fetchDailyMonth(station, month, today);
        const fixed = isFixedMonth(month, rows, today);
        return {
          fixed,
          ttl: inRevalidation(lastDayOfMonth(month), today) ? RECHECK_TTL : undefined,
          body: { station: station.blockNo, month, rows, fixed, source, fetchedAt: new Date().toISOString() },
        };
      });
    }

    case "/api/hourly": {
      const station = findStation(q.get("station"));
      const from = q.get("from");
      const to = q.get("to") ?? from;
      if (!isDay(from) || !isDay(to) || from > to || from < FIRST_DAY || to >= today)
        throw new BadRequest("期間の指定が正しくありません（今日より前の日）。");
      const ds = daysBetween(from, to);
      if (ds.length > MAX_HOURLY_DAYS) throw new BadRequest(`一度に取得できるのは${MAX_HOURLY_DAYS}日までです。`);
      const days = await mapLimit(ds, HOURLY_CONCURRENCY, (day) => hourlyDay(url.origin, station, day, today, waitUntil));
      const body: HourlyResponse = { station: station.blockNo, days, fetchedAt: new Date().toISOString() };
      return jsonResponse(body);
    }

    case "/api/recent": {
      const station = findStation(q.get("station"));
      const day = q.get("date");
      if (!isDay(day) || day < addDays(today, -2) || day >= today)
        throw new BadRequest("速報値は直近2日分が対象です。");
      return recentOf(station, day);
    }

    case "/api/current": {
      const station = findStation(q.get("station"));
      return currentOf(station);
    }

    case "/api/forecast": {
      const station = findStation(q.get("station"));
      return forecastOf(station);
    }

    case "/api/health": {
      // 監視と管理 (health.ts): room left under the plan, what is kept for nothing, and whether it works. A minute at the edge.
      if (!db) return jsonResponse({ v: 1, error: "no database" }, 503);
      return cachedFor(url.origin, `${CACHE_VERSION}/health`, 60, waitUntil, () => health(db, Date.now(), env));
    }
    case "/api/air": {
      // 空気質（2026-11-25、airForecast.ts）：その日の1時間ごとの PM2.5・PM10・黄砂・AOD（CAMS のモデルの値）。今日と先の日は
      // いちばん新しい予測（1時間ごとに取り直す）、過ぎた日は終わった日の値。地点に空気質の場所が無ければ supported: false。
      const station = findStation(q.get("station"));
      const day = q.get("date");
      if (!isDay(day) || day < AIR_FIRST_DAY || day > addDays(today, AIR_FORECAST_DAYS - 1)) throw new BadRequest("日付を確認してください。");
      if (!db || !STATION_PLACES[station.blockNo]) return jsonResponse({ v: 1, station: station.blockNo, date: day, supported: false });
      return cachedFor(url.origin, `${CACHE_VERSION}/air/${station.blockNo}/${day}`, day < addDays(today, -1) ? AIR_PAST_TTL : AIR_TTL, waitUntil, async () => ({
        supported: true,
        ...(await readAir(db, station.blockNo, day, today)),
      }));
    }
    case "/api/air-days": {
      // 比較の空気（11/25、airForecast.ts readAirDays）：from〜to の1日ごとの PM2.5 の平均・黄砂の最大（CAMS）と介良局の実測の平均。
      const station = findStation(q.get("station"));
      const from = q.get("from");
      const to = q.get("to");
      if (!isDay(from) || !isDay(to) || from > to || to > addDays(today, AIR_FORECAST_DAYS - 1) || addDays(from, AIR_DAYS_MAX - 1) < to) throw new BadRequest("日付を確認してください。");
      const place = STATION_PLACES[station.blockNo];
      if (!db || !place) return jsonResponse({ v: 1, station: station.blockNo, from, to, supported: false });
      return cachedFor(url.origin, `${CACHE_VERSION}/air-days/${station.blockNo}/${from}/${to}`, to < addDays(today, -1) ? AIR_PAST_TTL : AIR_TTL, waitUntil, async () => ({
        supported: true,
        ...(await readAirDays(db, station.blockNo, place.soramame?.station ?? null, from, to, today)),
      }));
    }
    case "/api/air-measured": {
      // 大気汚染の実測（soramame.ts）：介良局の1時間値（速報値）とふだん。2026-11-25 渡辺さん：商用利用でないので、
      // そのまま使ってよい（それまでは管理者だけ）。出典「環境省 そらまめくん。データの著作権は環境省・高知市など」を画面に添える。
      // 速報値は1時間ごとに取り直すので、端では10分だけ共有する。
      const station = findStation(q.get("station"));
      const day = q.get("date");
      if (!isDay(day) || day > today) throw new BadRequest("日付を確認してください。");
      const place = STATION_PLACES[station.blockNo];
      if (!db || !place) return jsonResponse({ v: 1, station: station.blockNo, date: day, supported: false });
      return cachedFor(url.origin, `${CACHE_VERSION}/air-measured/${station.blockNo}/${day}`, AIR_TTL, waitUntil, async () => ({
        supported: true,
        ...(await readMeasured(db, place.soramame.station, place.soramame.name, day, today)),
      }));
    }
    case "/api/forecast-history": {
      // 予報の履歴 (#250, R6): one day's issues and values as kept, for 「この日の予報の移り変わり」. Shared for
      // 10 minutes (new issues come at 5・11・17時 and are read within minutes).
      const station = findStation(q.get("station"));
      const day = q.get("date");
      if (!isDay(day) || day < FIRST_DAY || day > addDays(today, FORECAST_DAYS)) throw new BadRequest("日付を確認してください。");
      if (!db) return jsonResponse({ v: 1, station: station.blockNo, date: day, supported: false });
      return cachedFor(url.origin, `${CACHE_VERSION}/forecast-history/${station.blockNo}/${day}`, HISTORY_TTL, waitUntil, () =>
        forecastHistory(db, station.blockNo, day),
      );
    }
    case "/api/lookback": {
      // きのうの振り返り（毎日の読み物、12/26）：公開した記事を 1 日分。過ぎた日だけ。無い日は article: null。端に 10 分置く
      // （入れた・下げた直後は、長くて 10 分、前の答えが出る）。
      const station = findStation(q.get("station"));
      const day = q.get("date");
      if (!isDay(day) || day < FIRST_DAY || day >= today) throw new BadRequest("日付を確認してください。");
      if (!db) return jsonResponse({ v: 1, station: station.blockNo, date: day, supported: false, article: null, publishedAt: null });
      return cachedFor(url.origin, `${CACHE_VERSION}/lookback/${station.blockNo}/${day}`, HISTORY_TTL, waitUntil, () => readLookback(db, station.blockNo, day));
    }
    case "/api/lookback-days": {
      // カレンダーの点（12/28）：公開した記事がある日を、ひと月分。端に置く時間は /api/lookback と同じ。
      const station = findStation(q.get("station"));
      const month = q.get("month");
      if (!isMonth(month) || month < monthOf(FIRST_DAY) || month > monthOf(today)) throw new BadRequest("月を確認してください。");
      if (!db) return jsonResponse({ v: 1, station: station.blockNo, month, supported: false, days: [] });
      return cachedFor(url.origin, `${CACHE_VERSION}/lookback-days/${station.blockNo}/${month}`, HISTORY_TTL, waitUntil, () => lookbackDays(db, station.blockNo, month));
    }
    case "/api/month-forecast": {
      // 向こう1か月の見通し（11/30）：残してある地方１か月予報（気象庁、週1回）のいちばん新しい発表。端に30分置く。
      const station = findStation(q.get("station"));
      if (!db) return jsonResponse({ v: 1, station: station.blockNo, supported: false });
      return cachedFor(url.origin, `${CACHE_VERSION}/month-forecast/${station.blockNo}`, 30 * 60, waitUntil, () => latestMonthForecast(db, env.ARCHIVE, station.blockNo));
    }
    case "/api/normals": {
      // 平年値（11/30）：その地点の日ごとの平年値（気象庁、1991〜2020年）。固定の値なので、端に1日置く。
      const station = findStation(q.get("station"));
      if (!db) return jsonResponse({ v: 1, station: station.blockNo, supported: false });
      return cachedFor(url.origin, `${CACHE_VERSION}/normals/${station.blockNo}`, 24 * 60 * 60, waitUntil, () => normalsOf(db, station.blockNo));
    }
    case "/api/computed": {
      // 計算して保存した値（computedItems.ts、12/28）：台帳（shared/computedItems.ts）にある値だけ。高知だけ。読む側は計算しない。
      const [from, to] = [q.get("from"), q.get("to")];
      if (q.get("station") !== COMPUTED_STATION) throw new BadRequest("高知（47893）だけです。");
      if (!isDay(from) || !isDay(to) || to < from || daysBetween(from, to).length > COMPUTED_DAYS_MAX) throw new BadRequest("日付の指定が正しくありません。");
      const items = [...new Set((q.get("items") ?? "").split(","))].sort();
      if (!items.every(isComputedItem)) throw new BadRequest("台帳に無い値です。");
      if (!db) return jsonResponse({ v: 1, station: COMPUTED_STATION, supported: false });
      return cachedFor(url.origin, `${CACHE_VERSION}/computed/${items.join(",")}/${from}/${to}`, 30 * 60, waitUntil, () => computedItemsOf(db, items, from, to));
    }
    case "/api/feel-compare": {
      // 体感を比べる（answers/feelCompare.ts、2026-12-29）：違う日の同じ時間の体感の差と、4 つに分けた分と、「言えるか」。高知だけ。
      const ask = feelAskOf(q, today);
      if (typeof ask === "string") throw new BadRequest(ask);
      const station = findStation(ask.station);
      const rev = [ask.base.date, ask.target.date].map((d) => correctionRev(station.blockNo, d, d)).join("-");
      // 両日とも確定した答えだけ、端に 1 日置く。今日・予報の入る答えは置かない（元の観測と予報は、下の道が置いている）。
      return cachedJson(url.origin, `${CACHE_VERSION}/feel-compare/${feelAskKey(ask)}/r${rev}`, waitUntil, async () => ({ ...(await feelCompareAnswer(ask, feelSources(station), today, Date.now())), ttl: RECHECK_TTL }));
    }
    case "/api/feel-today": {
      // 今日のページの札「体感が変わったわけ」の答え（answers/feelCompare.ts、2026-12-29）。高知だけ。答えは置かない（元の観測と予報は端にある）。
      const station = findStation(q.get("station"));
      if (station.blockNo !== COMPUTED_STATION) throw new BadRequest("高知（47893）だけです。");
      return jsonResponse(await feelTodayAnswer(feelSources(station), today, Date.now()));
    }
    case "/api/feel-pair": {
      // 「比べる」のページの札「体感が変わったわけ」の答え（answers/feelCompare.ts、2026-12-29）：選んだ 2 日の、全部の時間帯。高知だけ。端に置くのは、両日とも確定した答えだけ。
      const ask = feelPairAskOf(q, today);
      if (typeof ask === "string") throw new BadRequest(ask);
      const station = findStation(q.get("station"));
      const rev = [ask.base, ask.target].map((d) => correctionRev(station.blockNo, d, d)).join("-");
      return cachedJson(url.origin, `${CACHE_VERSION}/feel-pair/${feelPairKey(ask)}/r${rev}`, waitUntil, async () => ({ ...(await feelPairAnswer(ask, feelSources(station), today, Date.now())), ttl: RECHECK_TTL }));
    }
    case "/api/season-history": {
      // 季節の各年の日ごとの値（12/11 道B の年の並び）：日ごとの記録の表（dailyHistory.ts）から。表は定時に埋まっていくので、端に 30 分。
      const station = findStation(q.get("station"));
      const start = Number(q.get("start"));
      // 降水量は、毎日の記事の材料だけが使う（画面の返事は太らせない）
      const withRain = q.get("rain") === "1";
      if (!isSeasonStart(start)) throw new BadRequest("季節の指定が正しくありません。");
      if (!db) return jsonResponse({ v: 1, station: station.blockNo, start, supported: false });
      return cachedFor(url.origin, `${CACHE_VERSION}/season-history/${station.blockNo}/${start}${withRain ? "/rain" : ""}`, 30 * 60, waitUntil, () => seasonHistoryOf(db, station.blockNo, start, withRain));
    }
    case "/api/rain-asof": {
      // 雨の量（参考）：対象日の1時間ごとの雨の予報を、締め切り（cutoff）までに受け取った値で（skyAsOfDay）。
      // cutoff は選んだ発表・時点の時刻（発表と実績のページ、11/29 渡辺さん「時点は 1 つに固定しない」）。無ければ前日14時（#569）。
      // 締め切りは過ぎた時刻だけ受ける：答えはもう変わらない（受け取った時刻で残すので、あとから締め切り前の行は増えない）。端に1日置く。
      const station = findStation(q.get("station"));
      const day = q.get("date");
      if (!isDay(day) || day < FIRST_DAY || day > today) throw new BadRequest("日付を確認してください。");
      const rawCut = q.get("cutoff");
      const cutMs = rawCut == null ? Date.parse(dayBeforeCutoff(day)) : Date.parse(rawCut);
      // 対象日の8日前の 0時から、対象日の終わりまで。分にそろえる（置き場所の鍵を増やしすぎない）。先の時刻は受けない。
      const dayStart = Date.parse(`${day}T00:00:00+09:00`);
      if (!Number.isFinite(cutMs) || cutMs < dayStart - 8 * 86_400_000 || cutMs > dayStart + 86_400_000 || cutMs > Date.now()) throw new BadRequest("時点を確認してください。");
      const cutoff = new Date(Math.floor(cutMs / 60_000) * 60_000).toISOString();
      const empty: RainAsOfResponse = { v: 1, station: station.blockNo, date: day, supported: false };
      if (!db || !STATION_PLACES[station.blockNo]) return jsonResponse(empty);
      return cachedFor(url.origin, `${CACHE_VERSION}/rain-asof/${station.blockNo}/${day}/${cutoff}`, ASOF_TTL, waitUntil, async (): Promise<RainAsOfResponse> => {
        const hours = await skyAsOfDay(db, station.blockNo, "rain", day, undefined, cutoff);
        return {
          v: 1,
          station: station.blockNo,
          date: day,
          supported: true,
          cutoff,
          source: hours.find((h) => h.source)?.source ?? null,
          hours: hours.map((h, i) => ({ n: i + 1, value: h.fetchedAt != null ? h.value : null, fetchedAt: h.fetchedAt })),
        };
      });
    }
    case "/api/forecast-official": {
      // 予報の出典（2026-11-23）：今日から先の日ごとの値の、気象庁のいちばん新しい発表と出どころ。発表は 5・11・17時
      // （と臨時）で、数分のうちに読み込むので、予報の履歴と同じ長さだけ共有する。
      const station = findStation(q.get("station"));
      if (!db) return jsonResponse({ v: 1, station: station.blockNo, today, supported: false });
      return cachedFor(url.origin, `${CACHE_VERSION}/forecast-official/${station.blockNo}/${today}`, HISTORY_TTL, waitUntil, () =>
        forecastOfficial(db, station.blockNo, today, jstNowIso()),
      );
    }
    case "/api/forecast-issue": {
      // 1つの発表の先の日ぜんぶ（11/19）：発表の一覧の行から開く「その発表の週間天気予報」。発表の中身は変わらないが、
      // 訂正の電文で優先が替わることがあるので、予報の履歴と同じ長さだけ共有する。
      const station = findStation(q.get("station"));
      const id = q.get("id") ?? "";
      if (!/^[0-9A-Za-z_:.+-]{6,120}$/.test(id)) throw new BadRequest("id を確認してください。");
      if (!db) return jsonResponse({ v: 1, station: station.blockNo, supported: false });
      return cachedFor(url.origin, `${CACHE_VERSION}/forecast-issue/${station.blockNo}/${encodeURIComponent(id)}`, HISTORY_TTL, waitUntil, () => forecastIssue(db, station.blockNo, id));
    }
    case "/api/telegram": {
      // 予報の電文の原文（2026-11-19、出どころのリンク）：アプリが保存した気象庁の電文（防災情報XML、公共データ）を1通。
      // 気象庁の一覧からは7日で消えるが、保存した写しはここで開ける。中身は変わらないので1日共有。
      const id = q.get("id") ?? "";
      if (!/^[0-9A-Za-z_-]{10,80}$/.test(id)) throw new BadRequest("id を確認してください。");
      if (!db) return jsonResponse({ v: 1, id, found: false }, 404);
      return cachedFor(url.origin, `${CACHE_VERSION}/telegram/${id}`, 24 * 60 * 60, waitUntil, async () => {
        const r = await db
          .prepare("SELECT id, kind, office, url, issued_at, fetched_at, hash, xml FROM forecast_telegrams WHERE id = ?")
          .bind(id)
          .first<{ id: string; kind: string; office: string; url: string; issued_at: string; fetched_at: string; hash: string; xml: string }>();
        if (!r) return { v: 1, id, found: false };
        return { v: 1, found: true, id: r.id, kind: r.kind, office: r.office, url: r.url, issuedAt: r.issued_at, fetchedAt: r.fetched_at, hash: r.hash, xml: r.xml, source: "気象庁 防災情報XML（公共データ利用規約）" };
      });
    }
    case "/api/wxchart-forecast": {
      // 予想天気図 (#249): JMA's latest 24・48時間 charts, as its weather map page lists them, shared for 30 minutes.
      return cachedFor(url.origin, `${CACHE_VERSION}/wxchart-forecast`, TYPHOON_TTL, waitUntil, async () => {
        const r = await fetch("https://www.jma.go.jp/bosai/weather_map/data/list.json");
        if (!r.ok) throw new Error(`weather_map list ${r.status}`);
        return { v: 1, source: "気象庁ホームページ", charts: forecastCharts(await r.json()) };
      });
    }
    case "/api/wxchart-at": {
      // 予報の移り変わりと連動する天気図 (wxchartSaved.ts)：その発表の時点で出ていた予想天気図（保存した分）。10分。
      const at = q.get("at") ?? "";
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?\+09:00$/.test(at)) throw new BadRequest("at=YYYY-MM-DDTHH:MM+09:00");
      if (!db) return jsonResponse({ v: 1, at, charts: [] });
      return cachedFor(url.origin, `${CACHE_VERSION}/wxchart-at/${at.slice(0, 16)}`, HISTORY_TTL, waitUntil, () => forecastChartsAt(db, at));
    }
    case "/api/typhoon-recent": {
      // 当時の発表で埋める: the typhoons of the telegrams kept, from a day (the best track's next), shared for 30 minutes.
      const since = q.get("from") ?? "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) throw new BadRequest("from=YYYY-MM-DD");
      if (!db) return jsonResponse({ v: 1, source: "", from: null, to: null, storms: [] });
      return cachedFor(url.origin, `${CACHE_VERSION}/typhoon-recent/${since}`, TYPHOON_TTL, waitUntil, () => recentTracks(db, since));
    }
    case "/api/typhoon-telegrams": {
      // 当時の発表: one typhoon's announcements kept (yyNN), shared for 30 minutes.
      const number = q.get("number") ?? "";
      if (!/^\d{4}$/.test(number)) throw new BadRequest("number=yyNN");
      if (!db) return jsonResponse({ v: 1, source: "", number, announcements: [] });
      return cachedFor(url.origin, `${CACHE_VERSION}/typhoon-telegrams/${number}`, TYPHOON_TTL, waitUntil, () => typhoonTelegrams(db, number));
    }
    case "/api/typhoon": {
      // 近づいている台風: JMA's information as it gives it, shared for 30 minutes (worker/src/typhoon.ts).
      // Each read of JMA (a cache miss) is logged, so a run of failures or a changed form is told (typhoonWatch.ts).
      return cachedFor(url.origin, `${CACHE_VERSION}/typhoon`, TYPHOON_TTL, waitUntil, async () => {
        const r = await activeTyphoons();
        if (db) waitUntil(logTyphoonJson(db, { ok: r.ok, numbers: r.typhoons.map((t) => t.number) }).catch((e) => console.error("weather-note: typhoon json log", e)));
        return r;
      });
    }

    // Worker が決めた今日の札。事実は cardFacts.ts が読み、出口（cardDoor.ts）の答えをそのまま返す：ここで札や文を書かない・開かない（test/layers の card.route）。
    // 作れなかった札は、その札だけを出さず、エラーの記録に残す。
    case "/api/today-cards":
      return cardReply(await cardFacts(db, stationIdOf(findStation(q.get("station")).blockNo)!, clockOf(Date.now()), (why) => db && waitUntil(keepError(db, "card:today", why))), (why) => db && waitUntil(keepError(db, "card:today", why)));
    case "/api/sun": {
      const station = findStation(q.get("station"));
      const day = q.get("date");
      if (!isDay(day) || day < FIRST_DAY || day > addDays(today, FORECAST_DAYS)) throw new BadRequest("日付を確認してください。");
      // Sunrise and sunset are calculated, so past days never change.
      return cachedJson(url.origin, `${CACHE_VERSION}/sun/${station.blockNo}/${day}`, waitUntil, async () => ({
        body: await fetchSunTimes(station, day, today),
        fixed: day < today,
      }));
    }
  }
  return jsonResponse({ error: "Not found" }, 404);
}

export default {
  async fetch(req: Request, env: AccountsEnv, ctx: ExecutionContext): Promise<Response> {
    // Accounts and reports (D1): their own rules, never the edge cache.
    if (isAccountPath(new URL(req.url).pathname)) return handleAccounts(req, env);
    // 端末のエラーと CSP の違反の報告（clientErrors.ts）
    const p = new URL(req.url).pathname;
    if (p === "/api/client-error" || p === "/api/csp-report") return handleClientReport(req, env.DB);
    // きのうの振り返りの記事を、記事の置き場から入れる道（lookbackPublish.ts。鍵が無ければ閉じている）
    if (p === "/api/lookback-publish") return handleLookbackPublish(req, env);
    if (req.method !== "GET") return jsonResponse({ error: "GET only" }, 405);
    try {
      return await handle(req, ctx, env.DB, env);
    } catch (e) {
      if (e instanceof BadRequest) return jsonResponse({ error: e.message }, 400);
      return jsonResponse({ error: publicMessage(e) }, 502);
    }
  },
  /** Every 5 minutes (wrangler.jsonc): the report notifications that are due, JMA's new telegrams (#220), and once an hour the health look. */
  async scheduled(event: ScheduledController, env: AccountsEnv, ctx: ExecutionContext): Promise<void> {
    if (!env.DB) return;
    const db = env.DB;
    // Each stage's time and outcome is kept (health.ts: cron_runs), so the room left and a slow stage can be seen.
    const at = new Date(event.scheduledTime).toISOString();
    const stage = (name: string, fn: (d: Db) => Promise<unknown>) => () => timed(db, at, name, fn);
    // 定時処理の抜け (health.ts cronGaps): the run kept first, with how late it started.
    ctx.waitUntil(markStart(db, at, Date.now() - event.scheduledTime));
    ctx.waitUntil(stage("notify", (d) => ensureSchema(d).then(() => runSchedule(d)))());
    // Apart from the notifications: a failure here never stops them (and is logged in its own table).
    // Then the sources are watched, and the administrators told when one stops (typhoonWatch.ts).
    ctx.waitUntil(
      stage("typhoon archive", (d) => collectTyphoons(d))()
        .then(stage("typhoon watch", (d) => watchTyphoonSources(d)))
        // 台風の目安: after the new telegrams are in (typhoonNotify.ts).
        .then(stage("typhoon notify", (d) => ensureSchema(d).then(() => runTyphoonNotify(d))))
        // 予報の履歴 (#250): JMA's forecasts of the offices in use, kept as issued (forecastArchive.ts).
        .then(stage("forecast archive", (d) => collectForecasts(d)))
        // R5-3: the administrators told when the forecast archive stops (forecastWatch.ts) — before the
        // reading, which is heavier: a watch that must not wait on it, nor be cut by its limits.
        .then(stage("forecast watch", (d) => watchForecastArchive(d)))
        // 警報・注意報の電文 (高知県, warningArchive.ts): before the reading too — a telegram missed for 7 days cannot be taken again.
        .then(stage("warning archive", (d) => collectWarnings(d)))
        // 警報の見通しの電文（時系列 VPWP50・早期注意情報、高知県、warningOutlook.ts、12/2 wpe-21）：これも7日で取り戻せなくなる。原本は R2。
        .then(stage("warning outlook", (d) => collectWarningOutlook(d, env.ARCHIVE)))
        // Then read what was kept: values with their times, for the history (forecastParse.ts).
        .then(stage("forecast parse", (d) => parseForecasts(d)))
        // 予報が外れやすい型の影の運用（forecastTypeWatch.ts、11/24）：日本時間の2時台に1回、判定と答え合わせ。画面には出さない。
        .then(stage("forecast types", (d) => runForecastTypes(d, event.scheduledTime)))
        // 乾燥注意報の仮説の記録（dryAdvisoryWatch.ts、2026-12-29）：日本時間の3時台、残した電文を読むだけ。管理者ページにだけ出す。
        .then(stage("dry advisory", (d) => runDryAdvisory(d, env.ARCHIVE, event.scheduledTime)))
        // 予報がこの先動きそうかの判定と答え合わせ（records/forecastMove.ts、12/25）：日本時間の2時から、1日1回。画面には出さない。
        .then(stage("forecast moves", (d) => runForecastMoves(d, event.scheduledTime))),
    );
    // 毎時の見張り (healthWatch.ts), apart from the rest: once an hour (most runs only find it is not due,
    // one statement), /api/health judged and the administrators told when a problem starts or is over.
    ctx.waitUntil(
      claimHealthWatch(db, event.scheduledTime)
        .then((due) => (due ? stage("health watch", (d) => watchHealth(d, event.scheduledTime, env))() : undefined))
        .catch((e) => console.error("weather-note: health watch", e)),
    );
    // 週の点検（weeklyAudit.ts、#370）：日本時間の3時台に、前から約1週間たっていれば。読むだけ、何も消さない。
    ctx.waitUntil(
      claimWeeklyAudit(db, event.scheduledTime)
        .then((due) => (due ? stage("weekly audit", (d) => runWeeklyAudit(d, env.ARCHIVE, event.scheduledTime))() : undefined))
        .catch((e) => console.error("weather-note: weekly audit", e)),
    );
    // 毎正時の観測が初めて読めた時刻（amedasArrival.ts、12/18 X1 の観測待ちを実測で決める）：まだ読めていない正時があるときだけ。
    ctx.waitUntil(
      stage("amedas arrival", (d) => recordArrival(d))()
        // 昨日と今日ここまでの日ごとの値（dailyRecent.ts、12/23）：新しい正時の観測が読めた回だけ。
        .then(stage("daily recent", (d) => saveRecentDays(d, env.ARCHIVE ?? null))),
    );
    // 空気質（Open-Meteo の CAMS、airQuality.ts）：1時間に1回まで、終わった日の1時間ごとの値を D1 に。
    // 空気質の予測（airForecast.ts、11/25）：1時間に1回まで、今日から5日分を置き換える。そらまめくんは直近7日の CSV を15分ごと。
    ctx.waitUntil(
      stage("air quality", (d) => saveAirQuality(d))()
        .then(stage("air forecast", (d) => saveAirForecast(d)))
        // 空の答え合わせのための予報の履歴（skyHistory.ts、#532）：画面と同じ予報の取得を、アプリが開かれていない時間にも1時間に1回まで
        // （AOD は上の空気質の予測の取得で残す）。今日と明日の天気コード・降水量・全雲量・層ごとの雲量・視程を、受け取った回ごとに全部追記（14時の締め切りの直前にも必ず取る）。
        .then(stage("sky history", (d) => saveSkyForecast(d, stations)))
        // モデルごとの気温の予報（modelForecasts.ts、12/25）：日本時間の18時から、4 つのモデルを1日1回まとめて。画面には出さない。
        .then(stage("model forecasts", (d) => saveModelForecasts(d, stations)))
        .then(stage("soramame", (d) => saveSoramame(d)))
        // 平年値（normals.ts、11/30）：日ごとの平年値を、まだ無い月・半年たった月だけ、1回に3か月分まで。
        .then(stage("normals", (d) => collectNormals(d, env.ARCHIVE ?? null, stations)))
        // 日ごとの記録の表（dailyHistory.ts、12/11 道B の年の並び）：1978 年からの月を、1回に6か月分まで。今の季節の月が先。
        .then(stage("daily history", (d) => collectDailyHistory(d, env.ARCHIVE ?? null, stations)))
        // 計算して保存する値の表（computedItems.ts、12/28）：体感温度・日差しの熱・10分ごとの露点など、台帳の値。気象庁からは1日4頁まで、過去の月は倉庫の棚から1か月ずつ。
        .then(stage("computed items", (d) => collectComputedItems(d, env, stations)))
        // 今月の点検（dailyGaps.ts、12/22）：まだ表に入らない今月のページを1日1回だけ読み、欠けの判定を当てる。
        .then(stage("daily month check", (d) => checkOpenMonth(d, stations))),
    );
    // Files kept in R2 (r2Archive.ts), apart from the rest: the rain radar every 30 minutes first (JMA lists
    // only about 3 hours of it, radarArchive.ts), the day's weather charts, and the telegrams copied as files.
    const bucket = env.ARCHIVE;
    if (bucket)
      ctx.waitUntil(
        stage("radar save", (d) => saveRadar(d, bucket))()
          // 今後の雨の予測（毎正時の発表・高知の 1 枚・1〜15 時間先、2027-03 末まで。比べのための保存、rainForecastArchive.ts、12/17）。
          .then(stage("rain forecast save", (d) => saveRainForecast(d, bucket)))
          .then(stage("wxchart save", (d) => saveCharts(d, bucket)))
          // 予報が外れた理由を後から調べる材料（モデルの中身・アンサンブル・高知の上空の風・気象庁の解説資料、missMaterials.ts、12/25）。画面には出さない。
          .then(stage("miss materials", (d) => saveMissMaterials(d, bucket, stations)))
          // ひまわりの雲の画像（30分ごと・6枚、夜は赤外だけ毎正時、satelliteArchive.ts、12/27）。画面には出さない。
          .then(stage("satellite save", (d) => saveSatellite(d, bucket)))
          // アメダスの10分ごとの観測の原本（約10日で消える。視程の10分値と天気は過去の表に無い、amedasArchive.ts）。
          .then(stage("amedas save", (d) => saveAmedas(d, bucket)))
          .then(stage("archive copy", (d) => copyTelegrams(d, bucket)))
          // 長い先の予報（1か月予報・早期天候情報・2週間気温予報）：R2 に gzip で、30分ごと（longRangeArchive.ts）。
          .then(stage("long range", (d) => collectLongRange(d, bucket)))
          // 倉庫の棚の回（モデルの計算の、前の日の分）を、夜中に1回動かす（offsite.ts）。
          .then(stage("shelf wake", (d) => wakeShelf(d, env, event.scheduledTime)))
          // 原本の控え（offsite.ts、#370）：GitHub の非公開リポジトリに1日ずつ。鍵が無ければ何もしない。
          .then(stage("offsite copy", (d) => copyOffsite(d, bucket, env, event.scheduledTime))),
      );
  },
} satisfies ExportedHandler<AccountsEnv>;
