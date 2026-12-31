// 予報が大きく外れた日の「なぜ」を、後から調べるための材料を残す（12/25 渡辺さん「3つとも貯める」）。画面には出さない。
//
//  model   … モデル4つの予報の中身（天気・雲・雨・風・気圧・湿度・日射・約800m と約1500m の気温と風）。1日4回、日本時間の0・6・12・18時から（2026-12-25 渡辺さん：前日の振り返りで「どの回の計算から変わったか」を追うため、回ごとに残す）。
//            返事をそのまま gzip で。気温だけの表（modelForecasts.ts、予報が動きそうかの材料）とは別に持つ（表の行を増やさない）。
//  ensemble … 同じ計算を、始まりの値を少しずつ変えて何十本も走らせた予報（アンサンブル）の1本ずつ（12/27 渡辺さん「アンサンブル取りに行きましょう」）。予報がどれだけ割れていたかが分かる。
//            モデルの中身と同じ時刻に1日4回。1本ずつの値は Open-Meteo に3日分しか残らない（平均と広がりだけは長く残る）ので、返事をそのまま gzip で。
//  wind    … 高知の上空の風の観測（気象庁 ウィンドプロファイラ、10分ごと）。気象庁は約48時間分しか置かないので、終わった日を1日ずつ切り出して gzip で。
//  tanki   … 短期予報解説資料（PDF、1日2回）。気象庁は最新だけを同じ名前で置く。
//  shukan  … 週間天気予報解説資料（PDF、1日1回）。同じ。
//            解説資料は「そのままの形式で一般に提供することを想定していない」と書かれた補助資料なので、調べるためだけに使い、画面に載せない。
//
// ファイルは R2 の miss/<種類>/…、1つに1行（miss_saved）。試した回は miss_fetch_log（止まりを見張る材料）。
// 出典：Open-Meteo.com（CC BY 4.0、モデルの値で観測ではない）／気象庁ホームページ。
import { addDays, jstToday } from "../../shared/dates";
import { FORECAST_MODELS } from "../../shared/forecastModels";
import type { Station } from "../../shared/types";
import type { Db } from "./accounts/types";
import { migrate } from "./migrate";
import { doneOnce } from "./once";
import { coords } from "./open-meteo";
import type { Bucket } from "./r2Archive";
import { retryingFetch } from "./retry";
import { gzip, sha256 } from "./r2Files";

export const MISS_KINDS = ["model", "ensemble", "wind", "tanki", "shukan"] as const;
export type MissKind = (typeof MISS_KINDS)[number];

export const MISS_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS miss_saved (
    key TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    valid_at TEXT NOT NULL,
    n INTEGER,
    last_modified TEXT,
    url TEXT NOT NULL,
    bytes INTEGER NOT NULL,
    sha256 TEXT NOT NULL,
    fetched_at TEXT NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS miss_saved_valid ON miss_saved (kind, valid_at)",
  `CREATE TABLE IF NOT EXISTS miss_fetch_log (
    at TEXT NOT NULL,
    kind TEXT NOT NULL,
    ok INTEGER NOT NULL,
    saved INTEGER NOT NULL,
    error TEXT,
    PRIMARY KEY (at, kind)
  )`,
];
const done = new WeakSet<Db>(); // 済んだ印だけを共有する（once.ts）
export const ensureMissSchema = (db: Db): Promise<void> =>
  doneOnce(done, db, async () => {
    for (const q of MISS_SCHEMA) await db.prepare(q).run();
    // v1 受け取り終えた時刻（2026-12-27）。fetched_at は定時処理の始まりの時刻なので、「その時に手元にあったか」はこちらで見る。
    await migrate(db, "miss_materials", [
      ["ALTER TABLE miss_saved ADD COLUMN received_at TEXT"],
      // v2 モデルとアンサンブルの返事の、値の部分だけの sha256（2026-12-27）。返事には作るのにかかった時間が入り、値が同じでもファイルの sha256 は変わるため。
      ["ALTER TABLE miss_saved ADD COLUMN content_sha256 TEXT"],
      // v3 返事がどの計算から作られたか（2026-12-30、アンサンブルだけ）。返事そのものには書かれていない。
      ["ALTER TABLE miss_saved ADD COLUMN runs TEXT"],
    ]);
  });

/** 今は高知だけ（ウィンドプロファイラの番号も同じ 47893）。 */
const STATION = "47893";
/** モデルに頼む項目。925hPa は約800m、850hPa は約1500m。 */
export const MISS_FIELDS = [
  "temperature_2m", "relative_humidity_2m", "precipitation", "cloud_cover", "cloud_cover_low", "shortwave_radiation", "wind_speed_10m", "wind_direction_10m",
  "temperature_925hPa", "wind_speed_925hPa", "wind_direction_925hPa", "temperature_850hPa", "wind_speed_850hPa", "wind_direction_850hPa",
  "pressure_msl", "weather_code", "wind_gusts_10m",
] as const;
/** 値が無いと分かっている組（2026-12-25 の実物）。ほかの組が丸ごと空なら「取れなかった」。 */
const KNOWN_EMPTY = new Set(["shortwave_radiation_jma_gsm", "wind_gusts_10m_jma_gsm"]);
/** アンサンブルのモデル（Open-Meteo の書き方）と、1本ずつの予報の本数（もとの1本を含む）。 */
export const ENSEMBLE_MODELS = { ecmwf_ifs025_ensemble: 51, ncep_gefs025: 31, icon_global_eps: 40 } as const;
/** アンサンブルのモデル → 計算の時刻の案内（meta.json）の名前。ICON だけ、値を頼む名前と違う（2026-12-30 の実物）。 */
export const ENSEMBLE_RUN_NAMES: Record<keyof typeof ENSEMBLE_MODELS, string> = { ecmwf_ifs025_ensemble: "ecmwf_ifs025_ensemble", ncep_gefs025: "ncep_gefs025", icon_global_eps: "dwd_icon_eps" };
/** アンサンブルに頼む項目。割れ方を見る物だけに絞る（本数の分だけ欄が増える）。850hPa の気温は ECMWF だけにある（2026-12-27 の実物）。 */
export const ENSEMBLE_FIELDS = ["temperature_2m", "precipitation", "cloud_cover", "wind_speed_10m", "wind_direction_10m", "pressure_msl", "temperature_850hPa"] as const;
export const ENSEMBLE_EMPTY = new Set(["temperature_850hPa_ncep_gefs025", "temperature_850hPa_icon_global_eps"]);
const WIND_URL = `https://www.jma.go.jp/bosai/windprofiler/data/${STATION}.json`;
/** 1日の回数（10分ごと）。 */
const WIND_SLOTS = 144;
const DOCS = {
  tanki: "https://www.data.jma.go.jp/yoho/data/jishin/kaisetsu_tanki_latest.pdf",
  shukan: "https://www.data.jma.go.jp/yoho/data/jishin/kaisetsu_shukan_latest.pdf",
} as const;

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
/** 取れなかったあと、次に取りに行くまで。 */
const RETRY_MS = 30 * MIN;
/** 解説資料を見に行く間隔（変わっていなければ 304 で中身は来ない）。 */
const DOC_EVERY_MS = 60 * MIN;
/** 定時処理の起動の時刻のずれで1回分遅れないための余り。 */
const SLACK_MS = MIN;
/** 試した回の記録を残す日数。2027年1月からのアンサンブルの調べを、2028年夏の採点まで見直せるように。 */
const LOG_DAYS = 1000;

export type MissFetch = (url: string, init?: RequestInit) => Promise<Pick<Response, "ok" | "status" | "headers" | "arrayBuffer">>;

const bytesOf = (s: string) => new Uint8Array(new TextEncoder().encode(s));
/** 日本時間の「2026-12-25T18:05」。 */
const jstMinute = (ms: number) => new Date(ms + 9 * 60 * MIN).toISOString().slice(0, 16);

/** モデルの中身を取る間（時間）。日本時間の0時から数える。 */
export const MODEL_EVERY_H = 6;

export function missModelUrl(station: Station): string {
  return (
    "https://api.open-meteo.com/v1/forecast?" +
    new URLSearchParams({ ...coords(station), timezone: "Asia/Tokyo", forecast_days: "8", models: FORECAST_MODELS.join(","), hourly: MISS_FIELDS.join(",") })
  );
}

/** 返事に足りない「項目_モデル」（欄が無いか、値が1つも無い）。 */
export function missingFields(body: string): string[] {
  const hourly = (JSON.parse(body) as { hourly?: Record<string, unknown[] | undefined> }).hourly ?? {};
  return FORECAST_MODELS.flatMap((m) => MISS_FIELDS.map((f) => `${f}_${m}`)).filter((k) => !KNOWN_EMPTY.has(k) && !hourly[k]?.some((v) => typeof v === "number"));
}

export function ensembleUrl(station: Station): string {
  return (
    "https://ensemble-api.open-meteo.com/v1/ensemble?" +
    new URLSearchParams({ ...coords(station), timezone: "Asia/Tokyo", forecast_days: "8", models: Object.keys(ENSEMBLE_MODELS).join(","), hourly: ENSEMBLE_FIELDS.join(",") })
  );
}

export const ensembleRunUrl = (model: keyof typeof ENSEMBLE_MODELS) => `https://ensemble-api.open-meteo.com/data/${ENSEMBLE_RUN_NAMES[model]}/static/meta.json`;

/** 案内の1つから、計算の始まりの時刻（init）と、取れるようになった時刻（available）。UTC の ISO。読めなければ null（「分からない」）。 */
export function runOf(body: string): { init: string; available: string } | null {
  try {
    const m = JSON.parse(body) as Record<string, unknown>;
    const iso = (k: string) => {
      const v = m[k];
      if (typeof v !== "number" || !(v > 0)) throw new Error(k);
      return new Date(v * 1000).toISOString();
    };
    return { init: iso("last_run_initialisation_time"), available: iso("last_run_availability_time") };
  } catch {
    return null;
  }
}

/** 1時間ごとに続けて値が要る長さ（今日の0時から、5日先の24時まで）。その先は、計算が届かない回があるので見ない。 */
export const ENSEMBLE_SOLID_H = 145;

/** アンサンブルの返事に足りない「項目_モデル（そろった本数/そろう本数）」。もとの1本は member の付かない欄。
 *  1本ずつの値は3〜4日で取れなくなるので、途中の時刻が1つでも欠けた線は「そろった」と数えない（取り直す）。
 *  時刻の並びが today の0時から1時間ごとでない返事は、値があっても、どの時刻の物か分からないので「そろった」としない。 */
export function missingMembers(body: string, today: string): { missing: string[]; empty: boolean } {
  const hourly = (JSON.parse(body) as { hourly?: Record<string, unknown[] | undefined> }).hourly ?? {};
  const time = hourly.time ?? [];
  const hourAt = (h: number) => new Date(Date.parse(`${today}T00:00:00Z`) + h * 60 * MIN).toISOString().slice(0, 16);
  const timeOk = time.length >= ENSEMBLE_SOLID_H && time.every((t, h) => t === hourAt(h));
  const some = (k: string) => hourly[k]?.some((v) => Number.isFinite(v)) ?? false;
  const solid = (k: string) => hourly[k]?.length === time.length && Array.from({ length: ENSEMBLE_SOLID_H }, (_, h) => hourly[k]?.[h]).every((v) => Number.isFinite(v));
  const counts = Object.entries(ENSEMBLE_MODELS).flatMap(([m, all]) =>
    ENSEMBLE_FIELDS.filter((f) => !ENSEMBLE_EMPTY.has(`${f}_${m}`)).map((f) => {
      const lines = Array.from({ length: all }, (_, i) => (i ? `${f}_member${String(i).padStart(2, "0")}_${m}` : `${f}_${m}`));
      const n = lines.filter(solid).length;
      return { name: `${f}_${m}（${n}/${all}）`, n, all, none: !lines.some(some) };
    }),
  );
  return { missing: [...(timeOk ? [] : ["時刻の並び"]), ...counts.filter((c) => c.n < c.all).map((c) => c.name)], empty: counts.every((c) => c.none) };
}

/** ウィンドプロファイラの返事（時刻は UTC の yyyymmddhhmmss）から、日本時間の1日分だけ。値は変えない。 */
export function windOfDay(all: Record<string, unknown>, day: string): Record<string, unknown> {
  const from = Date.parse(`${day}T00:00:00+09:00`);
  const at = (k: string) => Date.parse(k.replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/, "$1-$2-$3T$4:$5:$6Z"));
  return Object.fromEntries(Object.entries(all).filter(([k]) => at(k) >= from && at(k) < from + DAY));
}

/** 前の日の終わりから、これだけ後の観測が返事に載っていれば、途中の抜けは「まだ載っていない」ではなく「気象庁が出していない」と読む。 */
const WIND_SETTLED_MS = 3 * 60 * MIN;

/** その日の10分ごとの時刻のうち、返事に無い物（日本時間の「11:40」）。settled：返事がその日の始まりから終わりの3時間後までをまたいでいて、待っても増えない。
 *  2026-12-30 の 11:40 は、気象庁のファイルにはじめから無かった。1回の抜けで一日中「取れていない」と知らせ続けた。 */
export function windGaps(all: Record<string, unknown>, day: string): { missing: string[]; settled: boolean } {
  const from = Date.parse(`${day}T00:00:00+09:00`);
  const at = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace(/\D/g, "");
  const have = new Set(Object.keys(all));
  const missing = Array.from({ length: WIND_SLOTS }, (_, i) => from + i * 10 * MIN).filter((t) => !have.has(at(t)));
  const keys = [...have].sort();
  const settled = missing.length < WIND_SLOTS && keys[0] <= at(from) && keys[keys.length - 1] >= at(from + DAY + WIND_SETTLED_MS);
  return { missing: missing.map((t) => jstMinute(t).slice(11)), settled };
}

interface Item {
  key: string;
  kind: MissKind;
  validAt: string;
  url: string;
  type: string;
  body: Uint8Array<ArrayBuffer>;
  n?: number;
  lastModified?: string | null;
  contentSha?: string;
  runs?: string;
}

/** 定時処理：種類ごとに、取りに行く時なら取って残す。1つの種類の失敗は、ほかを止めない。 */
export async function saveMissMaterials(
  db: Db,
  bucket: Bucket,
  stations: readonly Station[],
  now = Date.now(),
  get: MissFetch = retryingFetch(25_000),
  clock: () => number = Date.now,
): Promise<Partial<Record<MissKind, { ok: boolean; saved: number }>>> {
  await ensureMissSchema(db);
  const at = new Date(now).toISOString();
  const today = jstToday(now);
  const out: Partial<Record<MissKind, { ok: boolean; saved: number }>> = {};

  const put = async (i: Item) => {
    const receivedAt = new Date(clock()).toISOString(); // ここに来た時には、返事は全部届いている
    await bucket.put(i.key, i.body, { httpMetadata: { contentType: i.type }, customMetadata: { source: i.url, valid: i.validAt } });
    await db
      .prepare("INSERT OR REPLACE INTO miss_saved (key, kind, valid_at, n, last_modified, url, bytes, sha256, fetched_at, received_at, content_sha256, runs) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(i.key, i.kind, i.validAt, i.n ?? null, i.lastModified ?? null, i.url, i.body.length, await sha256(i.body), at, receivedAt, i.contentSha ?? null, i.runs ?? null)
      .run();
  };
  const ask = async (url: string, init?: RequestInit) => {
    const r = await get(url, init);
    if (!r.ok && r.status !== 304) throw new Error(`HTTP ${r.status}`);
    return r;
  };
  const text = async (url: string) => new TextDecoder().decode(await (await ask(url)).arrayBuffer());
  const lastTry = (kind: MissKind) => db.prepare("SELECT at, ok FROM miss_fetch_log WHERE kind = ? ORDER BY at DESC LIMIT 1").bind(kind).first<{ at: string; ok: number }>();

  /** 前に試してから間をあけ、試した結果を記録する。note は、うまくいった回に添える事実（記録の error の欄に、ok = 1 のまま残す）。 */
  const run = async (kind: MissKind, due: () => Promise<boolean>, save: () => Promise<{ saved: number; error?: string; note?: string }>, everyMs = 0) => {
    const last = await lastTry(kind);
    if (last && now - Date.parse(last.at) < (last.ok ? everyMs : RETRY_MS) - SLACK_MS) return;
    if (!(await due())) return;
    let r: { saved: number; error?: string; note?: string };
    try {
      r = await save();
    } catch (e) {
      r = { saved: 0, error: String(e instanceof Error ? e.message : e).slice(0, 300) };
    }
    await db.prepare("INSERT OR REPLACE INTO miss_fetch_log (at, kind, ok, saved, error) VALUES (?, ?, ?, ?, ?)").bind(at, kind, r.error ? 0 : 1, r.saved, r.error ?? r.note ?? null).run();
    out[kind] = { ok: !r.error, saved: r.saved };
  };

  // モデルの中身とアンサンブル：0・6・12・18時から、その6時間のうちにそろって取れるまで。一部だけ足りない返事も、値が前に残した物と違えば全部残す
  // （1回目は気温、2回目は風が欠けた、のように欠けた所が違うと、使いたい項目は2回目にだけそろっていることがある）。
  const station = stations.find((s) => s.blockNo === STATION);
  const slot = `${today}T${String(Math.floor(Number(jstMinute(now).slice(11, 13)) / MODEL_EVERY_H) * MODEL_EVERY_H).padStart(2, "0")}:00`;
  const fromSlot = Date.parse(`${slot}:00+09:00`);
  const computed = (kind: "model" | "ensemble", url: string, check: (body: string) => { missing: string[]; empty: boolean }, runsNow?: () => Promise<string>) =>
    run(
      kind,
      async () => !(await db.prepare("SELECT 1 AS x FROM miss_fetch_log WHERE kind = ? AND ok = 1 AND at >= ? LIMIT 1").bind(kind, new Date(fromSlot).toISOString()).first()),
      async () => {
        // 計算の時刻は、値を頼む前に見る（あとに見ると、間に新しい計算へ替わったとき、古い値に新しい時刻が付く）。
        const runs = await runsNow?.();
        const body = await text(url);
        const { missing, empty } = check(body);
        const error = missing.length ? `値の無い項目：${missing.join("・")}` : undefined;
        if (empty) return { saved: 0, error: "どのモデルの値も無い返事です。" };
        const contentSha = await sha256(JSON.stringify({ ...(JSON.parse(body) as object), generationtime_ms: undefined }));
        const same = await db.prepare("SELECT 1 AS x FROM miss_saved WHERE kind = ? AND valid_at >= ? AND content_sha256 = ? LIMIT 1").bind(kind, slot, contentSha).first();
        if (error && same) return { saved: 0, error };
        const validAt = jstMinute(now);
        await put({ key: `miss/${kind}/${today.slice(0, 7)}/${validAt.replace(/[-:]/g, "")}.json.gz`, kind, validAt, url, type: "application/gzip", body: await gzip(bytesOf(body)), contentSha, runs });
        return { saved: 1, error };
      },
    );
  if (station) {
    await computed("model", missModelUrl(station), (body) => {
      const missing = missingFields(body);
      return { missing, empty: missing.length === FORECAST_MODELS.length * MISS_FIELDS.length - KNOWN_EMPTY.size };
    });
    // 1つの案内が読めなくても、値は残す（その印は null）。
    const runsNow = async () => {
      const models = Object.keys(ENSEMBLE_MODELS) as (keyof typeof ENSEMBLE_MODELS)[];
      const runs = await Promise.all(models.map(async (m) => [m, await text(ensembleRunUrl(m)).then(runOf, () => null)]));
      return JSON.stringify(Object.fromEntries(runs));
    };
    await computed("ensemble", ensembleUrl(station), (body) => missingMembers(body, today), runsNow);
  }

  // 上空の風：昨日の分がそろうか、残りは気象庁が出していないと分かるまで（0時台は前の日の終わりがまだ載らないことがあるので1時から）。おとといの分は、残っていれば一緒に埋める。
  const windFrom = Date.parse(`${today}T01:00:00+09:00`);
  const yesterday = addDays(today, -1);
  const kept = async (day: string) => (await db.prepare("SELECT n FROM miss_saved WHERE kind = 'wind' AND valid_at = ?").bind(day).first<{ n: number }>())?.n ?? 0;
  await run(
    "wind",
    async () => now >= windFrom && !(await db.prepare("SELECT 1 AS x FROM miss_fetch_log WHERE kind = 'wind' AND ok = 1 AND at >= ? LIMIT 1").bind(new Date(windFrom).toISOString()).first()),
    async () => {
      const all = JSON.parse(await text(WIND_URL)) as Record<string, unknown>;
      let saved = 0;
      for (const day of [addDays(today, -2), yesterday]) {
        const part = windOfDay(all, day);
        const n = Object.keys(part).length;
        // 前に残した分より多いときだけ（気象庁のページから消えかけた日で、そろった記録を上書きしない）。
        if (n <= (await kept(day))) continue;
        await put({ key: `miss/wind/${day.slice(0, 7)}/${STATION}-${day}.json.gz`, kind: "wind", validAt: day, n, url: WIND_URL, type: "application/gzip", body: await gzip(bytesOf(JSON.stringify(part))) });
        saved++;
      }
      const { missing, settled } = windGaps(all, yesterday);
      if (!missing.length) return { saved };
      if (settled) return { saved, note: `${yesterday} の分で気象庁が出していない回 ${missing.length}：${missing.join("・")}`.slice(0, 300) };
      return { saved, error: `${yesterday} の分が ${WIND_SLOTS - missing.length}/${WIND_SLOTS} 回しかありません。` };
    },
  );

  // 解説資料：1時間ごとに、前に残した物から変わったかを尋ね、変わっていれば残す。
  for (const kind of ["tanki", "shukan"] as const)
    await run(
      kind,
      async () => true,
      async () => {
        const url = DOCS[kind];
        const prev = await db.prepare("SELECT last_modified, sha256 FROM miss_saved WHERE kind = ? ORDER BY fetched_at DESC LIMIT 1").bind(kind).first<{ last_modified: string | null; sha256: string }>();
        const r = await ask(url, prev?.last_modified ? { headers: { "If-Modified-Since": prev.last_modified } } : undefined);
        if (r.status === 304) return { saved: 0 };
        const body = new Uint8Array(await r.arrayBuffer());
        if (new TextDecoder().decode(body.slice(0, 5)) !== "%PDF-") throw new Error("PDF ではない返事です。");
        if (prev && (await sha256(body)) === prev.sha256) return { saved: 0 };
        const lastModified = r.headers.get("last-modified");
        const put1 = Date.parse(lastModified ?? "");
        const validAt = jstMinute(Number.isNaN(put1) ? now : put1);
        await put({ key: `miss/${kind}/${validAt.slice(0, 7)}/${validAt.replace(/[-:]/g, "")}.pdf`, kind, validAt, lastModified, url, type: "application/pdf", body });
        return { saved: 1 };
      },
      DOC_EVERY_MS,
    );

  if (Object.keys(out).length) await db.prepare("DELETE FROM miss_fetch_log WHERE at < ?").bind(new Date(now - LOG_DAYS * DAY).toISOString()).run();
  return out;
}

/** 見張り（health.ts）：種類ごとの、最後にうまくいった時刻。試したことのない種類は入れない（判断しない）。 */
export async function missMaterialsAt(db: Db): Promise<{ missLastOk?: Partial<Record<MissKind, string | null>> }> {
  await ensureMissSchema(db);
  const { results } = await db.prepare("SELECT kind, MAX(CASE WHEN ok = 1 THEN at END) AS at FROM miss_fetch_log GROUP BY kind").all<{ kind: MissKind; at: string | null }>();
  return results.length ? { missLastOk: Object.fromEntries(results.map((r) => [r.kind, r.at])) } : {};
}
