// ひまわりの雲の画像の保存（shared/satellite.ts・worker/src/satelliteArchive.ts、2026-12-27）。
import { describe, expect, it } from "vitest";
import { judgeHealth, type HealthView } from "../shared/healthJudge";
import { SAT_TILES, satName, satProductsAt, satSlots, satTileUrl } from "../shared/satellite";
import { digestExtra } from "../worker/src/dailyDigest";
import type { Bucket } from "../worker/src/r2Archive";
import { SAT_PER_RUN, SAT_REACH_MS, satelliteGaps, satelliteLateAt, saveSatellite } from "../worker/src/satelliteArchive";
import { runWeeklyAudit } from "../worker/src/weeklyAudit";
// @ts-expect-error 型の無い .mjs
import { timeOfKey } from "../scripts/archive.mjs";
import { d1 } from "./d1";

const J = (t: string) => Date.parse(`${t}:00+09:00`);
const MIN = 60_000;
const H = 60 * MIN;
const JPEG = new Uint8Array(200).fill(1);
JPEG.set([0xff, 0xd8]);

/** 気象庁の代わり。reply が null なら画像を返す。 */
function world(reply: (url: string) => Response | null = () => null) {
  const db = d1();
  const files = new Map<string, Uint8Array>();
  const asked: string[] = [];
  const w = { reply };
  const bucket: Bucket = { put: async (k, v) => files.set(k, new Uint8Array(v as Uint8Array<ArrayBuffer>)), get: async () => null };
  const get = async (url: string) => (asked.push(url), w.reply(url) ?? new Response(JPEG));
  return { db, files, asked, w, run: (now: number, limit?: number) => ((asked.length = 0), saveSatellite(db, bucket, now, get, limit)) };
}
/** 4日分を1回で全部そろえる。 */
const fill = async (w: ReturnType<typeof world>, now: number) => w.run(now, 1e6);

describe("残す時刻と範囲", () => {
  it("昼と日の出入りの前後1時間は30分ごとに両方、夜は毎正時に赤外だけ", () => {
    // 12/27 の高知：日の出 7:08 ごろ、日の入り 17:02 ごろ
    expect(satProductsAt(J("2026-12-27T06:00"))).toEqual(["ir"]);
    expect(satProductsAt(J("2026-12-27T06:30"))).toEqual(["ir", "color"]);
    expect(satProductsAt(J("2026-12-27T12:00"))).toEqual(["ir", "color"]);
    expect(satProductsAt(J("2026-12-27T18:00"))).toEqual(["ir", "color"]);
    expect(satProductsAt(J("2026-12-27T18:30"))).toEqual([]);
    expect(satProductsAt(J("2026-12-28T00:00"))).toEqual(["ir"]);
    // 夏至のころは、朝4時から夜8時まで
    expect(satProductsAt(J("2026-06-21T04:00"))).toEqual(["ir", "color"]);
    expect(satProductsAt(J("2026-06-21T20:00"))).toEqual(["ir", "color"]);
    expect(satProductsAt(J("2026-06-21T20:30"))).toEqual([]);
  });

  it("6枚は高知を含み、名前は撮影の時刻（UTC）", () => {
    expect(SAT_TILES).toHaveLength(6);
    expect(SAT_TILES).toContainEqual({ z: 6, x: 55, y: 25 });
    expect(satTileUrl(J("2026-12-27T12:00"), "color", 6, 55, 25)).toBe("https://www.jma.go.jp/bosai/himawari/data/satimg/20261227030000/jp/20261227030000/REP/ETC/6/55/25.jpg");
  });
});

describe("保存", () => {
  it("新しい時刻から、1回に12枚まで。置き場所と撮影の時刻を残し、そろえば次は尋ねない", async () => {
    const w = world();
    const now = J("2026-12-27T12:10");
    // 間もなく消える時刻が先なので、まずそこを埋めておく
    await fill(w, now - 30 * MIN);
    w.files.clear();
    expect(await w.run(now)).toEqual({ saved: 12, waiting: 0, ok: true });
    expect([...w.files.keys()]).toContain("satellite/color/2026-12/20261227030000/6/55/25.jpg");
    expect(w.db.raw.prepare("SELECT valid_at, bytes FROM satellite_saved WHERE key = ?").get("satellite/color/2026-12/20261227030000/6/55/25.jpg")).toEqual({ valid_at: "2026-12-27T12:00:00+09:00", bytes: 200 });
    expect(timeOfKey("satellite/color/2026-12/20261227030000/6/55/25.jpg")).toBe("2026-12-27T12:00");
    expect(await w.run(now + 5 * MIN)).toBeNull();
    expect(w.asked).toEqual([]);
  });

  it("撮影から10分たつまでは取りに行かない", async () => {
    const w = world();
    await fill(w, J("2026-12-27T11:45"));
    expect(await w.run(J("2026-12-27T12:05"))).toBeNull();
    expect((await w.run(J("2026-12-27T12:10")))?.saved).toBe(12);
  });

  it("止まっていた間の分は、4日前まで、間もなく消える古い時刻から埋める", async () => {
    const w = world();
    const now = J("2026-12-27T12:10");
    const first = satSlots(now - SAT_REACH_MS, now)[0];
    expect((await w.run(now))?.saved).toBe(SAT_PER_RUN);
    expect(w.asked[0]).toContain(satName(first.ms));
    let runs = 1;
    while (await w.run(now + runs * 1000)) runs++;
    const full = satSlots(now - SAT_REACH_MS, now - 10 * MIN);
    expect(w.files.size).toBe(full.length * 6);
    expect(runs).toBe(Math.ceil((full.length * 6) / SAT_PER_RUN));
  });
});

describe("取れなかった回", () => {
  const now = J("2026-12-27T12:10");
  const noon = "20261227030000";

  it("画像が無い時刻は1回だけ尋ねて記録し、間をあけて試し直す。取れたら取り戻した印を付ける", async () => {
    const w = world();
    await fill(w, now - 30 * MIN);
    w.w.reply = (u) => (u.includes(noon) && u.includes("B13") ? new Response("", { status: 404 }) : null);
    expect(await w.run(now)).toEqual({ saved: 6, waiting: 6, ok: false });
    expect(w.asked.filter((u) => u.includes("B13"))).toHaveLength(1);
    const row = () => w.db.raw.prepare("SELECT product, valid_at, tries, error, recovered_at FROM satellite_missed").all();
    expect(row()).toEqual([{ product: "ir", valid_at: "2026-12-27T12:00:00+09:00", tries: 1, error: "54/25: 画像が無い（HTTP 404）", recovered_at: null }]);
    expect(await w.run(now + 15 * MIN)).toBeNull();
    // 2回目のあとは、1時間あける
    await fill(w, now + 30 * MIN);
    expect(row()).toMatchObject([{ tries: 2 }]);
    w.w.reply = () => null;
    await fill(w, now + 65 * MIN);
    expect(row()).toMatchObject([{ tries: 2, recovered_at: null }]);
    await fill(w, now + 90 * MIN);
    expect(row()).toMatchObject([{ tries: 2, recovered_at: new Date(now + 90 * MIN).toISOString() }]);
  });

  it("途中の1枚で止まったら、取れた分は残し、次は足りない枚だけを尋ねる", async () => {
    const w = world();
    await fill(w, now - 30 * MIN);
    w.w.reply = (u) => (u.endsWith("56/25.jpg") && u.includes("B13") ? new Response("<html>", { status: 200 }) : null);
    await w.run(now);
    expect(w.db.raw.prepare("SELECT error FROM satellite_missed").get()).toEqual({ error: "56/25: JPEG ではない返事" });
    w.w.reply = () => null;
    await fill(w, now + 30 * MIN);
    expect(w.asked.filter((u) => u.includes(noon))).toHaveLength(4);
    expect(w.db.raw.prepare("SELECT COUNT(*) AS n FROM satellite_saved WHERE product = 'ir' AND valid_at = '2026-12-27T12:00:00+09:00'").get()).toEqual({ n: 6 });
  });
});

describe("見張り", () => {
  const base: HealthView = {
    state: { forecastLastOk: null, typhoonLastOk: null, openAlerts: [], accountErrorsLastDay: [] },
    room: { d1Size: null, d1WritesMonth: { percent: 1 }, r2: { percentOfFree: 1 }, cron: { runsLastDay: 288, stages: [] } },
    waste: { unparsed: 0, parseFailed: 0, fetchFailuresLastDay: 0 },
  };
  const keys = async (w: ReturnType<typeof world>, now: number) => {
    const j = judgeHealth({ ...base, state: { ...base.state, ...(await satelliteLateAt(w.db, now)) } }, now);
    const of = (l: { key: string }[]) => l.map((f) => f.key).filter((k) => k.startsWith("satelliteStale"));
    return { problems: of(j.problems), notes: of(j.notes) };
  };

  it("始める前は判断しない。動いていれば黙り、夜に色つきが無いのも遅れと数えない", async () => {
    const w = world();
    expect(await satelliteLateAt(w.db, J("2026-12-27T12:10"))).toEqual({});
    await fill(w, J("2026-12-27T23:10"));
    expect(await satelliteLateAt(w.db, J("2026-12-28T05:00"))).toEqual({ satelliteLateAt: { ir: "2026-12-28T00:00:00+09:00", color: null } });
    await fill(w, J("2026-12-28T04:15"));
    expect(await keys(w, J("2026-12-28T05:00"))).toEqual({ problems: [], notes: [] });
  });

  it("止まると3時間で注意、1日で異常。片方の種類だけ止まっても分かる", async () => {
    const w = world();
    await fill(w, J("2026-12-27T12:10"));
    expect(await keys(w, J("2026-12-27T15:00"))).toEqual({ problems: [], notes: [] });
    expect(await keys(w, J("2026-12-27T16:00"))).toEqual({ problems: [], notes: ["satelliteStale:ir", "satelliteStale:color"] });
    expect((await keys(w, J("2026-12-28T13:00"))).problems).toEqual(["satelliteStale:ir", "satelliteStale:color"]);
    w.w.reply = (u) => (u.includes("REP") ? new Response("", { status: 404 }) : null);
    await fill(w, J("2026-12-28T13:10"));
    expect(await keys(w, J("2026-12-28T13:15"))).toEqual({ problems: ["satelliteStale:color"], notes: [] });
  });

  it("貯め始めに古い分から埋めている間は、遅れと数えない", async () => {
    const w = world();
    await w.run(J("2026-12-27T12:10"));
    expect(await satelliteLateAt(w.db, J("2026-12-27T12:15"))).toEqual({ satelliteLateAt: { ir: null, color: null } });
  });

  it("最初から1枚も取れなければ、試し始めてから数えて知らせる", async () => {
    const w = world(() => new Response("", { status: 404 }));
    await w.run(J("2026-12-27T12:10"));
    expect((await keys(w, J("2026-12-27T16:00"))).notes).toEqual(["satelliteStale:ir", "satelliteStale:color"]);
  });

  it("毎朝の点検に、欠けた時刻が種類ごとに出る", async () => {
    const w = world((u) => (u.includes("20261226150000") ? new Response("", { status: 404 }) : null));
    const now = J("2026-12-27T07:10");
    await fill(w, now);
    expect(await satelliteGaps(w.db, now)).toMatchObject([{ name: "赤外", missing: ["2026-12-27T00:00:00+09:00"] }, { name: "色つき", missing: [] }]);
    const lines = (await digestExtra(w.db, now)).filter((l) => l.includes("ひまわり"));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/（赤外）の保存：(\d+)時刻中\d+時刻（欠けた時刻：0:00。4日ほどは自動で取り直す）/);
    expect(lines[1]).toContain("（欠けなし）");
  });

  it("週の点検は、夜の間隔を抜けと数えず、本当の抜けだけを数える", async () => {
    const w = world((u) => (u.includes("20261226030000") ? new Response("", { status: 404 }) : null));
    const now = J("2026-12-27T12:10");
    await fill(w, now);
    const r = await runWeeklyAudit(w.db, { put: async () => {}, get: async () => ({ arrayBuffer: async () => JPEG.slice().buffer }) } as Bucket, now + H / 6);
    expect(r.series.filter((s) => s.id.startsWith("satellite")).map((s) => [s.id, s.missing])).toEqual([["satellite-ir", 1], ["satellite-color", 1]]);
  });
});
