// 毎日の採点表と段2が読む「1日分の材料」（scripts/ensemble-day.mjs・scripts/score.mjs、research/ensemble-miss/kimekata.md・saiten.md）。
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { crps, hoursOf, maxesOf, meanSpread, MODELS, pickReply, quantile, scoreOf, sideOf, spread } from "../scripts/ensemble-day.mjs";
// @ts-expect-error 型の無い .mjs
import { actualMax, CLOSED_FROM, COLUMNS, fill, officialMax, rowsOf, run } from "../scripts/score.mjs";
import { ENSEMBLE_MODELS } from "../worker/src/missMaterials";

const DAY = "2027-01-04";
type Body = { utc_offset_seconds: number; hourly_units: Record<string, string>; hourly: Record<string, (number | null | string)[]> };
/** 1/3 0時から3日分。1本ずつの値は、対象日の13時だけ 10＋（本の番号）÷10、ほかは5℃。 */
function body(change: (b: Body) => void = () => {}): Body {
  const time = ["2027-01-03", "2027-01-04", "2027-01-05"].flatMap((d) => Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, "0")}:00`));
  const b: Body = { utc_offset_seconds: 32400, hourly_units: {}, hourly: { time } };
  for (const [m, n] of Object.entries(ENSEMBLE_MODELS))
    for (let i = 0; i < n; i++) {
      const k = i ? `temperature_2m_member${String(i).padStart(2, "0")}_${m}` : `temperature_2m_${m}`;
      b.hourly_units[k] = "°C";
      b.hourly[k] = time.map((t) => (t === `${DAY}T13:00` ? 10 + i / 10 : 5));
    }
  change(b);
  return b;
}
const LAST = "temperature_2m_member39_icon_global_eps";
const at = (b: Body, t: string) => b.hourly.time.indexOf(t);
const reply = (hh: string, receivedAt: string | null, b = body(), sha256 = hh) => ({ at: `2027-01-03T${hh}`, receivedAt, sha256, body: b });

describe("1本ずつの最高", () => {
  it("モデルと本数は、保存する側（missMaterials）と同じ", () => expect(MODELS).toEqual(ENSEMBLE_MODELS));
  it("対象は1〜24時。0時は入れず、次の日の0時は入れる", () => {
    expect(hoursOf(DAY)).toHaveLength(24);
    const b = body((x) => { x.hourly[LAST][at(x, `${DAY}T00:00`)] = 30; x.hourly.temperature_2m_ncep_gefs025[at(x, "2027-01-05T00:00")] = 20; });
    const { maxes } = maxesOf(b, DAY);
    expect(maxes.icon_global_eps[39]).toBeCloseTo(13.9);
    expect(maxes.ncep_gefs025[0]).toBe(20);
  });
  it.each([
    ["1本の1時刻だけの欠け", (b: Body) => { b.hourly[LAST][at(b, `${DAY}T05:00`)] = null; }],
    ["24時の値の欠け", (b: Body) => { b.hourly[LAST][at(b, "2027-01-05T00:00")] = null; }],
    ["1本が丸ごと無い", (b: Body) => { delete b.hourly[LAST]; }],
    ["単位がちがう", (b: Body) => { b.hourly_units[LAST] = "°F"; }],
    ["時刻が飛ぶ", (b: Body) => { b.hourly.time[at(b, `${DAY}T05:00`)] = `${DAY}T05:30`; }],
    ["日本時間でない", (b: Body) => { b.utc_offset_seconds = 0; }],
  ])("%s なら、使わない", (_, change) => {
    const r = maxesOf(body(change), DAY);
    expect(r.maxes).toBeUndefined();
    expect(r.missing).toBeTruthy();
  });
});

describe("使う返事", () => {
  const broken = body((b) => { b.hourly[LAST][at(b, `${DAY}T05:00`)] = null; });
  it("19時ちょうどは使い、19時1秒は使わない（12時へ下がる）", () => {
    const noon = reply("12:00", "2027-01-03T03:00:08Z");
    expect(pickReply([noon, reply("18:00", "2027-01-03T10:00:00Z")], DAY, 1).slot).toBe("18時");
    expect(pickReply([noon, reply("18:00", "2027-01-03T10:00:01Z")], DAY, 1).slot).toBe("12時");
  });
  it("18時の回が欠けていたら、値を継ぎ足さず、12時の回を使う", () => {
    const p = pickReply([reply("12:00", "2027-01-03T03:00:08Z"), reply("18:00", "2027-01-03T09:00:08Z", broken)], DAY, 1);
    expect(p.reply.sha256).toBe("12:00");
  });
  it("18時の回が2つあれば、そろった物のうち新しい方", () => {
    const rs = [reply("18:00", "2027-01-03T09:00:08Z"), reply("18:05", "2027-01-03T09:05:08Z"), reply("18:10", "2027-01-03T09:10:08Z", broken)];
    expect(pickReply(rs, DAY, 1).reply.sha256).toBe("18:05");
  });
  it("受け取った時刻の無い物・前の日の回・6時の回は使わず、わけを言う", () => {
    const p = pickReply([reply("18:00", null), reply("06:00", "2027-01-02T21:00:08Z")], DAY, 1);
    expect(p.reply).toBeUndefined();
    expect(p.why).toContain("受け取った時刻の記録が無い");
    expect(pickReply([reply("18:00", "2027-01-03T09:00:08Z")], DAY, 3).why).toContain("18時の回が無い");
  });
});

describe("採点の計算", () => {
  it("手で数えた値と合う", () => {
    expect(quantile([1, 2, 3, 4, 5], 0.1)).toBeCloseTo(1.4);
    expect(spread([1, 3])).toBe(1);
    expect(crps([1, 3], 2)).toBeCloseTo(0.5); // 外れの平均1 − 離れの平均1の半分
    expect(crps([4], 6)).toBe(2); // 1本なら、外れそのもの
    expect([sideOf(1, 2, 0.9), sideOf(1, 2, 1), sideOf(1, 2, 2.1)]).toEqual(["下", "中", "上"]);
    const s = scoreOf([1, 2, 3, 4, 5], 6);
    expect([s.center, s.miss]).toEqual([3, -3]);
    expect(s.bands.map((b: { side: string }) => b.side)).toEqual(["上", "上", "上"]);
    expect(meanSpread({ ecmwf_ifs025_ensemble: [1, 3], ncep_gefs025: [1, 5], icon_global_eps: [2, 2] })).toBeCloseTo(1);
  });
});

const entry = (over = {}) => ({ element: "temp_max", place: "74182", jmaType: "日中の最高気温", validFrom: `${DAY}T09:00:00+09:00`, value: "12", lower: null, upper: null, ...over });
const issue = (at: string, entries = [entry()], kind = "VPFD51", infoType = "発表") => ({ kind, at, sha256: at, issue: { infoType, entries } });

describe("気象庁の予報と実際", () => {
  it("18:55 までに届いた最新だけ。ほかの地点・今日の値は取らない", () => {
    const rs = [issue("2027-01-03T16:35"), issue("2027-01-03T10:35", [entry({ value: "9" })]), issue("2027-01-03T18:56", [entry({ value: "20" })])];
    expect(officialMax(rs, DAY, 1)).toMatchObject({ value: 12, at: "2027-01-03T16:35" });
    expect(officialMax([issue("2027-01-03T16:35", [entry({ place: "74372" }), entry({ validFrom: "2027-01-03T09:00:00+09:00" })])], DAY, 1).why).toBeTruthy();
    expect(officialMax([issue("2027-01-03T10:35"), issue("2027-01-03T16:35", [], "VPFD51", "取消")], DAY, 1).why).toBe("取消の発表");
  });
  it("3日前は週間予報から。1日前の電文は使わない", () => {
    const week = issue("2027-01-01T16:40", [entry({ jmaType: "最高気温", validFrom: `${DAY}T00:00:00+09:00`, value: "10", lower: 8, upper: 12 })], "VPFW50");
    expect(officialMax([week, issue("2027-01-01T16:41")], DAY, 3)).toMatchObject({ value: 10, lower: 8, upper: 12 });
  });
  it("実際は23:50の値。無い・品質の印があるときは使わない", () => {
    expect(actualMax({ "20270104235000": { maxTemp: [13.7, 0] } }, DAY)).toEqual({ value: 13.7 });
    expect(actualMax({ "20270104205000": { maxTemp: [13.7, 0] } }, DAY).why).toBe("まだ無い");
    expect(actualMax({ "20270104235000": { maxTemp: [13.7, 1] } }, DAY).why).toBe("品質の印");
  });
});

describe("採点表", () => {
  const got = (day: string, actual: object = { value: 11 }) => ({ day, issues: [issue("2027-01-03T16:35")], replies: [reply("18:00", "2027-01-03T09:00:08Z")], actual });
  it("1日15行。欠けた予報は、わけを書いて残す", () => {
    const rows = rowsOf(got(DAY));
    expect(rows).toHaveLength(15);
    expect(rows[0]).toMatchObject({ source: "気象庁", status: "ok", center: "12", miss: "1" });
    expect(rows[1]).toMatchObject({ source: "ecmwf_ifs025_ensemble", status: "ok", n: 51, center: "12.5", miss: "1.5", side80: "中" });
    expect(rows[5]).toMatchObject({ lead: 3, status: "発表が無い", center: "" });
    expect(rows.every((r: { status: string }) => r.status)).toBe(true);
  });
  it("実際に品質の印がある日は、点を付けない", () => {
    const rows = rowsOf(got(DAY, { why: "品質の印" }));
    expect(rows.slice(0, 4).map((r: { status: string; miss: string; crps: string }) => [r.status, r.miss, r.crps])).toEqual(Array(4).fill(["実際：品質の印", "", ""]));
  });
  it("2027-06-16 からは、どの入口からも点を出さない", async () => {
    expect(CLOSED_FROM).toBe("2027-06-16");
    expect(() => rowsOf(got("2027-06-16"))).toThrow("出さない約束");
    let asked = 0;
    await expect(run(["2028-01-01"], { read: async () => asked++ })).rejects.toThrow("出さない約束");
    expect(asked).toBe(0);
    const days: string[] = [];
    await fill(mkdtempSync(join(tmpdir(), "score-")), { read: async (d: string) => (days.push(d), got(d)), now: Date.parse("2028-01-01T00:00:00Z"), log: () => {} });
    expect(days.at(-1)).toBe("2027-06-15");
  });
  it("前の行を書き換えず、まだ無い日だけを足す。観測が無ければ、そこで止まる", async () => {
    const out = mkdtempSync(join(tmpdir(), "score-"));
    const now = Date.parse("2026-12-31T22:00:00Z"); // 1/1 7時
    const read = async (d: string) => got(d, d === "2026-12-31" ? { why: "まだ無い" } : { value: 11 });
    expect(await fill(out, { read, now, log: () => {} })).toEqual(["2026-12-29", "2026-12-30"]);
    const path = join(out, "2026-12.csv");
    const first = readFileSync(path, "utf8");
    expect(await fill(out, { read, now, log: () => {} })).toEqual([]);
    expect(readFileSync(path, "utf8")).toBe(first);
    expect(await fill(out, { read, now: now + 3 * 864e5, log: () => {} })).toContain("2026-12-31"); // 3日たったら、わけを書いて進む
    expect(readFileSync(path, "utf8").startsWith(first)).toBe(true);
    expect(readFileSync(path, "utf8")).toContain("実際：まだ無い");
  });
  it("列がちがう表には足さない", async () => {
    const out = mkdtempSync(join(tmpdir(), "score-"));
    writeFileSync(join(out, "2026-12.csv"), "day,lead\n");
    await expect(fill(out, { read: async (d: string) => got(d), now: Date.parse("2026-12-31T22:00:00Z"), log: () => {} })).rejects.toThrow("列がちがう");
    expect(COLUMNS[0]).toBe("day");
  });
});
