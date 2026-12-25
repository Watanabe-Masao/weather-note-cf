// モデルごとの気温の予報を、1日1回残す（12/25 渡辺さん「土台の作成から」「案のとおり始める」）。画面には出さない。
// 使い道：気象庁の予報がこの先動きそうかの手がかり（shared/claims/forecastMove.ts：モデルの真ん中が気象庁の予報から離れているか）。
//
// どう取るか：4 つのモデルを名指しして、1 回の要求でまとめて頼む。日本時間の 18 時から、その日にまだ取れていないモデルがあれば取りに行き、
// 取れなければ 30 分あけて同じ日のうちに取り直す。18 時なのは、気象庁の夕方の発表（17 時）と同じ日の予報として比べるため。
// どこに残すか：空の予報の履歴と同じ表（skyHistory.ts、受け取った回ごとに追記）に、出典 `open-meteo-<モデル>` で。
// - 範囲は受け取った日の 1:00 から 7 日分（1〜24 時がそろう日だけ。8 日分の返事の最後の日は 24 時が無い）。
// - 値の無い時間は missing の行。返事に無い・値が 1 つも無い・単位が違うモデルは、行を足さず「取れなかった」と記録する。
// - 取れなかった日の分は、後から埋めない（過去の予報の API の値は、計算の時刻がそろわない）。
// 出典：Open-Meteo.com（CC BY 4.0）。どれもモデルの値で、観測ではない。
import { addDays, jstToday } from "../../shared/dates";
import { FORECAST_MODELS, type ForecastModel } from "../../shared/forecastModels";
import type { Station } from "../../shared/types";
import type { Db } from "./accounts/types";
import { coords, OM_UNITS } from "./open-meteo";
import { retryingFetch } from "./retry";
import { ensureSkyHistorySchema, recordSkyFailure, recordSkyHistory, type SkyValue, validAtOf } from "./skyHistory";

/** 今は高知だけ（手がかりの線を数えたのが高知だけ）。 */
const STATION = "47893";
/** 取りに行き始める時刻（日本時間）。 */
const FROM_HOUR = 18;
/** 取れなかったあと、次に取りに行くまで。定時処理の起動の時刻のずれで 1 回分遅れないよう、少し短く数える。 */
const RETRY_MS = 30 * 60_000;
const SLACK_MS = 60_000;
/** 残す日数（今日から）。 */
const DAYS = 7;
const FIELD = "temperature_2m";

export const modelSource = (m: ForecastModel) => `open-meteo-${m}` as const;

export function modelForecastUrl(station: Station): string {
  return (
    "https://api.open-meteo.com/v1/forecast?" +
    new URLSearchParams({ ...coords(station), timezone: "Asia/Tokyo", forecast_days: String(DAYS + 1), models: FORECAST_MODELS.join(","), hourly: FIELD })
  );
}

interface ModelReply {
  latitude?: unknown;
  longitude?: unknown;
  hourly?: Record<string, unknown[] | undefined>;
  hourly_units?: Record<string, string | undefined>;
}

/** 返事から、モデルごとの値（日本時間の正時）か、使えないわけ。 */
export function modelValues(data: ModelReply): Record<ForecastModel, SkyValue[] | { error: string }> {
  const times = (data.hourly?.time ?? []) as string[];
  const one = (m: ForecastModel): SkyValue[] | { error: string } => {
    const key = `${FIELD}_${m}`;
    const xs = data.hourly?.[key];
    if (!xs) return { error: `返事に ${m} がありません。` };
    const unit = data.hourly_units?.[key];
    if (unit !== OM_UNITS[FIELD]) return { error: `${m} の単位が ${unit ?? "書かれていません"}（${OM_UNITS[FIELD]} のはず）。` };
    const values = times.map((t, i): SkyValue => {
      const v = xs[i];
      return { item: "temp", validAt: `${t}:00+09:00`, value: typeof v === "number" && Number.isFinite(v) ? v : null };
    });
    return values.some((v) => v.value != null) ? values : { error: `${m} の値が1つもありません。` };
  };
  return Object.fromEntries(FORECAST_MODELS.map((m) => [m, one(m)])) as Record<ForecastModel, SkyValue[] | { error: string }>;
}

export interface ModelFetchOptions {
  get?: (url: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
  clock?: () => number;
}

/** 今日まだ取れていないモデル。取りに行く時刻の前、取れなかったすぐ後は空。 */
async function modelsDue(db: Db, now: number): Promise<ForecastModel[]> {
  const from = Date.parse(`${jstToday(now)}T${FROM_HOUR}:00:00+09:00`);
  if (now < from) return [];
  const { results } = await db
    .prepare("SELECT source, MAX(ok) AS ok, MAX(at) AS at FROM sky_forecast_receipts WHERE station = ? AND source IN (SELECT value FROM json_each(?)) AND at >= ? GROUP BY source")
    .bind(STATION, JSON.stringify(FORECAST_MODELS.map(modelSource)), new Date(from).toISOString())
    .all<{ source: string; ok: number; at: string }>();
  const due = FORECAST_MODELS.filter((m) => !results.some((r) => r.source === modelSource(m) && r.ok));
  const tried = results.filter((r) => !r.ok).map((r) => Date.parse(r.at));
  return tried.length && Math.max(...tried) > now - RETRY_MS + SLACK_MS ? [] : due;
}

/** 定時処理：18 時からの、その日の最初の起動で 4 つのモデルを取って残す。取れなかったモデルだけ、同じ日のうちに取り直す。 */
export async function saveModelForecasts(db: Db, stations: readonly Station[], now = Date.now(), opt: ModelFetchOptions = {}): Promise<{ saved: ForecastModel[]; failed: ForecastModel[] }> {
  const get = opt.get ?? retryingFetch(25_000);
  const clock = opt.clock ?? Date.now;
  const saved: ForecastModel[] = [];
  const failed: ForecastModel[] = [];
  const station = stations.find((s) => s.blockNo === STATION);
  if (!station) return { saved, failed };
  await ensureSkyHistorySchema(db);
  const due = await modelsDue(db, now);
  if (!due.length) return { saved, failed };

  const lost = async (m: ForecastModel, error: string, kind: "fetch" | "db" = "fetch") => {
    failed.push(m);
    await recordSkyFailure(db, STATION, modelSource(m), "cron", new Date(clock()).toISOString(), error, kind);
  };
  const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

  let data: ModelReply;
  let receivedAt: string;
  try {
    // 1 つだけ足りないときも 4 つとも頼む（1 つだけ頼むと、返事の欄の名前にモデルが付かない）。残すのは足りない分だけ。
    const r = await get(modelForecastUrl(station));
    if (!r.ok) throw new Error(`モデルごとの予報の取得に失敗しました（${r.status}）。`);
    const body = await r.text();
    receivedAt = new Date(clock()).toISOString();
    data = JSON.parse(body) as ModelReply;
  } catch (e) {
    for (const m of due) await lost(m, said(e));
    return { saved, failed };
  }

  const today = jstToday(Date.parse(receivedAt));
  const range = { from: validAtOf(today, 1), to: validAtOf(addDays(today, DAYS - 1), 24) };
  const c = coords(station);
  const at = (v: unknown) => (typeof v === "number" ? v : null);
  const values = modelValues(data);
  for (const m of due) {
    const got = values[m];
    if (!Array.isArray(got)) {
      await lost(m, got.error);
      continue;
    }
    try {
      await recordSkyHistory(db, {
        station: STATION,
        source: modelSource(m),
        via: "cron",
        receivedAt,
        values: got,
        range,
        req: { lat: +c.latitude, lon: +c.longitude },
        grid: { lat: at(data.latitude), lon: at(data.longitude) },
        model: m,
      });
      saved.push(m);
    } catch (e) {
      await lost(m, said(e), "db");
    }
  }
  return { saved, failed };
}

/** 見張り（health.ts）：4 つのうち、いちばん古い「最後に取れた時刻」。まだ一度も試していなければ何も返さない（判断しない）。 */
export async function modelForecastsAt(db: Db): Promise<{ modelForecastsLastOk?: string | null }> {
  await ensureSkyHistorySchema(db);
  const { results } = await db
    .prepare("SELECT source, MAX(CASE WHEN ok = 1 THEN at END) AS at FROM sky_forecast_receipts WHERE station = ? AND source IN (SELECT value FROM json_each(?)) GROUP BY source")
    .bind(STATION, JSON.stringify(FORECAST_MODELS.map(modelSource)))
    .all<{ source: string; at: string | null }>();
  if (!results.length) return {};
  const ats = FORECAST_MODELS.map((m) => results.find((r) => r.source === modelSource(m))?.at ?? null);
  return { modelForecastsLastOk: ats.includes(null) ? null : (ats as string[]).sort()[0] };
}
