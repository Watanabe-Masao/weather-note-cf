// きのうの振り返り（毎日の読み物）：入れる・読む・下げる（worker/src/lookback.ts）と、形の確かめ（shared/lookback.ts）。
import { describe, expect, it } from "vitest";
import { LOOKBACK_LIMITS, LOOKBACK_MAX_CHARS, type LookbackArticle, readLookbackArticle } from "../shared/lookback";
import { listLookback, lookbackDays, putLookback, readLookback, removeLookback } from "../worker/src/lookback";
import { d1 } from "./d1";

const h24 = <T,>(f: (i: number) => T): T[] => Array.from({ length: 24 }, (_, i) => f(i));
const article = (): LookbackArticle => ({
  form: 2,
  title: "日差しはわずか、雨は夜に片寄った。",
  lead: "晴れの記録は朝までで、夜遅くに雨が強まりました。",
  pos: "一日32.5mmの雨は、最近5年のこの時季の雨の日の中では、とくに多い方の量です。",
  nums: { max: 13.4, min: 8.8, sun: 0.3, rain: 32.5, dry: false },
  day: { sky: h24((i) => (i < 12 ? "clear" : "rain")), temp: h24(() => 11.1), rain: h24((i) => (i === 3 ? null : 0)), trace: h24((i) => i === 11), rad: h24((i) => (i < 7 ? 0 : 120)) },
  find: { h: "雨が集まったのは、夜の6時間", p: ["18時で一日を分けると、雨は夜に片寄っていました。"], fig: { kind: "split", unit: "mm", parts: [{ label: "18時まで", v: 4.5, hours: 18 }, { label: "18時から24時", v: 28, hours: 6 }] }, note: "雨量は、各時刻までの1時間の値を足した物です。" },
  flow: [{ h: "晴れの多くは、まだ夜のうち", p: "8時までの天気の記録は晴れが多いものの、大半は夜のあいだです。" }],
  forecast: { issued: "12月12日17時", text: "くもり 夕方 から 雨", p: "夕方から雨という予報とおおむね重なります。", max: 18, min: 10, sameMax: 13.2, sameMin: 8.9, three: [{ h: 15, sky: "雨", wind: "北東" }] },
  thinking: { q: "雨が夜遅くに強まったわけは？", idea: "低気圧が近づいたのかもしれません。", against: "風は西寄りのままでした。", unknown: "真上の気温の観測が無いため、確かめられていません。" },
  ahead: { wrote: "12月14日の朝", facts: [{ k: "日照", w: "短い方", p: "12月13日は0.3時間。" }], note: "くもりと雨の日が続いています。晴れる日がいつ戻るのかが、気になっています。", fc: { issued: "12月14日5時", text: "晴れ 時々 くもり" } },
  after: "次の日は22.0℃まで上がりました。",
  memo: ["一日の値：最高13.4℃、最低8.8℃。"],
  data: { used: ["obs-hourly"], unused: [], failed: [], none: ["satellite"] },
  by: { write: "Claude Fable 5.2", review: "Claude Opus 5.6", read: "Claude Opus 5.6" },
});

describe("記事の形（shared/lookback.ts）", () => {
  it("支える図：前の日との比べ（prev）と、予報と記録を同じ軸に（forecast.axis）。元の数が足りない形は断る", () => {
    const three = Array.from({ length: 8 }, (_, i) => ({ h: i * 3, sky: i < 5 ? "くもり" : "雨", wind: "西", temp: 10 + i }));
    const prev = { date: "12月12日", max: 19.7, minAt: "4時07分", maxAt: "13時29分", band: [13.2, 17] as [number, number] };
    expect(readLookbackArticle({ ...article(), prev: { ...prev, band: [17, 13.2] } })).toEqual({ ok: false, why: "prev" });
    const ok = readLookbackArticle({ ...article(), prev: { ...prev, secret: "x" }, forecast: { ...article().forecast, three, axis: true } });
    expect(ok.ok && ok.article.prev).toEqual(prev);
    expect(ok.ok && ok.article.forecast?.axis).toBe(true);
    const bad = (patch: Record<string, unknown>) => readLookbackArticle({ ...article(), ...patch });
    expect(bad({ prev: { ...prev, max: "19.7" } })).toEqual({ ok: false, why: "prev" });
    expect(bad({ prev, nums: { ...article().nums, min: null } })).toEqual({ ok: false, why: "prev" });
    // 気温の予報が 8 つそろわないのに axis を立てた形は断る。
    expect(bad({ forecast: { ...article().forecast, axis: true } })).toEqual({ ok: false, why: "forecast" });
    expect(bad({ forecast: { ...article().forecast, three: three.map(({ temp: _t, ...r }) => r), axis: true } })).toEqual({ ok: false, why: "forecast" });
  });
  it("合う形は通し、知らない項目は捨てる", () => {
    const r = readLookbackArticle({ ...article(), secret: "x", find: { ...article().find, secret: "x" }, by: { ...article().by, secret: "x" } });
    expect(r).toEqual({ ok: true, article: article() });
  });
  it("無くてよい欄（この日の位置・予報・仮説・これからへ・あとから足した一行・見た記録・作った AI）が無くても通る", () => {
    const { pos: _p, forecast: _f, thinking: _t, ahead: _h, after: _a, data: _l, by: _b, ...rest } = article();
    expect(readLookbackArticle(rest)).toEqual({ ok: true, article: rest });
  });
  it("合わない形は、どこが合わないかを返す", () => {
    const bad = (patch: Record<string, unknown>) => readLookbackArticle({ ...article(), ...patch });
    expect(bad({ form: 1 })).toEqual({ ok: false, why: "form が 2 ではありません" });
    expect(bad({ title: ["a", "b"] })).toEqual({ ok: false, why: "title" });
    expect(bad({ title: "あ".repeat(LOOKBACK_LIMITS.title + 1) })).toEqual({ ok: false, why: "title" });
    expect(bad({ lead: "" })).toEqual({ ok: false, why: "lead" });
    expect(bad({ nums: { ...article().nums, max: "13.4" } })).toEqual({ ok: false, why: "nums" });
    expect(bad({ nums: { max: 1, min: 1, sun: 1, rain: 1 } })).toEqual({ ok: false, why: "nums" });
    expect(bad({ day: { ...article().day, sky: article().day.sky.slice(1) } })).toEqual({ ok: false, why: "day.sky" });
    expect(bad({ day: { ...article().day, sky: article().day.sky.map(() => "fog") } })).toEqual({ ok: false, why: "day.sky" });
    expect(bad({ day: { ...article().day, rain: article().day.rain.map(() => -1) } })).toMatchObject({ ok: false });
    expect(bad({ day: { ...article().day, trace: [true] } })).toEqual({ ok: false, why: "day.trace" });
    expect(bad({ find: { ...article().find, p: [] } })).toEqual({ ok: false, why: "find" });
    expect(bad({ flow: [] })).toEqual({ ok: false, why: "flow" });
    expect(bad({ flow: [{ h: "x", p: ["y"] }] })).toEqual({ ok: false, why: "flow" });
    expect(bad({ forecast: { ...article().forecast, three: [{ h: 22, sky: "雨", wind: "北" }] } })).toEqual({ ok: false, why: "forecast" });
    expect(bad({ thinking: { q: "x", idea: "y", against: "z" } })).toEqual({ ok: false, why: "thinking" });
    expect(bad({ ahead: { ...article().ahead, facts: [] } })).toEqual({ ok: false, why: "ahead" });
    expect(bad({ ahead: { ...article().ahead, note: "" } })).toEqual({ ok: false, why: "ahead" });
    expect(bad({ ahead: { ...article().ahead, fc: { text: "晴れ" } } })).toEqual({ ok: false, why: "ahead" });
    expect(bad({ memo: "x" })).toEqual({ ok: false, why: "memo" });
    expect(bad({ data: { used: ["a"] } })).toEqual({ ok: false, why: "data" });
    expect(bad({ by: { write: "Claude Fable 5.2" } })).toEqual({ ok: false, why: "by" });
    expect(readLookbackArticle(null)).toMatchObject({ ok: false });
  });
  it("発見の図は、決まった 4 つの形だけ", () => {
    const fig = (f: unknown) => readLookbackArticle({ ...article(), find: { ...article().find, fig: f } });
    expect(fig({ kind: "none", x: 1 })).toMatchObject({ ok: true, article: { find: { fig: { kind: "none" } } } });
    expect(fig({ kind: "table", cols: ["時刻", "気温"], rows: [["5時", "9.4"]] }).ok).toBe(true);
    expect(fig({ kind: "table", cols: ["時刻", "気温"], rows: [["5時"]] })).toEqual({ ok: false, why: "find.fig" });
    expect(fig({ kind: "table", cols: ["時刻"], rows: [["5時"]] })).toEqual({ ok: false, why: "find.fig" });
    expect(fig({ kind: "table", cols: ["a", "b"], rows: Array.from({ length: LOOKBACK_LIMITS.figRows + 1 }, () => ["a", "b"]) })).toEqual({ ok: false, why: "find.fig" });
    expect(fig({ kind: "points", unit: "℃", items: [{ label: "最高", from: 23.5, to: 26.7, fromLabel: "それまで", toLabel: "この日" }] }).ok).toBe(true);
    expect(fig({ kind: "points", unit: "℃", items: [{ label: "最高", from: 23.5, to: "26.7", fromLabel: "それまで", toLabel: "この日" }] })).toEqual({ ok: false, why: "find.fig" });
    // 分けた量：時間は、全部に付けるか、どれにも付けない。
    expect(fig({ kind: "split", unit: "mm", parts: [{ label: "a", v: 1, hours: 18 }, { label: "b", v: 2 }] })).toEqual({ ok: false, why: "find.fig" });
    expect(fig({ kind: "split", unit: "mm", parts: [{ label: "a", v: 0 }, { label: "b", v: 0 }] })).toEqual({ ok: false, why: "find.fig" });
    expect(fig({ kind: "split", unit: "mm", parts: [{ label: "a", v: 1 }] })).toEqual({ ok: false, why: "find.fig" });
    expect(fig({ kind: "bars" })).toEqual({ ok: false, why: "find.fig" });
  });
  it("大きすぎる記事は通さない", () => {
    const big = { ...article(), memo: Array.from({ length: LOOKBACK_LIMITS.memos }, () => "あ".repeat(LOOKBACK_LIMITS.memo)), x: "あ".repeat(LOOKBACK_MAX_CHARS) };
    expect(readLookbackArticle(big)).toEqual({ ok: false, why: "大きすぎます" });
  });
});

describe("挿絵（thinking.sketch）", () => {
  const sketch = () => ({
    h: 120,
    alt: "北から南への断面の絵。",
    items: [
      { t: "rect", c: "frame", x: 0, y: 0, w: 320, h: 120, r: 6 },
      { t: "path", c: "warm", d: "M10 10L100 10L100 40Z" },
      { t: "circle", c: "rec-dot", x: 50, y: 80, r: 3 },
      { t: "line", c: "rec-line", x1: 50, y1: 40, x2: 50, y2: 80 },
      { t: "text", c: "num", x: 60, y: 90, s: "高知 12.3℃", a: "middle" },
    ],
    notes: ["東の室戸岬は合わない。"],
  });
  const withSketch = (sk: unknown) => ({ ...article(), thinking: { ...article().thinking!, sketch: sk } });
  const read = (sk: unknown) => readLookbackArticle(withSketch(sk));

  it("決まった部品だけの絵は、そのまま通る", () => {
    const r = read(sketch());
    expect(r.ok && r.article.thinking?.sketch).toEqual(sketch());
  });

  it("角の丸み 0（角ばった札）は通る。負の丸みは受け取らない", () => {
    const box = (r: number) => ({ ...sketch(), items: [{ t: "rect", c: "rec-box", x: 6, y: 8, w: 100, h: 20, r }] });
    expect(read(box(0)).ok).toBe(true);
    expect(read(box(-1))).toEqual({ ok: false, why: "thinking.sketch" });
  });

  it("知らない欄（色・線の太さ）は捨てる", () => {
    const sk = sketch();
    const r = read({ ...sk, fill: "red", items: sk.items.map((it) => ({ ...it, stroke: "red", style: "x" })) });
    expect(r.ok && r.article.thinking?.sketch).toEqual(sketch());
  });

  it.each([
    ["知らない形", { t: "image", c: "frame", x: 0, y: 0 }],
    ["知らない種類", { t: "rect", c: "red", x: 0, y: 0, w: 1, h: 1 }],
    ["字に形の種類", { t: "text", c: "warm", x: 0, y: 10, s: "あ" }],
    ["線の命令でない字が入った path", { t: "path", c: "warm", d: "M0 0L1 1\"/><script>" }],
    ["絵の外", { t: "circle", c: "rec-dot", x: 900, y: 10, r: 3 }],
    ["長すぎる字", { t: "text", c: "label", x: 0, y: 10, s: "あ".repeat(LOOKBACK_LIMITS.sketchText + 1) }],
  ])("%s は受け取らない", (_n, bad) => {
    expect(read({ ...sketch(), items: [...sketch().items, bad] })).toEqual({ ok: false, why: "thinking.sketch" });
  });

  it("上から見た地図：海の四角と、長い陸の線（land）は通る。ほかの種類の線は短いまま", () => {
    const land = "M0 0" + "L10 10".repeat(400) + "Z";
    expect(land.length).toBeGreaterThan(LOOKBACK_LIMITS.sketchPath);
    const map = [{ t: "rect", c: "map-sea", x: 6, y: 20, w: 308, h: 90 }, { t: "path", c: "land", d: land }];
    const r = read({ ...sketch(), items: [...sketch().items, ...map] });
    expect(r.ok && r.article.thinking?.sketch?.items.slice(-2)).toEqual(map);
    expect(read({ ...sketch(), items: [...sketch().items, { t: "path", c: "warm", d: land }] }).ok).toBe(false);
    expect(read({ ...sketch(), items: [...sketch().items, { t: "path", c: "land", d: "M0 0" + "L10 10".repeat(1400) }] }).ok).toBe(false);
  });

  it("高さ・一言・個数の線", () => {
    expect(read({ ...sketch(), h: LOOKBACK_LIMITS.sketchH + 1 }).ok).toBe(false);
    expect(read({ ...sketch(), alt: "" }).ok).toBe(false);
    expect(read({ ...sketch(), items: [] }).ok).toBe(false);
    expect(read({ ...sketch(), notes: ["a", "b", "c", "d"] }).ok).toBe(false);
  });
});

describe("入れる・読む・下げる（worker/src/lookback.ts）", () => {
  it("入れていない日は article: null、入れた日はその記事", async () => {
    const db = d1();
    expect(await readLookback(db, "47893", "2026-11-24")).toEqual({ v: 1, station: "47893", date: "2026-11-24", supported: true, article: null, publishedAt: null });
    const put = await putLookback(db, "47893", "2026-11-24", article(), Date.parse("2026-12-26T03:00:00Z"));
    expect(put).toEqual({ ok: true, publishedAt: "2026-12-26T03:00:00.000Z" });
    const got = await readLookback(db, "47893", "2026-11-24");
    expect(got.article).toEqual(article());
    expect(got.publishedAt).toBe("2026-12-26T03:00:00.000Z");
    // ほかの日・ほかの地点には出ない
    expect((await readLookback(db, "47893", "2026-11-25")).article).toBeNull();
    expect((await readLookback(db, "47662", "2026-11-24")).article).toBeNull();
  });
  it("同じ日に入れ直すと入れ替わり、合わない形は入れない（前の記事が残る）", async () => {
    const db = d1();
    await putLookback(db, "47893", "2026-11-24", article(), 1);
    const next = { ...article(), lead: "直した書き出し。" };
    await putLookback(db, "47893", "2026-11-24", next, 2);
    expect((await readLookback(db, "47893", "2026-11-24")).article?.lead).toBe("直した書き出し。");
    expect(await putLookback(db, "47893", "2026-11-24", { ...article(), lead: "" }, 3)).toEqual({ ok: false, why: "lead" });
    expect((await readLookback(db, "47893", "2026-11-24")).article?.lead).toBe("直した書き出し。");
    expect((await listLookback(db, "47893")).days).toHaveLength(1);
  });
  it("下げると出なくなる。無い日を下げても壊れない", async () => {
    const db = d1();
    await putLookback(db, "47893", "2026-11-24", article(), 1);
    expect(await removeLookback(db, "47893", "2026-11-24")).toEqual({ removed: true });
    expect((await readLookback(db, "47893", "2026-11-24")).article).toBeNull();
    expect(await removeLookback(db, "47893", "2026-11-24")).toEqual({ removed: false });
  });
  it("保存してある中身が読めない形なら、出さない", async () => {
    const db = d1();
    await putLookback(db, "47893", "2026-11-24", article(), 1);
    db.raw.prepare("UPDATE lookback_articles SET body = ?").run("{not json");
    expect((await readLookback(db, "47893", "2026-11-24")).article).toBeNull();
    db.raw.prepare("UPDATE lookback_articles SET body = ?").run(JSON.stringify({ form: 9 }));
    expect((await readLookback(db, "47893", "2026-11-24")).article).toBeNull();
  });
});

describe("記事がある日の一覧（カレンダーの点）", () => {
  const put = (db: ReturnType<typeof d1>, station: string, date: string) => putLookback(db, station, date, article(), 1);
  it("その月・その地点の日だけを、早い順に返す", async () => {
    const db = d1();
    for (const d of ["2026-12-31", "2026-12-01", "2026-11-30", "2027-01-01"]) await put(db, "47893", d);
    await put(db, "47662", "2026-12-10");
    expect(await lookbackDays(db, "47893", "2026-12")).toEqual({ v: 1, station: "47893", month: "2026-12", supported: true, days: ["2026-12-01", "2026-12-31"] });
    expect((await lookbackDays(db, "47893", "2026-10")).days).toEqual([]);
  });
  it("下げた日と、開いても記事が出ない日（読めない形）は入れない", async () => {
    const db = d1();
    for (const d of ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]) await put(db, "47893", d);
    await removeLookback(db, "47893", "2026-12-01");
    db.raw.prepare("UPDATE lookback_articles SET body = ? WHERE date = ?").run("{not json", "2026-12-02");
    db.raw.prepare("UPDATE lookback_articles SET body = ? WHERE date = ?").run(JSON.stringify({ form: 1 }), "2026-12-03");
    expect((await lookbackDays(db, "47893", "2026-12")).days).toEqual(["2026-12-04"]);
  });
});

describe("この日の位置の図と表（posFig）", () => {
  const table = { cols: ["多い順", "一日の雨"], rows: [["1番目", "40.0mm"], ["この日", "32.5mm"]] };
  const pf = (graph: unknown, more: Record<string, unknown> = {}) => readLookbackArticle({ ...article(), posFig: { cap: "雨の日を多い順に並べた図", graph, ...table, ...more } });
  const rank = { kind: "rank", unit: "mm", vals: [40, 26, 2], v: 32.5, at: 1 };
  it("3 つの図（日ごとの線・多い順の棒・幅の上の点）を受け取り、知らない項目は捨てる", () => {
    expect(pf({ ...rank, extra: 1 }, { counted: "記録を足して数えた。" })).toMatchObject({ ok: true, article: { posFig: { graph: rank, counted: "記録を足して数えた。" } } });
    expect(pf({ kind: "series", unit: "℃", tone: "hot", line: { v: 25, label: "25℃" }, s: [{ d: "10/27", v: 28.1 }, { d: "12/8", v: 26.7 }], marks: [0, 1] }).ok).toBe(true);
    expect(pf({ kind: "ruler", unit: "℃", v: 7.7, band: [9.5, 12.3], axis: [6, 14] }).ok).toBe(true);
  });
  it("順位の図は、最近5年のこの時季の 155 日とこの日が入る。上限より多ければ断る", () => {
    const many = (n: number) => pf({ kind: "rank", unit: "時間", vals: Array.from({ length: n }, () => 5), v: 0.1, at: n }).ok;
    expect([many(155), many(LOOKBACK_LIMITS.posRank), many(LOOKBACK_LIMITS.posRank + 1)]).toEqual([true, true, false]);
  });
  it("日ごとの線の色は、暖・冷・日差し・雨のどれかか、無し（風など）。知らない色は断る", () => {
    const line = (tone?: string) => pf({ kind: "series", unit: "時間", ...(tone ? { tone } : {}), s: [{ d: "12/1", v: 9 }, { d: "12/2", v: 4.3 }], marks: [1] });
    expect(["hot", "cold", "sun", "rain", undefined].map((t) => line(t).ok)).toEqual([true, true, true, true, true]);
    expect(line("wind")).toEqual({ ok: false, why: "posFig" });
  });
  it("この日の場所が並びと合わない棒・印が外にある線・この日が物差しの外の図は断る", () => {
    const no = { ok: false, why: "posFig" };
    expect(pf({ ...rank, at: 0 })).toEqual(no);
    expect(pf({ ...rank, vals: [2, 26, 40] })).toEqual(no);
    expect(pf({ kind: "series", unit: "℃", tone: "hot", s: [{ d: "12/7", v: 23.5 }, { d: "12/8", v: 26.7 }], marks: [2] })).toEqual(no);
    expect(pf({ kind: "ruler", unit: "℃", v: 7.7, band: [9.5, 12.3], axis: [8, 14] })).toEqual(no);
    expect(pf(rank, { rows: [] })).toEqual(no);
  });
  it("位置の一行が無い記事に、図だけは付けられない", () => {
    const { pos: _p, ...rest } = article();
    expect(readLookbackArticle({ ...rest, posFig: { cap: "図", graph: rank, ...table } })).toEqual({ ok: false, why: "posFig" });
  });
});
