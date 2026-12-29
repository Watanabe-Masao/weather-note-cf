// 計算して保存する値の表と台帳（worker/src/computedItems.ts、shared/computedItems.ts、12/28）。頁は作り物で、期待の値は式から手で出した。
// 過去の分の全部（棚の 131 か月）は、入れる前に別の道具で計算し直して照らした（PR に書いた）。
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { COMPUTED_ITEM_IDS, COMPUTED_ITEMS, FORMULAS, versionOf } from "../shared/computedItems";
import { addDays, daysOfMonth } from "../shared/dates";
import { feelsLikeOf, windTo10 } from "../shared/feelsLike";
import type { Station } from "../shared/types";
import { collectComputedItems, type ComputedDay, computeDay, computedItemsOf, ensureComputedItemsSchema, JMA_PAGES_PER_DAY, monthsLeft, newestOf, readTenPage, type ShelfReader, untar } from "../worker/src/computedItems";
import { tar } from "../worker/src/offsite";
import { d1 } from "./d1";

const KOCHI: Station = { precNo: 74, blockNo: "47893", name: "高知", prefecture: "高知県", lat: [33, 34], lon: [133, 32] };
const td = (xs: (string | number)[]) => `<tr>${xs.map((x) => `<td>${x}</td>`).join("")}</tr>`;
const title = (d: string) => `${+d.slice(0, 4)}年${+d.slice(5, 7)}月${+d.slice(8)}日`;
type Cells = { temp?: string; humidity?: string; wind?: string; sun?: string; rain?: string };
/** 何もなければ 10.0℃・50%・4.0 m/s、日照は 8〜17 時に 0.5 時間、雨なし。over は時 → 差し替え。 */
const HOUR = ["時", "気圧(hPa)海面", "降水量(mm)", "気温(℃)", "露点温度(℃)", "蒸気圧(hPa)", "湿度(％)", "風向・風速(m/s) 風速", "風向・風速(m/s) 風向", "日照時間(h)", "全天日射量(MJ/㎡)", "天気"];
const hourPage = (d: string, over: Record<number, Cells> = {}) =>
  `${title(d)}<table id="tablefix1"><tr>${HOUR.map((x) => `<th>${x}</th>`).join("")}</tr>${Array.from({ length: 24 }, (_, i) => td([i + 1, "--", over[i + 1]?.rain ?? "--", over[i + 1]?.temp ?? "10.0", "--", "--", over[i + 1]?.humidity ?? "50", over[i + 1]?.wind ?? "4.0", "--", over[i + 1]?.sun ?? (i >= 7 && i < 17 ? "0.5" : ""), "--", "--"])).join("")}</table>`;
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

const itemOf = (c: ComputedDay, id: string) => c.items.find((x) => x.item === id)!;

describe("1 日の計算", () => {
  it("CD3 風速計の高さは、その日の物を使う（2023-03-02 の移設の前と後）", () => {
    const at = (d: string) => computeDay(d, hourPage(d), tenPage(d));
    expect([itemOf(at("2023-03-01"), "utci.open").conditions.windHeight, itemOf(at("2023-03-02"), "wind.10m").conditions.windHeight]).toEqual([15.5, 58.8]);
    expect([itemOf(at("2023-03-01"), "feels.bom").vals[0], itemOf(at("2023-03-02"), "feels.bom").vals[0]]).toEqual([feelsLikeOf(10, 50, 4 * windTo10(15.5)), feelsLikeOf(10, 50, 4 * windTo10(58.8))]);
  });
  it("CD4 欠け・資料不足は、値を作らず、わけを残す。準正常の「 )」は使う", () => {
    const d = "2026-12-09";
    const c = computeDay(d, hourPage(d, { 3: { temp: "×" }, 5: { humidity: "50 ]" }, 7: { wind: "///" }, 9: { temp: "10.0 )" } }), tenPage(d, { "00:10": { humidity: "×" }, "00:20": { temp: "4.0 ]" }, "00:30": { temp: "4.0 )" } }));
    const feels = itemOf(c, "feels.bom");
    expect([feels.vals[2], feels.vals[4], feels.vals[6]]).toEqual([null, null, null]);
    expect(feels.vals[8]).toBe(feels.vals[0]);
    expect([feels.missing, itemOf(c, "utci.shade").missing]).toEqual([{ 3: "temp", 5: "humidity", 7: "wind" }, { 3: "temp", 5: "humidity", 7: "wind" }]);
    expect(itemOf(c, "wind.10m").missing).toEqual({ 7: "wind" });
    const [dew, vapor] = [itemOf(c, "dew.10min"), itemOf(c, "vapor.10min")];
    expect([dew.missing, vapor.missing]).toEqual([{ "00:10": "humidity", "00:20": "temp" }, { "00:10": "humidity", "00:20": "temp" }]);
    expect([dew.vals.slice(0, 3), vapor.vals.slice(0, 3)]).toEqual([[null, null, -5.7], [null, null, 4]]);
  });
  it("CD13 日差しの入る値は、日照・雨の欠けと、式の範囲の外も欠けにする。日差しの入らない値はそのまま", () => {
    const d = "2026-12-09";
    const c = computeDay(d, hourPage(d, { 11: { sun: "×" }, 12: { sun: "2.5" }, 13: { rain: "×" }, 14: { temp: "60.0" }, 2: { sun: "×" } }), tenPage(d));
    expect(itemOf(c, "utci.open").missing).toEqual({ 11: "sun", 12: "range", 13: "rain", 14: "range" });
    expect(itemOf(c, "feels.bom").missing).toEqual({});
    // 日なたは、昼は日かげより高く、夜は同じ
    const [open, shade] = [itemOf(c, "utci.open").vals, itemOf(c, "utci.shade").vals];
    expect(open[9]!).toBeGreaterThan(shade[9]! + 2);
    expect(open[22]).toBe(shade[22]);
  });
  it("CD5 別の日の頁・行の足りない頁・見出しの変わった頁は断る", () => {
    expect(() => computeDay("2026-12-09", hourPage("2026-12-08"), null)).toThrow("頁ではない");
    expect(() => computeDay("2026-12-09", hourPage("2026-12-09"), tenPage("2026-12-08"))).toThrow("頁ではない");
    expect(() => readTenPage(tenPage("2026-12-09").replace("相対湿度(％)", "湿度(％)"))).toThrow("見出し");
    expect(() => readTenPage(tenPage("2026-12-09").replace("<td>24:00</td>", "<td>計</td>"))).toThrow("144");
  });
});

/** 作り物の棚：月ごとの tar（manifest.json の sha256 つき）。 */
function shelf(months: Record<string, string[]>, spoil: (key: string, page: string) => string = (_, p) => p, over: (d: string) => Record<number, Cells> = () => ({})): ShelfReader {
  const files = Object.entries(months).flatMap(([kind, ms]) =>
    ms.map((month) => {
      const pages = daysOfMonth(month).map((d) => ({ key: `${kind}/47893/${month}/${d}.html.gz`, page: kind === "obs-hourly" ? hourPage(d, over(d)) : tenPage(d) }));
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

const read = (db: ReturnType<typeof d1>, from: string, to: string, items = COMPUTED_ITEM_IDS) => computedItemsOf(db, items, from, to).then((r) => r.rows);
const datesOf = (rows: { date: string }[]) => [...new Set(rows.map((x) => x.date))];

describe("定時の 1 回", () => {
  it("CD6 朝 6 時より前は気象庁へ行かない。1 日 4 頁までで、きのうの分が先", async () => {
    const db = d1();
    const { asked, get } = jma();
    await collectComputedItems(db, {}, [KOCHI], jst("2026-12-28T05:55"), get, EMPTY);
    expect(asked).toEqual([]);
    for (let i = 0; i < 6; i++) await collectComputedItems(db, {}, [KOCHI], jst(`2026-12-28T0${6 + (i % 3)}:${i}0`), get, EMPTY);
    expect(asked).toEqual(["時 2026-12-27", "10分 2026-12-27", "時 2026-12-26", "10分 2026-12-26"]);
    expect(asked.length).toBe(JMA_PAGES_PER_DAY);
  });
  it("CD7 失敗した取得も頁に数え、3 時間たつまで同じ日を試さない", async () => {
    const db = d1();
    const { asked, get } = jma((d) => d === "2026-12-27");
    await collectComputedItems(db, {}, [KOCHI], jst("2026-12-28T06:00"), get, EMPTY);
    await collectComputedItems(db, {}, [KOCHI], jst("2026-12-28T06:05"), get, EMPTY);
    await collectComputedItems(db, {}, [KOCHI], jst("2026-12-28T10:00"), get, EMPTY);
    expect(asked).toEqual(["時 2026-12-27", "時 2026-12-26", "10分 2026-12-26"]);
    expect(datesOf(await read(db, "2026-12-01", "2026-12-31"))).toEqual(["2026-12-26"]);
  });
  it("CD8 新しい日は未確定で入り、3 日前になったら計算し直して確定する", async () => {
    const db = d1();
    const { asked, get } = jma();
    const state = async () => (await read(db, "2026-12-27", "2026-12-27"))[0]?.final;
    await collectComputedItems(db, {}, [KOCHI], jst("2026-12-28T07:00"), get, EMPTY);
    expect(await state()).toBe(false);
    const from = asked.length;
    await collectComputedItems(db, {}, [KOCHI], jst("2026-12-30T07:00"), get, EMPTY);
    await collectComputedItems(db, {}, [KOCHI], jst("2026-12-30T07:05"), get, EMPTY);
    expect(asked.slice(from).filter((x) => x.startsWith("時"))).toEqual(["時 2026-12-29", "時 2026-12-27"]);
    expect(await state()).toBe(true);
  });
  it("CD9 過去の月は棚から 1 回に 1 か月、新しい月から。気象庁へは行かない。2021-10 より前は体感温度だけ", async () => {
    const db = d1();
    const { asked, get } = jma();
    const s = shelf({ "obs-hourly": ["2026-11", "2016-01"], "obs-10min": ["2026-11"] });
    expect(await collectComputedItems(db, {}, [KOCHI], jst("2026-12-28T01:00"), get, s)).toEqual({ day: null, month: "2026-11" });
    // 棚に無い月は、わけを残して飛ばす（1 日あけて試し直す）
    let month: string | null = null;
    for (let i = 0; i < 135 && !month; i++) month = (await collectComputedItems(db, {}, [KOCHI], jst("2026-12-28T01:05") + i, get, s)).month;
    expect(month).toBe("2016-01");
    expect(asked).toEqual([]);
    const old = await read(db, "2016-01-01", "2016-01-01");
    expect(old.map((x) => x.item).sort()).toEqual(COMPUTED_ITEM_IDS.filter((id) => COMPUTED_ITEMS[id].step === "hour").sort());
    expect(old[0]).toMatchObject({ source: "shelf", sourceRevision: "obs-hourly/2016-01.tar", final: true, missing: {} });
    expect(old.every((x) => x.vals.length === 24)).toBe(true);
    const ten = await read(db, "2026-11-01", "2026-11-30", ["dew.10min", "vapor.10min"]);
    expect([ten.length, ten.every((x) => x.vals.length === 144 && x.sourceRevision === "obs-10min/2026-11.tar")]).toEqual([60, true]);
  });
  it("CD10 置いた時と中身の違う頁が 1 つでもあれば、その月は 1 日も入れない", async () => {
    const db = d1();
    const s = shelf({ "obs-hourly": ["2026-11"], "obs-10min": ["2026-11"] }, (k, p) => (k.includes("obs-10min") && k.includes("2026-11-30") ? `${p} ` : p));
    expect((await collectComputedItems(db, {}, [KOCHI], jst("2026-12-28T01:00"), jma().get, s)).month).toBeNull();
    expect(await read(db, "2026-11-01", "2026-11-30")).toEqual([]);
    expect((await db.prepare("SELECT error FROM computed_items_fetch_log").first<{ error: string }>())?.error).toContain("置いた時と違う");
  });
});

describe("計算し直し（外部レビュー R3 ⑤⑥）", () => {
  const MONTH = { "obs-hourly": ["2026-11"], "obs-10min": ["2026-11"] };
  const KEPT = "SELECT DISTINCT item, computed_at AS at FROM computed_items WHERE date = '2026-11-10'";
  /** 棚に無い月（2026-10 より前）は、どれも試し終わったことにする。 */
  const settle = async (db: ReturnType<typeof d1>, at: number) => {
    for (const m of monthsLeft(new Map(), "2026-12-28")) if (m !== "2026-11") await db.prepare("INSERT INTO computed_items_fetch_log VALUES (?, '47893', ?, 0, 0, 'x')").bind(new Date(at).toISOString(), m).run();
  };
  it("CD14 棚に新しい版の tar が入った月を、次の日までに計算し直す。版が同じなら何も書かない", async () => {
    const db = d1();
    let s = shelf(MONTH);
    const run = (t: string) => collectComputedItems(db, {}, [KOCHI], jst(t), jma().get, s);
    expect((await run("2026-12-28T01:00")).month).toBe("2026-11");
    await settle(db, jst("2026-12-28T01:00"));
    expect((await run("2026-12-28T01:05")).month).toBeNull();
    // 訂正：1 時間ごとの tar の 11/10 の 1 時だけが変わった
    const r2 = shelf({ "obs-hourly": ["2026-11"] }, undefined, (d): Record<number, Cells> => (d === "2026-11-10" ? { 1: { temp: "15.0" } } : {}));
    const old = s;
    s = { assets: async (tag) => [...(await old.assets(tag)), ...(tag === "shelf-obs-hourly" ? [{ id: "r2", name: "2026-11_r2.tar" }] : [])], download: async (id) => (id === "r2" ? r2.download("obs-hourly@2026-11") : old.download(id)) };
    expect((await run("2026-12-28T02:00")).month).toBeNull(); // 棚を見るのは 1 日 1 回
    await settle(db, jst("2026-12-29T01:06"));
    expect((await run("2026-12-29T01:10")).month).toBe("2026-11");
    const [bom] = await read(db, "2026-11-10", "2026-11-10", ["feels.bom"]);
    expect([bom.sourceRevision, bom.vals[0]! > bom.vals[1]!]).toEqual(["obs-hourly/2026-11_r2.tar", true]);
    // 10 分ごとの tar は変わっていないので、露点の行は書き換えない
    const kept = (await db.prepare(KEPT).all<{ item: string; at: string }>()).results;
    expect(kept.find((x) => x.item === "dew.10min")!.at < kept.find((x) => x.item === "feels.bom")!.at).toBe(true);
    await settle(db, jst("2026-12-29T01:10"));
    expect((await run("2026-12-29T01:15")).month).toBeNull();
  });
  it("CD15 式の版が古い行は、新しい版の値として返さず、その値だけ計算し直す", async () => {
    const db = d1();
    const s = shelf(MONTH);
    await collectComputedItems(db, {}, [KOCHI], jst("2026-12-28T01:00"), jma().get, s);
    // 前の版の UTCI で作った、という形にする
    await db.prepare("UPDATE computed_items SET version = 'utci.0 wind10.1 sunwarm.1' WHERE item = 'utci.open'").run();
    await db.prepare("UPDATE computed_item_months SET versions = 'old'").run();
    expect(await read(db, "2026-11-10", "2026-11-10", ["utci.open"])).toEqual([]);
    expect(await read(db, "2026-11-10", "2026-11-10", ["feels.bom"])).toHaveLength(1);
    expect((await collectComputedItems(db, {}, [KOCHI], jst("2026-12-28T01:05"), jma().get, s)).month).toBe("2026-11");
    expect(await read(db, "2026-11-10", "2026-11-10", ["utci.open"])).toHaveLength(1);
    const at = Object.fromEntries((await db.prepare(KEPT).all<{ item: string; at: string }>()).results.map((x) => [x.item, x.at]));
    expect(COMPUTED_ITEM_IDS.filter((id) => at[id] > at["feels.bom"])).toEqual(["utci.open"]);
  });
  it("CD16 気象庁の頁から入れた行は、その月が棚に入ったら棚の値で置き換える", async () => {
    const db = d1();
    await collectComputedItems(db, {}, [KOCHI], jst("2026-12-01T07:00"), jma().get, EMPTY);
    expect((await read(db, "2026-11-30", "2026-11-30", ["utci.open"]))[0]).toMatchObject({ source: "jma", final: false });
    await collectComputedItems(db, {}, [KOCHI], jst("2026-12-20T01:00"), jma().get, shelf(MONTH));
    expect((await read(db, "2026-11-30", "2026-11-30", ["utci.open"]))[0]).toMatchObject({ source: "shelf", final: true, sourceRevision: "obs-hourly/2026-11.tar" });
  });
});

describe("台帳", () => {
  it("CD17 風の直し方の版を上げると、それを使う値だけ版が変わる", () => {
    const next = { ...FORMULAS, wind10: FORMULAS.wind10 + 1 };
    expect(COMPUTED_ITEM_IDS.filter((id) => versionOf(id, next) !== versionOf(id)).sort()).toEqual(["feels.bom", "utci.open", "utci.shade", "wind.10m"]);
  });
  it("CD18 式の答えが変わったら、版を上げる（答えと版を一緒に控える。変えるときは、台帳の版と、ここの両方を直す）", () => {
    const d = "2026-08-09";
    const c = computeDay(d, hourPage(d, { 12: { temp: "31.0", humidity: "70", wind: "2.0", sun: "0.8" } }), tenPage(d));
    const at = (id: string, i: number) => itemOf(c, id).vals[i];
    expect(Object.fromEntries(COMPUTED_ITEM_IDS.map((id) => [id, [versionOf(id), at(id, 11)]]))).toEqual({
      "feels.bom": ["bom.1 vapor.1 wind10.1", 36.6],
      "dew.10min": ["vapor.1", -5.7],
      "vapor.10min": ["vapor.1", 4],
      "wind.10m": ["wind10.1", 1.18],
      "sunwarm.open": ["sunwarm.1", 35.04],
      "sunwarm.shade": ["sunwarm.1", 9.67],
      "utci.open": ["utci.1 wind10.1 sunwarm.1", 41.76],
      "utci.shade": ["utci.1 wind10.1 sunwarm.1", 35.79],
    });
  });
  it("CD19 1 日の計算が作る値と、台帳の値が同じ（台帳に無い値は作らない・台帳の値は必ず作る）", () => {
    const d = "2026-12-09";
    expect(computeDay(d, hourPage(d), tenPage(d)).items.map((x) => x.item).sort()).toEqual([...COMPUTED_ITEM_IDS].sort());
  });
});

describe("棚の読み方", () => {
  it("CD11 取り直した月は新しい方の tar。終わっていない月は数えない", () => {
    expect(newestOf([{ id: "a", name: "2026-11.tar" }, { id: "b", name: "2026-11_r2.tar" }, { id: "c", name: "2026-10.tar" }], "2026-11")?.id).toBe("b");
    expect(newestOf([{ id: "c", name: "2026-10.tar" }], "2026-11")).toBeNull();
    expect(monthsLeft(new Map([["2026-11", "前の版"]]), "2026-12-28").slice(0, 2)).toEqual(["2026-11", "2026-10"]);
    expect(monthsLeft(new Map(), addDays("2016-02-01", 0))).toEqual(["2016-01"]);
  });
  it("CD12 途中で切れた tar は断る", () => {
    const b = tar([{ name: "a.txt", data: new Uint8Array(600) }], 0);
    expect([...untar(b).keys()]).toEqual(["a.txt"]);
    expect(() => untar(b.slice(0, 900))).toThrow("途中で切れて");
  });
});

it("CD20 前の表 computed_days とその取得の記録だけを消し、いまの表の行は残す。1 回だけ", async () => {
  const db = d1();
  db.raw.exec("CREATE TABLE computed_days (date TEXT); INSERT INTO computed_days VALUES ('2026-12-01'); CREATE TABLE computed_days_fetch_log (at TEXT); CREATE TABLE computed_items_fetch_log (at TEXT, station TEXT, span TEXT, ok INTEGER, pages INTEGER, error TEXT); INSERT INTO computed_items_fetch_log VALUES ('x', '47893', '2026-11', 1, 0, NULL)");
  const count = (name: string) => (db.raw.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = ?").get(name) as { n: number }).n;
  await ensureComputedItemsSchema(db);
  expect([count("computed_days"), count("computed_days_fetch_log")]).toEqual([0, 0]);
  expect((db.raw.prepare("SELECT COUNT(*) AS n FROM computed_items_fetch_log").get() as { n: number }).n).toBe(1);
  expect((db.raw.prepare("SELECT version FROM schema_migrations WHERE module = 'computed_items'").all() as unknown[]).length).toBe(1);
});
