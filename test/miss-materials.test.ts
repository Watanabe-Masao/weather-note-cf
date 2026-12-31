// 予報が外れた理由を後から調べる材料（worker/src/missMaterials.ts、12/25）。
// 上空の風は実物（test/fixtures/windprofiler-47893.json、2026-12-25 17時ごろの返事。各時刻のいちばん下の層だけに縮めたもの）。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FORECAST_MODELS } from "../shared/forecastModels";
import { judgeHealth, type HealthView } from "../shared/healthJudge";
import type { Station } from "../shared/types";
import { health } from "../worker/src/health";
import { ENSEMBLE_EMPTY, ENSEMBLE_FIELDS, ENSEMBLE_MODELS, ENSEMBLE_SOLID_H, ensembleRunUrl, ensembleUrl, MISS_FIELDS, missingFields, missingMembers, missMaterialsAt, missModelUrl, runOf, saveMissMaterials, windOfDay } from "../worker/src/missMaterials";
import { ensureAmedasSchema } from "../worker/src/amedasArchive";
import { ensureLongRangeSchema } from "../worker/src/longRangeArchive";
import { filesOfDay } from "../worker/src/offsite";
import { ensureRadarSchema } from "../worker/src/radarArchive";
import { type Bucket, ensureR2Schema } from "../worker/src/r2Archive";
import { gunzip } from "../worker/src/r2Files";
import { runWeeklyAudit } from "../worker/src/weeklyAudit";
import { d1 } from "./d1";

const KOCHI = { blockNo: "47893", lat: [33, 34], lon: [133, 33] } as unknown as Station;
const WIND = readFileSync(new URL("./fixtures/windprofiler-47893.json", import.meta.url), "utf8");
const at = (jst: string, day = "2026-12-25") => Date.parse(`${day}T${jst}:00+09:00`);
const MODELS = (drop: string[] = []) =>
  JSON.stringify({
    hourly: Object.fromEntries(FORECAST_MODELS.flatMap((m) => MISS_FIELDS.map((f) => `${f}_${m}`)).map((k) => [k, drop.includes(k) || ["shortwave_radiation_jma_gsm", "wind_gusts_10m_jma_gsm"].includes(k) ? [null, null] : [1, null]])),
  });
/** 8日分の時刻（12/25 の0時から1時間ごと）。 */
const HOURS = (day = "2026-12-25") => Array.from({ length: 192 }, (_, h) => new Date(Date.parse(`${day}T00:00:00Z`) + h * 3_600_000).toISOString().slice(0, 16));
/** 8日分の1本。5日先の24時より先は値が無い（計算が届かない回）。hole の時刻だけ欠ける。 */
const LINE = (hole = -1) => Array.from({ length: 192 }, (_, h) => (h < ENSEMBLE_SOLID_H && h !== hole ? 1 : null));
/** アンサンブルの返事。drop の欄は値が無い。holes の欄は、その時刻だけ欠ける。 */
const ENS = (drop: string[] = [], holes: Record<string, number> = {}, time: unknown = HOURS()) =>
  JSON.stringify({
    hourly: { time, ...Object.fromEntries(
      Object.entries(ENSEMBLE_MODELS).flatMap(([m, n]) => ENSEMBLE_FIELDS.flatMap((f) => Array.from({ length: n }, (_, i) => (i ? `${f}_member${String(i).padStart(2, "0")}_${m}` : `${f}_${m}`)))).map((k) => [k, drop.includes(k) || ENSEMBLE_EMPTY.has(k.replace(/_member\d\d/, "")) ? [null, null] : LINE(holes[k])]),
    ) },
  });
const TANKI = "Fri, 25 Dec 2026 06:48:51 GMT";
const SHUKAN = "Fri, 25 Dec 2026 01:00:51 GMT";

/** 計算の時刻の案内（2026-12-30 20時すぎの実物の時刻）。 */
const META: Record<string, string> = {
  ecmwf_ifs025_ensemble: '{"last_run_availability_time":1798628420,"last_run_initialisation_time":1798588800}',
  ncep_gefs025: '{"last_run_availability_time":1798609449,"last_run_initialisation_time":1798588800}',
  dwd_icon_eps: '{"last_run_availability_time":1798602543,"last_run_initialisation_time":1798588800}',
};
const metaOf = (url: string) => META[/data\/(.+?)\//.exec(url)![1]] ?? "";

type Reply = { status?: number; body?: string; modified?: string };
/** 気象庁と Open-Meteo の代わり。If-Modified-Since が同じなら 304。 */
function world(over: { model?: Reply; ensemble?: Reply; wind?: Reply; tanki?: Reply; shukan?: Reply } = {}, meta: (url: string) => string = metaOf) {
  const now = { model: { body: MODELS() }, ensemble: { body: ENS() }, wind: { body: WIND }, tanki: { body: "%PDF-1.7 短期", modified: TANKI }, shukan: { body: "%PDF-1.7 週間", modified: SHUKAN }, ...over } as Record<string, Reply>;
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  const asked: string[] = [];
  const bucket: Bucket = {
    put: async (k, v) => files.set(k, new Uint8Array(v as Uint8Array<ArrayBuffer>)),
    get: async (k) => (files.has(k) ? { arrayBuffer: async () => files.get(k)!.slice().buffer } : null),
  };
  const get = async (url: string, init?: RequestInit) => {
    // 計算の時刻の案内は、頼んだ物の数（asked）に入れない。
    if (url.endsWith("/meta.json")) return new Response(meta(url), { status: 200 });
    const kind = url.includes("ensemble-api") ? "ensemble" : url.includes("open-meteo") ? "model" : url.includes("windprofiler") ? "wind" : url.includes("tanki") ? "tanki" : "shukan";
    asked.push(kind);
    const r = now[kind];
    const same = r.modified != null && (init?.headers as Record<string, string> | undefined)?.["If-Modified-Since"] === r.modified;
    return new Response(same ? null : (r.body ?? ""), { status: same ? 304 : (r.status ?? 200), headers: r.modified ? { "last-modified": r.modified } : {} });
  };
  const db = d1();
  return { db, now, files, bucket, asked, get, run: (t: number) => ((asked.length = 0), saveMissMaterials(db, bucket, [KOCHI], t, get)) };
}
const read = async (f: Uint8Array<ArrayBuffer>) => new TextDecoder().decode(await gunzip(f));
const slots = async (w: ReturnType<typeof world>, day: string) => Object.keys(JSON.parse(await read(w.files.get(`miss/wind/${day.slice(0, 7)}/47893-${day}.json.gz`)!)));

describe("外れた理由を調べる材料：保存", () => {
  it("18時すぎの1回で5種類とも残し、同じ日・変わらない物は残し直さない", async () => {
    const w = world();
    expect(await w.run(at("18:00"))).toEqual({ model: { ok: true, saved: 1 }, ensemble: { ok: true, saved: 1 }, wind: { ok: true, saved: 2 }, tanki: { ok: true, saved: 1 }, shukan: { ok: true, saved: 1 } });
    expect([...w.files.keys()].sort()).toEqual([
      "miss/ensemble/2026-12/20261225T1800.json.gz",
      "miss/model/2026-12/20261225T1800.json.gz",
      "miss/shukan/2026-12/20261225T1000.pdf",
      "miss/tanki/2026-12/20261225T1548.pdf",
      "miss/wind/2026-12/47893-2026-12-23.json.gz",
      "miss/wind/2026-12/47893-2026-12-24.json.gz",
    ]);
    expect(await read(w.files.get("miss/model/2026-12/20261225T1800.json.gz")!)).toBe(MODELS());
    await w.run(at("18:05"));
    expect(w.asked).toEqual([]);
    // 1時間後は解説資料だけを尋ね、304 なら増えない
    expect(await w.run(at("19:00"))).toEqual({ tanki: { ok: true, saved: 0 }, shukan: { ok: true, saved: 0 } });
    expect(w.files.size).toBe(6);
  });

  it("モデルは0・6・12・18時から、6時間に1回。4つのモデルと項目を1回で頼む", async () => {
    const w = world();
    expect((await w.run(at("12:00"))).model).toEqual({ ok: true, saved: 1 });
    w.asked.length = 0;
    await w.run(at("17:55"));
    expect(w.asked).not.toContain("model");
    expect((await w.run(at("18:00"))).model).toEqual({ ok: true, saved: 1 });
    expect((await w.run(at("00:00", "2026-12-26"))).model).toEqual({ ok: true, saved: 1 });
    expect([...w.files.keys()].filter((k) => k.startsWith("miss/model/"))).toEqual(["miss/model/2026-12/20261225T1200.json.gz", "miss/model/2026-12/20261225T1800.json.gz", "miss/model/2026-12/20261226T0000.json.gz"]);
    const u = new URL(missModelUrl(KOCHI));
    expect(u.searchParams.get("models")).toBe("jma_gsm,ecmwf_ifs025,gfs_global,icon_global");
    expect(u.searchParams.get("hourly")?.split(",")).toEqual([...MISS_FIELDS]);
  });

  it("一部の項目が無い返事は、同じ値なら1つだけ残して失敗と記録し、30分後にそろえば別に残す", async () => {
    const w = world({ model: { body: MODELS(["cloud_cover_gfs_global"]) } });
    expect((await w.run(at("18:00"))).model).toEqual({ ok: false, saved: 1 });
    expect(w.db.raw.prepare("SELECT error FROM miss_fetch_log WHERE kind = 'model'").get()).toEqual({ error: "値の無い項目：cloud_cover_gfs_global" });
    await w.run(at("18:15"));
    expect(w.asked).not.toContain("model");
    expect((await w.run(at("18:30"))).model).toEqual({ ok: false, saved: 0 });
    // 値が同じで、作るのにかかった時間だけ違う返事は、前と同じ物として数える。
    w.now.model = { body: JSON.stringify({ generationtime_ms: 1.5, ...JSON.parse(MODELS(["cloud_cover_gfs_global"])) }) };
    expect((await w.run(at("18:59"))).model).toEqual({ ok: false, saved: 0 });
    w.now.model = { body: MODELS() };
    expect((await w.run(at("19:28"))).model).toEqual({ ok: true, saved: 1 });
    expect((await w.run(at("19:58"))).model).toBeUndefined();
    expect((await w.run(at("18:00", "2026-12-26"))).model).toEqual({ ok: true, saved: 1 });
  });

  it("アンサンブルは1本でも欠ければ失敗と記録し、そろえば別に残す。モデルの中身とは別々に数える", async () => {
    expect(missingMembers(ENS(), "2026-12-25")).toEqual({ missing: [], empty: false });
    const w = world({ ensemble: { body: ENS(["temperature_2m_member50_ecmwf_ifs025_ensemble"]) } });
    expect(await w.run(at("18:00"))).toMatchObject({ model: { ok: true, saved: 1 }, ensemble: { ok: false, saved: 1 } });
    expect(w.db.raw.prepare("SELECT error FROM miss_fetch_log WHERE kind = 'ensemble'").get()).toEqual({ error: "値の無い項目：temperature_2m_ecmwf_ifs025_ensemble（50/51）" });
    w.now.ensemble = { body: ENS() };
    expect((await w.run(at("18:30"))).ensemble).toEqual({ ok: true, saved: 1 });
    expect(w.asked).not.toContain("model");
    await w.run(at("19:00"));
    expect(w.asked).not.toContain("ensemble");
    // 途中の1時間だけ欠けた線も、そろったと数えない（残してから、取り直す）。
    for (const h of [0, 70, ENSEMBLE_SOLID_H - 1]) {
      expect(missingMembers(ENS([], { precipitation_member07_icon_global_eps: h }), "2026-12-25")).toEqual({ missing: ["precipitation_icon_global_eps（39/40）"], empty: false });
    }
    const all = Object.keys(JSON.parse(ENS()).hourly);
    expect(missingMembers(ENS([], Object.fromEntries(all.map((k) => [k, 70]))), "2026-12-25").empty).toBe(false);
    for (const body of ['{"hourly":{}}', "<html>"]) {
      const none = world({ ensemble: { body } });
      expect(await none.run(at("18:00"))).toMatchObject({ model: { ok: true }, ensemble: { ok: false, saved: 0 } });
    }
    const q = new URL(ensembleUrl(KOCHI)).searchParams;
    expect(q.get("models")?.split(",")).toEqual(Object.keys(ENSEMBLE_MODELS));
    expect(q.get("hourly")?.split(",")).toEqual([...ENSEMBLE_FIELDS]);
  });

  it("アンサンブルの時刻の並びが、今日の0時から1時間ごとでなければ、残して取り直す", async () => {
    const t = HOURS();
    // 時刻が無い・全部同じ・前の日から・途中が1つ飛ぶ・短い
    for (const time of [null, t.map(() => t[0]), HOURS("2026-12-24"), [...t.slice(0, 50), ...t.slice(51), "2027-01-02T00:00"], t.slice(0, ENSEMBLE_SOLID_H - 1)]) {
      const r = missingMembers(ENS([], {}, time), "2026-12-25");
      expect(r.missing[0]).toBe("時刻の並び");
      expect(r.empty).toBe(false);
    }
    // 数でない大きさ（1e400 は Infinity になる）
    expect(missingMembers(ENS().replace('"temperature_2m_ncep_gefs025":[1,', '"temperature_2m_ncep_gefs025":[1e400,'), "2026-12-25").missing).toEqual(["temperature_2m_ncep_gefs025（30/31）"]);
    const w = world({ ensemble: { body: ENS([], {}, HOURS("2026-12-24")) } });
    expect((await w.run(at("18:00"))).ensemble).toEqual({ ok: false, saved: 1 });
    w.now.ensemble = { body: ENS() };
    expect((await w.run(at("18:30"))).ensemble).toEqual({ ok: true, saved: 1 });
  });

  it("欠けた所が前と違う返事は、まだそろっていなくても残す（19時に気温だけがそろっていた回を、後から使える）", async () => {
    const wind = "wind_speed_10m_member03_icon_global_eps";
    const temp = "temperature_2m_member50_ecmwf_ifs025_ensemble";
    const w = world({ ensemble: { body: ENS([], { [temp]: 80 }) } });
    expect((await w.run(at("18:00"))).ensemble).toEqual({ ok: false, saved: 1 });
    w.now.ensemble = { body: ENS([], { [wind]: 80 }) };
    expect((await w.run(at("18:30"))).ensemble).toEqual({ ok: false, saved: 1 });
    w.now.ensemble = { body: ENS() };
    expect((await w.run(at("19:00"))).ensemble).toEqual({ ok: true, saved: 1 });
    const kept = await Promise.all(["1800", "1830", "1900"].map(async (t) => JSON.parse(await read(w.files.get(`miss/ensemble/2026-12/20261225T${t}.json.gz`)!)).hourly));
    expect(kept.map((h) => [h[temp][80], h[wind][80]])).toEqual([[null, 1], [1, null], [1, 1]]);
  });

  it("受け取り終えた時刻を、定時処理の始まりの時刻とは別に残す", async () => {
    const w = world();
    await saveMissMaterials(w.db, w.bucket, [KOCHI], at("18:00"), w.get, () => at("18:01"));
    expect(w.db.raw.prepare("SELECT DISTINCT fetched_at, received_at FROM miss_saved").all()).toEqual([{ fetched_at: "2026-12-25T09:00:00.000Z", received_at: "2026-12-25T09:01:00.000Z" }]);
  });

  it("アンサンブルは、モデルごとにどの計算の値かを残し、控えの目録にも載せる", async () => {
    const w = world();
    await w.run(at("18:00"));
    const runs = {
      ecmwf_ifs025_ensemble: { init: "2026-12-30T00:00:00.000Z", available: "2026-12-30T11:00:20.000Z" },
      ncep_gefs025: { init: "2026-12-30T00:00:00.000Z", available: "2026-12-30T05:44:09.000Z" },
      icon_global_eps: { init: "2026-12-30T00:00:00.000Z", available: "2026-12-30T03:49:03.000Z" },
    };
    const files = await filesOfDay(w.db, "2026-12-25");
    expect(files.filter((f) => f.runs).map((f) => [f.key, f.runs])).toEqual([["miss/ensemble/2026-12/20261225T1800.json.gz", runs]]);
  });

  it("計算の時刻の案内が読めなくても、値は残す。読めなかったモデルだけが null", async () => {
    const w = world({}, (url) => {
      if (url === ensembleRunUrl("icon_global_eps")) throw new Error("止まった");
      return url === ensembleRunUrl("ncep_gefs025") ? "<html>" : metaOf(url);
    });
    expect((await w.run(at("18:00"))).ensemble).toEqual({ ok: true, saved: 1 });
    const { runs } = w.db.raw.prepare("SELECT runs FROM miss_saved WHERE kind = 'ensemble'").get() as { runs: string };
    expect(JSON.parse(runs)).toEqual({ ecmwf_ifs025_ensemble: expect.objectContaining({ init: "2026-12-30T00:00:00.000Z" }), ncep_gefs025: null, icon_global_eps: null });
    expect(runOf('{"last_run_initialisation_time":1798588800}')).toBeNull();
  });

  it("計算の時刻は、値を頼む前に見る", async () => {
    const order: string[] = [];
    const w = world({}, (url) => (order.push("meta"), metaOf(url)));
    await saveMissMaterials(w.db, w.bucket, [KOCHI], at("18:00"), async (u, i) => (u.includes("/v1/ensemble") && order.push("values"), w.get(u, i)));
    expect(order).toEqual(["meta", "meta", "meta", "values"]);
  });

  it("値の無い返事・読めない返事は残さない", async () => {
    for (const body of ['{"hourly":{}}', "<html>"]) {
      const w = world({ model: { body } });
      expect((await w.run(at("18:00"))).model).toEqual({ ok: false, saved: 0 });
    }
    expect(missingFields(MODELS())).toEqual([]);
  });

  it("1つの種類が取れなくても、ほかは残す", async () => {
    const w = world({ model: { status: 429 }, tanki: { status: 200, body: "<html>" }, wind: { status: 404 } });
    expect(await w.run(at("18:00"))).toEqual({ model: { ok: false, saved: 0 }, ensemble: { ok: true, saved: 1 }, wind: { ok: false, saved: 0 }, tanki: { ok: false, saved: 0 }, shukan: { ok: true, saved: 1 } });
    expect(w.db.raw.prepare("SELECT kind, error FROM miss_fetch_log WHERE ok = 0 ORDER BY kind").all()).toEqual([
      { kind: "model", error: "HTTP 429" },
      { kind: "tanki", error: "PDF ではない返事です。" },
      { kind: "wind", error: "HTTP 404" },
    ]);
  });

  it("解説資料は替わったときだけ、発表ごとに別のファイルで残す", async () => {
    const w = world();
    await w.run(at("16:00"));
    w.now.tanki = { body: "%PDF-1.7 次の短期", modified: "Fri, 25 Dec 2026 18:45:00 GMT" };
    expect(await w.run(at("04:00", "2026-12-26"))).toMatchObject({ tanki: { ok: true, saved: 1 }, shukan: { ok: true, saved: 0 } });
    expect([...w.files.keys()].filter((k) => k.includes("tanki"))).toEqual(["miss/tanki/2026-12/20261225T1548.pdf", "miss/tanki/2026-12/20261226T0345.pdf"]);
    // 時刻だけ変わって中身が同じなら増えない
    w.now.tanki = { ...w.now.tanki, modified: "Fri, 25 Dec 2026 19:45:00 GMT" };
    expect((await w.run(at("05:00", "2026-12-26"))).tanki).toEqual({ ok: true, saved: 0 });
  });
});

describe("外れた理由を調べる材料：上空の風", () => {
  it("日本時間の1日に切り出す（0時から23時50分まで、値は変えない）", () => {
    const all = JSON.parse(WIND) as Record<string, unknown>;
    const day = windOfDay(all, "2026-12-24");
    const keys = Object.keys(day).sort();
    expect([keys[0], keys.at(-1), keys.length]).toEqual(["20261223150000", "20261224145000", 144]);
    expect(day["20261224030000"]).toEqual(all["20261224030000"]);
  });

  it("1時から前の日の分を残す。おとといは残っている分だけ", async () => {
    const w = world();
    await w.run(at("00:55"));
    expect(w.asked).not.toContain("wind");
    await w.run(at("01:00"));
    expect(await slots(w, "2026-12-24")).toHaveLength(144);
    expect(await slots(w, "2026-12-23")).toHaveLength(42); // 17時から
    await w.run(at("01:30"));
    expect(w.asked).not.toContain("wind");
  });

  it("前の日が途中までなら失敗と記録して取り直し、そろった記録は減った返事で上書きしない", async () => {
    const all = JSON.parse(WIND) as Record<string, unknown>;
    const cut = (f: (k: string) => boolean) => JSON.stringify(Object.fromEntries(Object.entries(all).filter(([k]) => f(k))));
    const w = world({ wind: { body: cut((k) => k < "20261224120000") } });
    expect((await w.run(at("01:00"))).wind).toEqual({ ok: false, saved: 2 });
    w.now.wind = { body: WIND };
    expect((await w.run(at("01:30"))).wind).toEqual({ ok: true, saved: 1 });
    // 次の日：24日はページから消えかけ、25日は途中まで
    w.now.wind = { body: cut((k) => k >= "20261224100000") };
    expect((await w.run(at("01:00", "2026-12-26"))).wind).toEqual({ ok: false, saved: 1 });
    expect(await slots(w, "2026-12-24")).toHaveLength(144);
    expect(w.db.raw.prepare("SELECT valid_at, n FROM miss_saved WHERE kind = 'wind' ORDER BY valid_at").all()).toEqual([
      { valid_at: "2026-12-23", n: 42 },
      { valid_at: "2026-12-24", n: 144 },
      { valid_at: "2026-12-25", n: 102 },
    ]);
  });

  // 2026-12-30 の 11:40 が気象庁のファイルにはじめから無く、12/31 の1時から一日中「143/144 回しかありません」と失敗にし、異常まで知らせた。
  it("気象庁が途中の1回を出していない日は、3時間待っても増えなければ、抜けた時刻を残して取れたとする", async () => {
    const all = JSON.parse(WIND) as Record<string, unknown>;
    const gap = "20261224024000"; // 24日 11:40
    const upTo = (last: string) => JSON.stringify(Object.fromEntries(Object.entries(all).filter(([k]) => k !== gap && k <= last)));
    const w = world({ wind: { body: upTo("20261224155000") } });
    expect((await w.run(at("01:00"))).wind).toEqual({ ok: false, saved: 2 }); // まだ後から載るかもしれない
    w.now.wind = { body: upTo("20261224180000") };
    expect((await w.run(at("03:05"))).wind).toEqual({ ok: true, saved: 0 });
    expect(await slots(w, "2026-12-24")).toHaveLength(143);
    expect(w.db.raw.prepare("SELECT ok, error FROM miss_fetch_log WHERE kind = 'wind' ORDER BY at DESC LIMIT 1").get()).toEqual({ ok: 1, error: "2026-12-24 の分で気象庁が出していない回 1：11:40" });
    await w.run(at("03:35"));
    expect(w.asked).not.toContain("wind"); // その日はもう取りに行かない
  });

  it("前の日が1回も無い返事と、その日の始まりが消えた返事は、待っても取れたとしない", async () => {
    const all = JSON.parse(WIND) as Record<string, unknown>;
    const only = (f: (k: string) => boolean) => JSON.stringify(Object.fromEntries(Object.entries(all).filter(([k]) => f(k))));
    const none = world({ wind: { body: only((k) => k < "20261223150000" || k >= "20261224150000") } });
    expect((await none.run(at("06:00"))).wind?.ok).toBe(false);
    const late = world({ wind: { body: only((k) => k >= "20261223160000") } });
    expect((await late.run(at("06:00"))).wind?.ok).toBe(false);
  });
});

describe("外れた理由を調べる材料：見張りと控え", () => {
  it("試していなければ判断しない。種類ごとの線で注意と異常を出す", async () => {
    const w = world();
    expect(await missMaterialsAt(w.db)).toEqual({});
    await w.run(at("18:00"));
    const judged = async (now: number) => {
      const j = judgeHealth((await health(w.db, now)) as unknown as HealthView, now);
      const of = (l: { key: string }[]) => l.map((f) => f.key).filter((k) => k.startsWith("missStale")).map((k) => k.slice(10));
      return { notes: of(j.notes), problems: of(j.problems) };
    };
    expect(await judged(at("23:00"))).toEqual({ notes: [], problems: [] });
    expect(await judged(at("01:00", "2026-12-26"))).toEqual({ notes: ["tanki", "shukan"], problems: [] });
    expect(await judged(at("08:00", "2026-12-26"))).toEqual({ notes: ["shukan"], problems: ["tanki"] });
    expect(await judged(at("01:00", "2026-12-27"))).toEqual({ notes: ["model", "ensemble", "wind"], problems: ["tanki", "shukan"] });
    expect(await judged(at("18:00", "2026-12-27"))).toEqual({ notes: ["model", "ensemble"], problems: ["wind", "tanki", "shukan"] });
  });

  it("一度も取れていない種類は異常", async () => {
    const w = world({ wind: { status: 500 } });
    await w.run(at("18:00"));
    const j = judgeHealth((await health(w.db, at("18:05"))) as unknown as HealthView, at("18:05"));
    expect(j.problems.map((p) => p.key)).toContain("missStale:wind");
  });

  it("R2 の量・原本の控え・週の点検に入る", async () => {
    const w = world();
    await w.run(at("18:00"));
    const total = [...w.files.values()].reduce((n, f) => n + f.length, 0);
    expect((await health(w.db, at("18:05"))).room.r2.bytes).toBe(total);
    expect((await filesOfDay(w.db, "2026-12-25")).map((f) => f.key).sort()).toEqual([...w.files.keys()].sort());
    // 控えの目録に、受け取り終えた時刻も載る。
    expect((await filesOfDay(w.db, "2026-12-25")).every((f) => /^\d{4}-.*Z$/.test(f.receivedAt ?? ""))).toBe(true);
    for (const f of [ensureAmedasSchema, ensureRadarSchema, ensureR2Schema, ensureLongRangeSchema]) await f(w.db);
    const r = await runWeeklyAudit(w.db, w.bucket, at("23:00"));
    expect(r.series.filter((s) => s.id === "miss").map((s) => [s.part, s.have, s.fresh, s.gapCount])).toEqual([["ensemble", 1, true, 0], ["model", 1, true, 0], ["shukan", 1, true, 0], ["tanki", 1, true, 0], ["wind", 2, true, 0]]);
    expect(r.r2).toMatchObject({ checked: 6, missing: [], wrongSize: [] });
  });
});
