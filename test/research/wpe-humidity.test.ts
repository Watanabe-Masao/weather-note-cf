// 湿度の急変 S2-0（wpe-38）：S1（research/wpe-humidity/S1_意味の定義（案）.md、#807 承認）の反証試験 H-T01〜T15。
// 人工データだけ。観測データは使わない。
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { openAccess } from "../../research/wpe-common/access";
import { baseKey, buildM, DAILY, delta, rowsWithColumns, TableFormatError, esat, type Obs, obsSeries, planYear, rhOf, typeOfDays, vaporPressure, judgePair, type HumDef } from "../../research/wpe-humidity/lib";

const ROOT = join(__dirname, "..", "..");
const access = () => openAccess({ repo: ROOT, study: "research/wpe-humidity/study.json", stage: "S2" });

/** 1日 24 時刻の観測（値は配列、足りなければ null）。 */
const day = (date: string, rh: (number | null)[], temp: (number | null)[] = []): Obs[] =>
  Array.from({ length: 24 }, (_, i) => ({ date, n: i + 1, rh: rh[i] ?? null, temp: temp[i] ?? null }));
const flat = (rh: number) => Array.from({ length: 24 }, () => rh);
const down = (w: number, thr: number): HumDef => ({ kind: "A", dir: "down", w, thr });
const up = (w: number, thr: number): HumDef => ({ kind: "A", dir: "up", w, thr });
const Ddown = (w: number, thr: number): HumDef => ({ kind: "D", dir: "down", w, thr });
const Dup = (w: number, thr: number): HumDef => ({ kind: "D", dir: "up", w, thr });
const o = (date: string, n: number, rh: number | null, temp: number | null = null): Obs => ({ date, n, rh, temp });

describe("実際の変化（A）", () => {
  it("80% → 60% は −20 ポイント（H-T01）", () => {
    expect(delta(o("2020-01-01", 1, 80), o("2020-01-01", 2, 60))).toBe(-20);
  });
  it("A↓・A↑ は閾値ちょうどで成り立つ（H-T02）", () => {
    expect(judgePair(down(1, 20), o("d", 1, 80), o("d", 2, 60))).toBe(true);
    expect(judgePair(down(1, 20), o("d", 1, 80), o("d", 2, 61))).toBe(false);
    expect(judgePair(up(1, 20), o("d", 1, 60), o("d", 2, 80))).toBe(true);
    expect(judgePair(up(1, 20), o("d", 1, 60), o("d", 2, 79))).toBe(false);
  });
});

describe("いつもからのずれ（D）と3値の順（HS1-14）", () => {
  it("いつも +8・実際 −1 → ずれ −9 で D↓ が成り立つ（H-T03）", () => {
    expect(judgePair(Ddown(1, 8), o("d", 1, 70), o("d", 2, 69), 8)).toBe(true);
    expect(judgePair(Ddown(1, 10), o("d", 1, 70), o("d", 2, 69), 8)).toBe(false);
  });
  it("ずれが大きくても、実際の向きが逆なら成り立たない（H-T04）", () => {
    expect(judgePair(Ddown(1, 8), o("d", 1, 70), o("d", 2, 72), 20)).toBe(false); // ずれ −18 でも上がっている
    expect(judgePair(Dup(1, 8), o("d", 1, 70), o("d", 2, 68), -20)).toBe(false);
  });
  it("実際の変化が 0 なら D↑・D↓ とも成り立たない（H-T05）", () => {
    expect(judgePair(Ddown(1, 4), o("d", 1, 70), o("d", 2, 70), 10)).toBe(false);
    expect(judgePair(Dup(1, 4), o("d", 1, 70), o("d", 2, 70), -10)).toBe(false);
  });
  it("いつもの値が無くても、向きが逆なら成り立たない。向きが合えば判定できない（H-T06）", () => {
    expect(judgePair(Ddown(1, 8), o("d", 1, 70), o("d", 2, 75), null)).toBe(false);
    expect(judgePair(Ddown(1, 8), o("d", 1, 70), o("d", 2, 60), null)).toBe(null);
    expect(judgePair(Ddown(1, 8), o("d", 1, null), o("d", 2, 60), 5)).toBe(null); // 観測が無い
  });
});

describe("いつもの変化 M（K9・HS1-15・HS1F-02）", () => {
  // 同じ月・同じ時刻の組を k 日ぶん作る（毎日 1→2 時に −2）。
  const days = (k: number) => Array.from({ length: k }, (_, i) => day(`2016-03-${String(i + 1).padStart(2, "0")}`, [70, 68, ...flat(68).slice(2)])).flat();
  it("標本 29 個は null、30 個で値（H-T07）", () => {
    const m29 = buildM(days(29), [1], () => true);
    const m30 = buildM(days(30), [1], () => true);
    expect(m29.table.get(baseKey("2016-03-01", 2, 1))).toBe(null);
    expect(m30.table.get(baseKey("2016-03-01", 2, 1))).toBe(-2);
    expect(m30.counts.get(baseKey("2016-03-01", 2, 1))).toBe(30);
  });
  it("比べるまとまりの値を M に混ぜない：両端ともまとまりの外の組だけ（H-T14）", () => {
    const obs = [...day("2016-01-01", flat(70)), ...day("2016-01-02", [50, ...flat(70).slice(1)])];
    const block = new Set(["2016-01-02"]);
    const m = buildM(obs, [1], (d) => !block.has(d));
    // 数えるのは 2016-01-01 の中の 23 組（2〜24時に終わる組）だけ。
    // 01-01 24時 → 01-02 1時（終わりがまとまりの中）と、01-02 の中の組（始まりもまとまりの中）は数えない。
    expect(m.counts.get(baseKey("2016-01-02", 1, 1)) ?? 0).toBe(0);
    expect([...m.counts.values()].reduce((x, y) => x + y, 0)).toBe(23);
    // 始まりだけがまとまりの中の組（01-01 24時 → 01-02 1時）も数えない
    const m2 = buildM(obs, [1], (d) => d !== "2016-01-01");
    expect(m2.counts.get(baseKey("2016-01-02", 1, 1)) ?? 0).toBe(0);
    expect([...m2.counts.values()].reduce((x, y) => x + y, 0)).toBe(23);
  });
  it("かぎは終わりの日の月と時刻（月末の 24 時はその月、翌月 1 時は翌月。気温と同じ：HS1F-02）", () => {
    expect(baseKey("2016-01-31", 24, 1)).toBe("01-24-1");
    expect(baseKey("2016-02-01", 1, 1)).toBe("02-1-1");
  });
});

describe("代表の組（HS1-02・HS1F-01）", () => {
  it("A の最大の組と D の最大のずれの組が違うとき、D の4つの値は同じ組のもの。D の代表は向きの条件を満たす組だけ（H-T08）", () => {
    // 2時間幅。10→12時に −15（いつも −12）、14→16時に −8（いつも +4）、18→20時は +2（いつも +20：ずれ −18 だが上がっている）
    const rh: number[] = flat(70);
    rh[9] = 80; rh[10] = 75; rh[11] = 65; // 10時 80 → 12時 65：−15
    rh[13] = 70; rh[14] = 66; rh[15] = 62; // 14時 70 → 16時 62：−8
    rh[17] = 60; rh[18] = 61; rh[19] = 62; // 18時 60 → 20時 62：+2
    const obs = day("2020-06-01", rh);
    const M = new Map<string, number | null>();
    for (let n = 1; n <= 24; n++) M.set(baseKey("2020-06-01", n, 2), 0);
    M.set(baseKey("2020-06-01", 12, 2), -12);
    M.set(baseKey("2020-06-01", 16, 2), 4);
    M.set(baseKey("2020-06-01", 20, 2), 20);
    const a = typeOfDays(obs, down(2, 10), M).get("2020-06-01")!;
    expect(a.tri).toBe(true);
    expect(a.repA).toMatchObject({ start: { date: "2020-06-01", n: 10 }, end: { date: "2020-06-01", n: 12 }, delta: -15 });
    const d = typeOfDays(obs, Ddown(2, 10), M).get("2020-06-01")!;
    expect(d.tri).toBe(true);
    expect(d.repD).toEqual({ start: { date: "2020-06-01", n: 14 }, end: { date: "2020-06-01", n: 16 }, delta: -8, m: 4, dev: -12 });
  });
  it("同じ値の組がいくつもあれば、いちばん早く終わる組", () => {
    const rh = flat(70);
    rh[2] = 60; rh[6] = 60; // 2→3時 と 6→7時 がどちらも −10
    rh[3] = 70; rh[7] = 70;
    const r = typeOfDays(day("2020-06-02", rh), down(1, 5)).get("2020-06-02")!;
    expect(r.repA?.end.n).toBe(3);
  });
});

describe("観測の読み方（K7・範囲）", () => {
  it("準正常・資料不足・疑問値・×・/// は使わない（H-T09）", () => {
    expect(rhOf("80")).toBe(80);
    for (const x of ["80)", "80]", "80#", "×", "///", "", "--", null, undefined]) expect(rhOf(x)).toBe(null);
  });
  it("0%・100% は使える値。範囲の外は止める（H-T10）", () => {
    expect(rhOf("0")).toBe(0);
    expect(rhOf("100")).toBe(100);
    expect(() => rhOf("101")).toThrow(/範囲/);
    expect(() => rhOf("-1")).toThrow(/範囲/);
  });
  it("気温が欠けても相対湿度の型は判定できる。水蒸気圧だけが無くなる（H-T11）", () => {
    expect(judgePair(down(1, 10), o("d", 1, 80, null), o("d", 2, 60, null))).toBe(true);
    expect(vaporPressure(80, null)).toBe(null);
    expect(vaporPressure(70, 20)!).toBeCloseTo(0.7 * esat(20), 10);
    expect(esat(20)).toBeCloseTo(23.326, 2); // Magnus（6.112・17.62・243.12）
  });
});

describe("日の帰属と期間の境目（H-T12・H-T13）", () => {
  it("前の日に始まる組は、終わりの日に入る（H-T12）", () => {
    const obs = [...day("2020-01-01", [...flat(80).slice(0, 23), 80]), ...day("2020-01-02", [60, ...flat(60).slice(1)])];
    const r = typeOfDays(obs, down(2, 15));
    expect(r.get("2020-01-01")!.tri).toBe(null); // 並びの先頭の組は前が無い
    expect(r.get("2020-01-02")!.tri).toBe(true);
    expect(r.get("2020-01-02")!.repA?.start).toEqual({ date: "2020-01-01", n: 23 });
  });
  it("承認の外の期間にさかのぼる組は使わない（期間の先頭の組は判定できない。H-T13）", () => {
    // 読み込みの段階で 2015-12-31 は渡されない（access）。系列は 2016-01-01 から始まり、その前を借りない。
    const days = new Map([["2016-01-01", { fetch: "ok" as const, rows: Array.from({ length: 24 }, (_, i) => ({ n: i + 1, raw: { humidity: i === 0 ? "50" : "80" } })) }]]);
    const obs = obsSeries(days, "2016-01-01", "2016-01-01");
    expect(obs[0]).toMatchObject({ date: "2016-01-01", n: 1, rh: 50 });
    const r = typeOfDays(obs, down(1, 40)).get("2016-01-01")!;
    expect(r.tri).toBe(null); // 1時の組は前が無く判定できない。ほかは成り立たない
    expect(access().allowed("humidity", "2015-12-31")).toBe(false);
  });
});

describe("S2 では評価の期間を取らない・読まない（H-T15）", () => {
  it("取得の計画：調整の期間だけ。評価の期間の年は計画が空", () => {
    const a = access();
    expect(planYear(a, 2023).size).toBe(0);
    const p2022 = planYear(a, 2022);
    expect(p2022.get("2022-12-31")).toEqual(["humidity", "temp", "rain", "sun", "wind"]);
    expect(p2022.has("2023-01-01")).toBe(false);
    expect(p2022.get("2021-12-31")).toBeDefined(); // 前の年の 12/31（調整の期間の中）
    const p2016 = planYear(a, 2016);
    expect(p2016.has("2015-12-31")).toBe(false); // 調整の期間の外は取らない
    expect(p2016.get("2016-01-01")).toEqual(["humidity", "temp", "rain", "sun", "wind"]);
  });
  it("研究の設定は S1 の承認のとおり（研究・要素・期間）", () => {
    const a = access();
    expect(a.study.study).toBe("wpe-humidity-1");
    expect(a.study.elements.humidity.tuning).toEqual({ from: "2016-01-01", to: "2022-12-31" });
    expect(a.study.elements.humidity.eval).toEqual({ from: "2023-01-01", to: "2025-12-31" });
    expect(a.study.elements.wind.eval).toBeUndefined();
    expect(a.allowed("humidity", "2023-01-01")).toBe(false);
  });
});

// 表の見出しの確かめ（12/6 渡辺さん）：列なし・空欄・品質の印つき・正常の4つを、人工の表で分ける。
describe("表の見出しの確かめ（列が無いことと、空欄を分ける）", () => {
  const hourlyHtml = (withHumidity: boolean, cell: string) =>
    `<table id="tablefix1"><tr><th>時</th><th>降水量</th><th>気温</th>${withHumidity ? "<th>湿度</th>" : ""}<th>風速</th><th>日照時間</th></tr>` +
    `<tr><td>1</td><td>--</td><td>10.0</td>${withHumidity ? `<td>${cell}</td>` : ""}<td>2.0</td><td></td></tr></table>`;
  const keys = ["humidity", "temp", "rain", "sun", "wind"];
  it("列が無ければ、取れなかった日にせず止める（列なし）", () => {
    expect(() => rowsWithColumns(hourlyHtml(false, ""), true, keys, "2020-01-01")).toThrow(TableFormatError);
    expect(() => rowsWithColumns(hourlyHtml(false, ""), true, keys, "2020-01-01")).toThrow(/humidity/);
  });
  it("列があれば、空欄・品質の印・正常の値を元の文字のまま残す（空欄・品質印付き・正常値）", () => {
    expect(rowsWithColumns(hourlyHtml(true, ""), true, keys, "d")[0].raw.humidity).toBe("");
    expect(rowsWithColumns(hourlyHtml(true, "80)"), true, keys, "d")[0].raw.humidity).toBe("80)");
    expect(rowsWithColumns(hourlyHtml(true, "×"), true, keys, "d")[0].raw.humidity).toBe("×");
    expect(rowsWithColumns(hourlyHtml(true, "80"), true, keys, "d")[0]).toEqual({ n: 1, raw: { humidity: "80", temp: "10.0", rain: "--", sun: "", wind: "2.0" } });
  });
  it("日別の表も、平均・最小の湿度の見出しが無ければ止める", () => {
    const daily = (minHead: boolean) =>
      `<table id="tablefix1"><tr><th rowspan="2">日</th><th>降水量</th><th colspan="3">気温</th><th colspan="${minHead ? 2 : 1}">湿度</th><th>最大風速</th><th rowspan="2">日照時間</th></tr>` +
      `<tr><th>合計</th><th>平均</th><th>最高</th><th>最低</th><th>平均</th>${minHead ? "<th>最小</th>" : ""}<th>風速</th></tr>` +
      `<tr><td>1</td><td>--</td><td>8.0</td><td>12.0</td><td>4.0</td><td>65</td>${minHead ? "<td>30</td>" : ""}<td>5.0</td><td>9.1</td></tr></table>`;
    const need = [...DAILY.humidity, ...DAILY.temp, ...DAILY.rain, ...DAILY.sun, ...DAILY.wind];
    expect(rowsWithColumns(daily(true), false, need, "2020-01")[0].raw).toEqual({ humidity: "65", humidityMin: "30", max: "12.0", min: "4.0", rain: "--", sun: "9.1", windMax: "5.0" });
    expect(() => rowsWithColumns(daily(false), false, need, "2020-01")).toThrow(/humidityMin/);
  });
});
