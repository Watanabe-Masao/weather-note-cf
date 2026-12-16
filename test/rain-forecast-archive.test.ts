// 今後の雨の予測の保存（worker/src/rainForecastArchive.ts、12/17 案 A）：毎正時の発表・高知のタイル 1 枚・1〜15 時間先を、
// 古い発表から 1 回 8 枚まで。同じ枚は 1 回だけ。2027-03 末の発表まで。D1 の代わりと Map の入れ物で。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { rainForecastKey, rainForecastPicks, rainForecastTile, saveRainForecast } from "../worker/src/rainForecastArchive";
import { d1 } from "./d1";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, ...new Array(80).fill(1)]);
function bucket() {
  const files = new Map<string, Uint8Array>();
  return { files, async put(key: string, value: ArrayBuffer | Uint8Array) { files.set(key, new Uint8Array(value as ArrayBuffer)); }, async get() { return null; } };
}
/** UTC の yyyyMMddHH0000 から h 時間あと。 */
const plus = (t: string, h: number) => {
  const d = new Date(Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8), +t.slice(8, 10), +t.slice(10, 12)) + h * 3_600_000);
  return d.toISOString().replace(/[-:T]/g, "").slice(0, 12) + "00";
};
/** 一覧：解析（basetime=validtime）と、発表ごとの 1〜15 時間先、それに毎正時でない発表と 30 分先の値（どれも残さない）。 */
function list(bases: string[]) {
  return JSON.stringify([
    ...bases.map((b) => ({ basetime: b, validtime: b, member: "none", elements: ["rasrf"] })),
    ...bases.flatMap((b) => Array.from({ length: 15 }, (_, i) => ({ basetime: b, validtime: plus(b, i + 1), member: "none", elements: ["rasrf"] }))),
    { basetime: "20261216231000", validtime: "20261217001000", member: "none", elements: ["rasrf"] },
    { basetime: bases[0], validtime: plus(bases[0], 0.5), member: "none", elements: ["rasrf"] },
  ]);
}
function fetcher(body: string, fail = new Set<string>()) {
  const seen: string[] = [];
  const get = async (url: string) => {
    seen.push(url);
    if (url.endsWith("rasrf/targetTimes.json")) return { ok: true, status: 200, text: async () => body, arrayBuffer: async () => new ArrayBuffer(0) };
    if ([...fail].some((f) => url.includes(f))) return { ok: false, status: 503, text: async () => "", arrayBuffer: async () => new ArrayBuffer(0) };
    return { ok: true, status: 200, text: async () => "", arrayBuffer: async () => PNG.buffer.slice(0) as ArrayBuffer };
  };
  return { get, seen };
}
const NOW = Date.parse("2026-12-17T09:05:00+09:00");

describe("今後の雨の予測の保存：残すもの", () => {
  it("毎正時の発表の 1〜15 時間先だけ（解析・毎正時でない発表・30 分先は残さない）。古い発表から、先の時刻の順", () => {
    const p = rainForecastPicks(JSON.parse(list(["20261216230000", "20261216220000"])));
    expect([p.length, `${p[0].base}+${p[0].lead}`, `${p[14].base}+${p[14].lead}`, `${p[15].base}+${p[15].lead}`]).toEqual([30, "20261216220000+1", "20261216220000+15", "20261216230000+1"]);
  });
  it("高知のタイル 1 枚（段階 8 の 222/102）。鍵は発表の JST の月の下に、発表・member・先の時刻", () => {
    expect(rainForecastTile()).toEqual({ z: 8, x: 222, y: 102 });
    expect(rainForecastKey("20261216150000", "none", "20261216160000", 8, 222, 102)).toBe("radar-fc/rasrf/2026-12/20261216150000/none/20261216160000/8/222/102.png");
  });
  it("2027-03 末の発表まで（4/1 0 時 JST の発表からは残さない）", () => {
    expect(rainForecastPicks(JSON.parse(list(["20270331140000", "20270331150000"]))).map((x) => x.base).filter((b, i, a) => a.indexOf(b) === i)).toEqual(["20270331140000"]);
  });
});

describe("今後の雨の予測の保存：取り方", () => {
  it("1 回 8 枚まで、古い発表から。同じ枚は 2 回取らない。2 回目で残りの 7 枚", async () => {
    const db = d1();
    const b = bucket();
    const f = fetcher(list(["20261216230000"]));
    expect(await saveRainForecast(db, b, NOW, f.get)).toEqual({ saved: 8, waiting: 7, ok: true });
    expect(await saveRainForecast(db, b, NOW + 1_800_000, f.get)).toEqual({ saved: 7, waiting: 0, ok: true });
    expect(await saveRainForecast(db, b, NOW + 3_600_000, f.get)).toEqual({ saved: 0, waiting: 0, ok: true });
    expect(b.files.size).toBe(15);
    const rows = db.raw.prepare("SELECT base_at, valid_at, lead_h FROM rain_forecast_saved ORDER BY lead_h").all() as { base_at: string; valid_at: string; lead_h: number }[];
    expect([rows[0].base_at, rows[0].valid_at, rows[14].lead_h].join("｜")).toBe("2026-12-17T08:00:00+09:00｜2026-12-17T09:00:00+09:00｜15");
  });
  it("取れなかった枚は記録に失敗を残し、次の起動で取る", async () => {
    const db = d1();
    const b = bucket();
    expect(await saveRainForecast(db, b, NOW, fetcher(list(["20261216230000"]), new Set(["/20261217000000/"])).get)).toEqual({ saved: 7, waiting: 8, ok: false });
    const log = db.raw.prepare("SELECT ok, error FROM rain_forecast_fetch_log").get() as { ok: number; error: string };
    expect(`${log.ok} ${log.error}`).toBe("0 rasrf 20261216230000→20261217000000: HTTP 503");
    expect(await saveRainForecast(db, b, NOW + 1_800_000, fetcher(list(["20261216230000"])).get)).toEqual({ saved: 8, waiting: 0, ok: true });
  });
  it("2027-03 末の発表の 15 時間先を過ぎたら、一覧も取りに行かない", async () => {
    const f = fetcher(list(["20261216230000"]));
    expect(await saveRainForecast(d1(), bucket(), Date.parse("2027-04-01T16:00:00+09:00"), f.get)).toEqual({ saved: 0, waiting: 0, ok: true });
    expect(f.seen).toEqual([]);
  });
});
