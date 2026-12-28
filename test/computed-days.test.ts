// 計算した値の表（worker/src/computedDays.ts、shared/feelsLike.ts、12/28）。頁は作り物で、期待の値は式から手で出した。
// 過去の分の全部（棚の 131 か月）は、入れる前に別の道具で計算し直して照らした（PR に書いた）。
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { addDays, daysOfMonth } from "../shared/dates";
import { feelsLikeOf, windTo10 } from "../shared/feelsLike";
import type { Station } from "../shared/types";
import { collectComputedDays, computeDay, computedDaysOf, JMA_PAGES_PER_DAY, monthsLeft, newestOf, readTenPage, type ShelfReader, untar } from "../worker/src/computedDays";
import { tar } from "../worker/src/offsite";
import { d1 } from "./d1";

const KOCHI: Station = { precNo: 74, blockNo: "47893", name: "高知", prefecture: "高知県", lat: [33, 34], lon: [133, 32] };
const td = (xs: (string | number)[]) => `<tr>${xs.map((x) => `<td>${x}</td>`).join("")}</tr>`;
const title = (d: string) => `${+d.slice(0, 4)}年${+d.slice(5, 7)}月${+d.slice(8)}日`;
type Cells = { temp?: string; humidity?: string; wind?: string };
/** 何もなければ 10.0℃・50%・4.0 m/s。over は時 → 差し替え。 */
const HOUR = ["時", "気圧(hPa)海面", "降水量(mm)", "気温(℃)", "露点温度(℃)", "蒸気圧(hPa)", "湿度(％)", "風向・風速(m/s) 風速", "風向・風速(m/s) 風向", "日照時間(h)", "全天日射量(MJ/㎡)", "天気"];
const hourPage = (d: string, over: Record<number, Cells> = {}) =>
  `${title(d)}<table id="tablefix1"><tr>${HOUR.map((x) => `<th>${x}</th>`).join("")}</tr>${Array.from({ length: 24 }, (_, i) => td([i + 1, "--", "--", over[i + 1]?.temp ?? "10.0", "--", "--", over[i + 1]?.humidity ?? "50", over[i + 1]?.wind ?? "4.0", "--", "--", "--", "--"])).join("")}</table>`;
const HEAD = `<tr>${["時分", "気圧(hPa)", "降水量(mm)", "気温(℃)", "相対湿度(％)", "風向・風速(m/s)", "日照時間(分)"].map((x) => `<th>${x}</th>`).join("")}</tr><tr>${["現地", "海面", "平均", "風向", "最大瞬間", "風向"].map((x) => `<th>${x}</th>`).join("")}</tr>`;
const clock = (i: number) => `${String(Math.floor(i / 6)).padStart(2, "0")}:${i % 6}0`;
const tenPage = (d: string, over: Record<string, Cells> = {}) =>
  `${title(d)}<table class="data2_s">${HEAD}${Array.from({ length: 144 }, (_, i) => clock(i + 1)).map((t) => td([t, "1", "2", "--", over[t]?.temp ?? "4.0", over[t]?.humidity ?? "49", "1", "北", "2", "北", ""])).join("")}</table>`;

describe("体感温度の式", () => {
  it("CD1 気温 + 0.33e − 0.70v − 4.00（10℃・50%・風 0 なら e は 6.14hPa で 8.0℃、風 5m/s なら 3.5 下がって 4.5℃）", () => {
    expect(feelsLikeOf(10, 50, 0)).toBe(8);
    expect(feelsLikeOf(10, 50, 5)).toBe(4.5);
    expect(feelsLikeOf(32, 66, 1.8)).toBeGreaterThan(32); // 蒸し暑い日は気温より高い
  });
  it("CD2 風は 10 m に直す：高さ 10 m ならそのまま、58.8 m なら約 0.59 倍", () => {
    expect(windTo10(10)).toBe(1);
    expect(windTo10(58.8)).toBeCloseTo(0.588, 3);
  });
});

describe("1 日の計算", () => {
  it("CD3 風速計の高さは、その日の物を使う（2023-03-02 の移設の前と後）", () => {
    const at = (d: string) => computeDay(d, hourPage(d), tenPage(d));
    expect([at("2023-03-01").conditions.windHeight, at("2023-03-02").conditions.windHeight]).toEqual([15.5, 58.8]);
    expect([at("2023-03-01").feels[0], at("2023-03-02").feels[0]]).toEqual([feelsLikeOf(10, 50, 4 * windTo10(15.5)), feelsLikeOf(10, 50, 4 * windTo10(58.8))]);
  });
  it("CD4 欠け・資料不足は、値を作らず、わけを残す。準正常の「 )」は使う", () => {
    const d = "2026-12-09";
    const c = computeDay(d, hourPage(d, { 3: { temp: "×" }, 5: { humidity: "50 ]" }, 7: { wind: "///" }, 9: { temp: "10.0 )" } }), tenPage(d, { "00:10": { humidity: "×" }, "00:20": { temp: "4.0 ]" }, "00:30": { temp: "4.0 )" } }));
    expect([c.feels[2], c.feels[4], c.feels[6]]).toEqual([null, null, null]);
    expect(c.feels[8]).toBe(c.feels[0]);
    expect(c.missing).toEqual({ feels: { 3: "temp", 5: "humidity", 7: "wind" }, ten: { "00:10": "humidity", "00:20": "temp" } });
    expect([c.dew!.slice(0, 3), c.vapor!.slice(0, 3)]).toEqual([[null, null, -5.7], [null, null, 4]]);
  });
  it("CD5 別の日の頁・行の足りない頁・見出しの変わった頁は断る", () => {
    expect(() => computeDay("2026-12-09", hourPage("2026-12-08"), null)).toThrow("頁ではない");
    expect(() => computeDay("2026-12-09", hourPage("2026-12-09"), tenPage("2026-12-08"))).toThrow("頁ではない");
    expect(() => readTenPage(tenPage("2026-12-09").replace("相対湿度(％)", "湿度(％)"))).toThrow("見出し");
    expect(() => readTenPage(tenPage("2026-12-09").replace("<td>24:00</td>", "<td>計</td>"))).toThrow("144");
  });
});

/** 作り物の棚：月ごとの tar（manifest.json の sha256 つき）。 */
function shelf(months: Record<string, string[]>, spoil: (key: string, page: string) => string = (_, p) => p): ShelfReader {
  const files = Object.entries(months).flatMap(([kind, ms]) =>
    ms.map((month) => {
      const pages = daysOfMonth(month).map((d) => ({ key: `${kind}/47893/${month}/${d}.html.gz`, page: kind === "obs-hourly" ? hourPage(d) : tenPage(d) }));
      const manifest = { files: pages.map((p) => ({ key: p.key, sha256: createHash("sha256").update(p.page).digest("hex") })) };
      const data = (s: string | Buffer) => new Uint8Array(Buffer.from(s as string));
      return { id: `${kind}@${month}`, kind, name: `${month}.tar`, body: tar([{ name: "manifest.json", data: data(JSON.stringify(manifest)) }, ...pages.map((p) => ({ name: p.key, data: data(gzipSync(spoil(p.key, p.page))) }))], 0) };
    }),
  );
  return { assets: async (tag) => files.filter((f) => `shelf-${f.kind}` === tag).map(({ id, name }) => ({ id, name })), download: async (id) => files.find((f) => f.id === id)!.body };
}
/** 気象庁の代わり。頼まれた URL を残す。 */
function jma(bad: (d: string) => boolean = () => false) {
  const asked: string[] = [];
  const get = async (url: string) => {
    const q = new URL(url).searchParams;
    const d = `${q.get("year")}-${q.get("month")!.padStart(2, "0")}-${q.get("day")!.padStart(2, "0")}`;
    asked.push(`${url.includes("10min") ? "10分" : "時"} ${d}`);
    return bad(d) ? { ok: false, status: 503, text: async () => "" } : { ok: true, status: 200, text: async () => (url.includes("10min") ? tenPage(d) : hourPage(d)) };
  };
  return { asked, get };
}
const EMPTY: ShelfReader = { assets: async () => [], download: async () => new Uint8Array() };
const jst = (s: string) => Date.parse(`${s}:00+09:00`);

describe("定時の 1 回", () => {
  it("CD6 朝 6 時より前は気象庁へ行かない。1 日 4 頁までで、きのうの分が先", async () => {
    const db = d1();
    const { asked, get } = jma();
    await collectComputedDays(db, {}, [KOCHI], jst("2026-12-28T05:55"), get, EMPTY);
    expect(asked).toEqual([]);
    for (let i = 0; i < 6; i++) await collectComputedDays(db, {}, [KOCHI], jst(`2026-12-28T0${6 + (i % 3)}:${i}0`), get, EMPTY);
    expect(asked).toEqual(["時 2026-12-27", "10分 2026-12-27", "時 2026-12-26", "10分 2026-12-26"]);
    expect(asked.length).toBe(JMA_PAGES_PER_DAY);
  });
  it("CD7 失敗した取得も頁に数え、3 時間たつまで同じ日を試さない", async () => {
    const db = d1();
    const { asked, get } = jma((d) => d === "2026-12-27");
    await collectComputedDays(db, {}, [KOCHI], jst("2026-12-28T06:00"), get, EMPTY);
    await collectComputedDays(db, {}, [KOCHI], jst("2026-12-28T06:05"), get, EMPTY);
    await collectComputedDays(db, {}, [KOCHI], jst("2026-12-28T10:00"), get, EMPTY);
    expect(asked).toEqual(["時 2026-12-27", "時 2026-12-26", "10分 2026-12-26"]);
    expect((await computedDaysOf(db, "47893", "2026-12-01", "2026-12-31")).days.map((x) => x.date)).toEqual(["2026-12-26"]);
  });
  it("CD8 新しい日は未確定で入り、3 日前になったら計算し直して確定する", async () => {
    const db = d1();
    const { asked, get } = jma();
    const state = async () => (await computedDaysOf(db, "47893", "2026-12-27", "2026-12-27")).days[0]?.final;
    await collectComputedDays(db, {}, [KOCHI], jst("2026-12-28T07:00"), get, EMPTY);
    expect(await state()).toBe(false);
    const from = asked.length;
    await collectComputedDays(db, {}, [KOCHI], jst("2026-12-30T07:00"), get, EMPTY);
    await collectComputedDays(db, {}, [KOCHI], jst("2026-12-30T07:05"), get, EMPTY);
    expect(asked.slice(from).filter((x) => x.startsWith("時"))).toEqual(["時 2026-12-29", "時 2026-12-27"]);
    expect(await state()).toBe(true);
  });
  it("CD9 過去の月は棚から 1 回に 1 か月、新しい月から。気象庁へは行かない。2021-10 より前は体感温度だけ", async () => {
    const db = d1();
    const { asked, get } = jma();
    const s = shelf({ "obs-hourly": ["2026-11", "2016-01"], "obs-10min": ["2026-11"] });
    expect(await collectComputedDays(db, {}, [KOCHI], jst("2026-12-28T01:00"), get, s)).toEqual({ day: null, month: "2026-11" });
    // 棚に無い月は、わけを残して飛ばす（1 日あけて試し直す）
    let month: string | null = null;
    for (let i = 0; i < 135 && !month; i++) month = (await collectComputedDays(db, {}, [KOCHI], jst("2026-12-28T01:05") + i, get, s)).month;
    expect(month).toBe("2016-01");
    expect(asked).toEqual([]);
    const [old] = (await computedDaysOf(db, "47893", "2016-01-01", "2016-01-01")).days;
    expect(old).toMatchObject({ dew: null, vapor: null, source: "shelf", final: true, missing: {} });
    expect(old.feels).toHaveLength(24);
    expect((await computedDaysOf(db, "47893", "2026-11-01", "2026-11-30")).days.every((d) => d.dew?.length === 144 && d.vapor?.length === 144)).toBe(true);
  });
  it("CD10 置いた時と中身の違う頁が 1 つでもあれば、その月は 1 日も入れない", async () => {
    const db = d1();
    const s = shelf({ "obs-hourly": ["2026-11"], "obs-10min": ["2026-11"] }, (k, p) => (k.includes("obs-10min") && k.includes("2026-11-30") ? `${p} ` : p));
    expect((await collectComputedDays(db, {}, [KOCHI], jst("2026-12-28T01:00"), jma().get, s)).month).toBeNull();
    expect((await computedDaysOf(db, "47893", "2026-11-01", "2026-11-30")).days).toEqual([]);
    expect((await db.prepare("SELECT error FROM computed_days_fetch_log").first<{ error: string }>())?.error).toContain("置いた時と違う");
  });
});

describe("棚の読み方", () => {
  it("CD11 取り直した月は新しい方の tar。終わっていない月は数えない", () => {
    expect(newestOf([{ id: "a", name: "2026-11.tar" }, { id: "b", name: "2026-11_r2.tar" }, { id: "c", name: "2026-10.tar" }], "2026-11")).toBe("b");
    expect(newestOf([{ id: "c", name: "2026-10.tar" }], "2026-11")).toBeNull();
    expect(monthsLeft(new Map([["2026-11", 30], ["2026-10", 30]]), "2026-12-28").slice(0, 2)).toEqual(["2026-10", "2026-09"]);
    expect(monthsLeft(new Map(), addDays("2016-02-01", 0))).toEqual(["2016-01"]);
  });
  it("CD12 途中で切れた tar は断る", () => {
    const b = tar([{ name: "a.txt", data: new Uint8Array(600) }], 0);
    expect([...untar(b).keys()]).toEqual(["a.txt"]);
    expect(() => untar(b.slice(0, 900))).toThrow("途中で切れて");
  });
});
