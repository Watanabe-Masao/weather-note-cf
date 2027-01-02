// きのうの振り返りの記事を、記事の置き場から入れる道（worker/src/lookbackPublish.ts）と、
// 置き場の形を画面の形へ変える道具（scripts/lookback-wire-lib.mjs）。
import { describe, expect, it } from "vitest";
import { LOOKBACK_LIMITS, readLookbackArticle } from "../shared/lookback";
// @ts-expect-error 型の無い .mjs
import { screenLimitsOf2 } from "../scripts/lookback-check-form2.mjs";
import { readLookback } from "../worker/src/lookback";
import { handleLookbackPublish } from "../worker/src/lookbackPublish";
// @ts-expect-error 型の無い .mjs
import { daysInState, skyOf, wireOf } from "../scripts/lookback-wire-lib.mjs";
import { d1 } from "./d1";

const KEY = "k".repeat(40);
const NOW = Date.parse("2026-12-26T03:00:00Z");
const source = () => ({
  date: "2026-12-07",
  station: "47893",
  form: 2,
  view: "対照：晴れて、予報より高い",
  title: "晴れて、23.5℃。",
  lead: "朝から晴れて、昼すぎに雷の記録がありました。",
  pos: "",
  find: { h: "朝と昼の差", p: ["朝は晴れ。"], fig: { kind: "table", cols: ["", "a"], rows: [["x", "b"]] }, note: "注" },
  flow: [{ h: "朝", p: "朝は晴れ。" }, { h: "夜", p: "夜は雨。" }],
  yo: { p: "予報は晴れで、空は合いました。" },
  sou: { q: "なぜ高い？", idea: "南の風かもしれません。", against: "風は弱いままでした。", unknown: "上空の観測がありません。" },
  memo: ["3.5℃＝23.5−20", "一日の値", "出どころ"],
  end: "次の日も晴れ。",
});
const material = () => ({
  date: "2026-12-07",
  day: { max: 23.5, min: 9.9, rain: 5, rainMark: "wet", sun: 6.5 },
  sameSpan: { max9to18: 23.1, min0to9: 10.1 },
  hours: {
    weather: Array.from({ length: 24 }, (_, i) => (i === 0 ? null : i < 6 ? "快晴" : i < 12 ? "薄曇" : i === 12 ? "雷" : i === 13 ? "みぞれ" : "雨")),
    temp: Array.from({ length: 24 }, (_, i) => (i === 3 ? null : 10 + i / 10)),
    rain: Array.from({ length: 24 }, (_, i) => (i > 13 ? 0.5 : 0)),
    rainMark: Array.from({ length: 24 }, (_, i) => (i > 13 ? "wet" : i === 13 ? "trace" : "none")),
    radiation: Array.from({ length: 24 }, (_, i) => (i < 6 ? 0 : i === 6 ? null : 300)),
  },
  forecast: {
    issuedAt: "2026-12-06T17:00+09:00",
    weather: "晴れ　夕方　から　くもり",
    max: 20,
    min: 9,
    threeHourly: { weather: [{ hour: 0, v: "晴れ" }, { hour: 3, v: "くもり" }], windDir: [{ hour: 0, v: "北" }] },
  },
});
const post = (body: unknown, key: string | null = KEY, method = "POST") =>
  new Request("https://example.test/api/lookback-publish", {
    method,
    headers: key === null ? {} : { authorization: `Bearer ${key}` },
    ...(method === "POST" ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}),
  });

describe("置き場の形を、画面の形へ変える（lookback-wire-lib）", () => {
  it("支える図：図の役が選んだ型（figs）だけ、材料から図の元を移す。材料が足りなければ移さない", () => {
    const eight = (f: (i: number) => unknown) => Array.from({ length: 8 }, (_, i) => ({ hour: i * 3, v: f(i) }));
    const full = () => ({
      ...material(),
      days: [{ date: "2026-12-05", max: 15 }, { date: "2026-12-06", max: 19.7 }, { date: "2026-12-07", max: 23.5 }],
      times: { max: { v: 23.5, at: "13:29" }, min: { v: 9.9, at: "04:07" } },
      facts: [{ type: "usualOf", ok: true, claim: { scale: { key: "min", usual: [2.5, 6] } } }, { type: "usualOf", ok: true, claim: { scale: { key: "max", usual: [13.2, 17] } } }],
      forecast: { ...material().forecast, threeHourly: { weather: eight(() => "晴れ"), windDir: eight(() => "北"), temp: eight((i) => 10 + i) } },
    });
    const figs = [{ kind: "prev", why: "前の日より高いと書いた" }, { kind: "axis", why: "予報との比べ" }];
    // 選んでいなければ、材料があっても出さない。
    const none = wireOf(source(), full()).wire;
    expect("prev" in none).toBe(false);
    expect("axis" in none.forecast).toBe(false);
    expect(none.forecast.three[3]).toEqual({ h: 9, sky: "晴れ", wind: "北", temp: 13, as: "clear" });
    const r = wireOf({ ...source(), figs }, full());
    expect(r.wire.prev).toEqual({ date: "12月6日", max: 19.7, minAt: "4時07分", maxAt: "13時29分", band: [13.2, 17] });
    // この時季の幅は、型が出したときだけ付ける。
    expect(wireOf({ ...source(), figs }, { ...full(), facts: [] }).wire.prev).toEqual({ date: "12月6日", max: 19.7, minAt: "4時07分", maxAt: "13時29分" });
    expect(r.wire.forecast.axis).toBe(true);
    expect(readLookbackArticle(r.wire).ok).toBe(true);
    // 前の日の行が無い（日ごとの値が欠けている）・気温の予報が無い材料では、図の元を作らない。
    const gap = wireOf({ ...source(), figs }, { ...full(), days: [{ date: "2026-12-05", max: 15 }, { date: "2026-12-07", max: 23.5 }] }).wire;
    expect("prev" in gap).toBe(false);
    const thin = wireOf({ ...source(), figs }, material()).wire;
    expect("prev" in thin).toBe(false);
    expect("axis" in thin.forecast).toBe(false);
  });
  it("挿絵：図の役が選び（figs の sketch）、仮説の節に絵がある日だけ移す", () => {
    const sketch = { h: 80, alt: "絵。", items: [{ t: "text", c: "num", x: 10, y: 20, s: "高知 23.5℃" }] };
    const withSketch = { ...source(), sou: { ...source().sou, sketch } };
    const pick = { kind: "sketch", gain: ["relation"], why: "考えを絵で", lost: "動きが分かりにくい" };
    expect(wireOf({ ...withSketch, figs: [pick] }, material()).wire.thinking.sketch).toEqual(sketch);
    expect("sketch" in wireOf(withSketch, material()).wire.thinking).toBe(false);
    expect(wireOf({ ...withSketch, figs: [pick] }, material()).ok).toBe(true);
  });
  it("文は変えずに移し、数と図の元は材料から移して、画面の形の確かめを通る", () => {
    const r = wireOf(source(), material());
    expect(r.ok).toBe(true);
    expect(r.station).toBe("47893");
    expect(r.wire.title).toBe("晴れて、23.5℃。");
    expect(r.wire.find).toEqual(source().find);
    expect(r.wire.flow).toEqual(source().flow);
    expect(r.wire.thinking).toEqual(source().sou);
    expect(r.wire.after).toBe("次の日も晴れ。");
    expect("ahead" in r.wire).toBe(false);
    const ahead = { wrote: "12月8日の朝", facts: [{ k: "日照", w: "長い方", p: "12月7日は8.9時間。" }], note: "晴れの日が続いています。" };
    const withAhead = wireOf({ ...source(), ahead }, material());
    expect(withAhead.wire.ahead).toEqual(ahead);
    expect(readLookbackArticle(withAhead.wire).ok).toBe(true);
    const nextForecast = { issued: "12月8日5時", text: "晴れ。日中の最高20℃" };
    expect(wireOf({ ...source(), ahead }, { ...material(), nextForecast }).wire.ahead.fc).toEqual(nextForecast);
    expect(r.wire.memo).toEqual(source().memo);
    // 書く役が書かない物：4 つの数、一日の空の図、前の日の予報（発表の文の空きは半角 1 つに）
    expect(r.wire.nums).toEqual({ max: 23.5, min: 9.9, sun: 6.5, rain: 5, dry: false });
    expect(r.wire.day.sky.slice(0, 2)).toEqual([null, "clear"]);
    expect(r.wire.day.sky.slice(11, 15)).toEqual(["cloud", "thunder", "sleet", "rain"]);
    expect(r.wire.day.temp[3]).toBeNull();
    expect(r.wire.day.trace.slice(12, 15)).toEqual([false, true, false]);
    expect(r.wire.day.rad.slice(5, 8)).toEqual([0, null, 300]);
    expect(r.wire.forecast).toEqual({ issued: "12月6日17時", text: "晴れ 夕方 から くもり", p: "予報は晴れで、空は合いました。", max: 20, min: 9, sameMax: 23.1, sameMin: 10.1, three: [{ h: 0, sky: "晴れ", wind: "北", as: "clear" }, { h: 3, sky: "くもり", wind: "", as: "cloud" }] });
    // 空の欄（pos: ""）は作らない。見た記録・作った AI は、元が無ければ作らない。
    expect("pos" in r.wire || "data" in r.wire || "by" in r.wire).toBe(false);
    expect(readLookbackArticle(r.wire)).toEqual({ ok: true, article: r.wire });
  });
  it("0 時の気温は、材料の前の日の 24 時の値から移す。無い・読めない日は付けない", () => {
    const prev = (last: unknown) => wireOf(source(), { ...material(), prevHours: { temp: [...Array(23).fill(5), last] } }).wire;
    expect(prev(9.8).day.temp0).toBe(9.8);
    expect(readLookbackArticle(prev(9.8))).toEqual({ ok: true, article: prev(9.8) });
    expect("temp0" in prev(null).day).toBe(false);
    expect("temp0" in wireOf(source(), { ...material(), prevHours: { temp: [9.8] } }).wire.day).toBe(false);
    expect(readLookbackArticle({ ...prev(9.8), day: { ...prev(9.8).day, temp0: "9.8" } })).toEqual({ ok: false, why: "day.temp0" });
  });
  it("雨が降っていない日（--）は、0.0 の雨と分ける", () => {
    expect(wireOf(source(), { ...material(), day: { ...material().day, rain: 0, rainMark: "none" } }).wire.nums).toMatchObject({ rain: 0, dry: true });
    expect(wireOf(source(), { ...material(), day: { ...material().day, rain: 0, rainMark: "trace" } }).wire.nums).toMatchObject({ rain: 0, dry: false });
  });
  it("この記事で見たデータ：絵は見て書いた行があれば「見た」。かならず見る物が残っていれば、送らない", () => {
    const row = (id: string, state: string, o: object = {}) => ({ id, name: id, words: [], state, ...o });
    const data = [row("obs-hourly", "used"), row("chart", "unseen"), row("typhoon", "unseen", { when: "台風のとき" }), row("upper-air", "fetch", { why: "HTTP 503" }), row("wind", "none", { why: "貯め始める前" })];
    expect(wireOf(source(), { ...material(), data }, "データ「天気図（09時）：…」")).toEqual({ ok: false, why: "手元にあるのに見ていない物があります：chart" });
    const r = wireOf(source(), { ...material(), data }, "x\n天気図（09時）：前線は南。");
    expect(r.wire.data).toEqual({ used: ["obs-hourly", "chart"], unused: ["typhoon"], failed: ["upper-air"], none: ["wind"] });
    const read = readLookbackArticle(r.wire);
    expect(read.ok && read.article.data).toEqual(r.wire.data);
    expect(readLookbackArticle({ ...r.wire, data: { used: [1] } })).toEqual({ ok: false, why: "data" });
    expect("data" in wireOf(source(), material()).wire, "前の材料には欄が無い").toBe(false);
  });
  it("足りない物があれば、作らずにわけを返す", () => {
    expect(wireOf(source(), { ...material(), date: "2026-12-08" })).toMatchObject({ ok: false });
    expect(wireOf({ ...source(), form: 1 }, material())).toMatchObject({ ok: false });
    expect(wireOf({ ...source(), find: undefined }, material())).toMatchObject({ ok: false });
    expect(wireOf(source(), { ...material(), hours: { ...material().hours, temp: [1] } })).toMatchObject({ ok: false });
    expect(wireOf(source(), { ...material(), day: undefined })).toMatchObject({ ok: false });
    expect(wireOf(null, material())).toMatchObject({ ok: false });
    expect(wireOf(source(), null)).toMatchObject({ ok: false });
  });
  it("予報の段・仮説の段・あとの一行が無い記事は、その項目を作らない", () => {
    const r = wireOf({ ...source(), yo: undefined, sou: null, end: "" }, material());
    expect(r.ok).toBe(true);
    expect("forecast" in r.wire || "thinking" in r.wire || "after" in r.wire).toBe(false);
    expect(readLookbackArticle(r.wire).ok).toBe(true);
    expect("forecast" in wireOf(source(), { ...material(), forecast: undefined }).wire).toBe(false);
  });
  it("作った AI のモデルの名前は、役の返しの記録から移す（書く役とレビュー役の両方があるときだけ）", () => {
    const run = { write: { model: "Claude Fable 5.2" }, review: { model: "Claude Opus 5.6" }, read: { model: "Claude Opus 5.6" } };
    expect(wireOf(source(), material(), "", run).wire.by).toEqual({ write: "Claude Fable 5.2", review: "Claude Opus 5.6", read: "Claude Opus 5.6" });
    expect(wireOf(source(), material(), "", { ...run, read: {} }).wire.by).toEqual({ write: "Claude Fable 5.2", review: "Claude Opus 5.6" });
    expect("by" in wireOf(source(), material(), "", { write: run.write }).wire).toBe(false);
  });
  it("天気の欄の言葉を 6 つにまとめる", () => {
    expect([skyOf("晴"), skyOf("曇"), skyOf("雨"), skyOf("雪"), skyOf("みぞれ"), skyOf("雷"), skyOf(""), skyOf(undefined), skyOf("×")]).toEqual(["clear", "cloud", "rain", "snow", "sleet", "thunder", null, null, null]);
  });
  it("状態の台帳から、ok の日だけを取り出す", () => {
    expect(daysInState("date,state,checked\n2026-12-07,ok,x\n2026-12-08,draft,x\n\n2026-12-09,ok,\nbad,ok,", "ok")).toEqual(["2026-12-07", "2026-12-09"]);
  });
});

describe("記事の置き場から入れる道（/api/lookback-publish）", () => {
  const wire = () => wireOf(source(), material()).wire;
  it("鍵が入っていない・短いときは、道が無い物として答える", async () => {
    const db = d1();
    expect((await handleLookbackPublish(post({}), { DB: db }, NOW)).status).toBe(404);
    expect((await handleLookbackPublish(post({}, "short"), { DB: db, LOOKBACK_PUBLISH_KEY: "short" }, NOW)).status).toBe(404);
    expect((await handleLookbackPublish(post({}), { LOOKBACK_PUBLISH_KEY: KEY }, NOW)).status).toBe(404);
  });
  it("鍵が違う・無いときは断り、何も入れない", async () => {
    const db = d1();
    const env = { DB: db, LOOKBACK_PUBLISH_KEY: KEY };
    const body = { station: "47893", date: "2026-12-07", article: wire() };
    expect((await handleLookbackPublish(post(body, "x".repeat(40)), env, NOW)).status).toBe(401);
    expect((await handleLookbackPublish(post(body, null), env, NOW)).status).toBe(401);
    expect((await handleLookbackPublish(post(body, KEY, "GET"), env, NOW)).status).toBe(405);
    expect((await readLookback(db, "47893", "2026-12-07")).article).toBeNull();
  });
  it("合う鍵と合う形なら入り、読む道から読める。下げることもできる", async () => {
    const db = d1();
    const env = { DB: db, LOOKBACK_PUBLISH_KEY: KEY };
    const r = await handleLookbackPublish(post({ station: "47893", date: "2026-12-07", article: wire() }), env, NOW);
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect((await readLookback(db, "47893", "2026-12-07")).article?.title).toBe("晴れて、23.5℃。");
    const gone = await handleLookbackPublish(post({ station: "47893", date: "2026-12-07", remove: true }), env, NOW);
    expect(await gone.json()).toEqual({ removed: true });
    expect((await readLookback(db, "47893", "2026-12-07")).article).toBeNull();
  });
  it("きょう・先の日、知らない地点、合わない形、読めない本文は入れない", async () => {
    const db = d1();
    const env = { DB: db, LOOKBACK_PUBLISH_KEY: KEY };
    const st = async (body: unknown) => (await handleLookbackPublish(post(body), env, NOW)).status;
    expect(await st({ station: "47893", date: "2026-12-26", article: wire() })).toBe(400);
    expect(await st({ station: "47893", date: "2027-01-01", article: wire() })).toBe(400);
    expect(await st({ station: "00000", date: "2026-12-07", article: wire() })).toBe(400);
    expect(await st({ station: "47893", date: "2026-12-07", article: { ...wire(), form: 1 } })).toBe(400);
    expect(await st("{")).toBe(400);
    expect(await st("x".repeat(50_000))).toBe(400);
  });
});

describe("画面の形の上限を、記事の検査でも見る", () => {
  it("上限を超えた所を、どこかと一緒に返す。上限ちょうどは通す", () => {
    const flow = (n: number) => [{ h: "あ".repeat(n), p: "x" }, { h: "夜", p: "y" }];
    const over = { ...source(), flow: flow(LOOKBACK_LIMITS.flowH + 1), sou: { ...source().sou, idea: "い".repeat(LOOKBACK_LIMITS.thinking + 1) } };
    expect(screenLimitsOf2(over).map((x: { where: string }) => x.where)).toEqual(["flow[0].h", "sou.idea"]);
    expect(readLookbackArticle(wireOf(over, material()).wire).ok).toBe(false);
    const edge = { ...source(), flow: flow(LOOKBACK_LIMITS.flowH), sou: { ...source().sou, idea: "い".repeat(LOOKBACK_LIMITS.thinking) } };
    expect(screenLimitsOf2(edge)).toEqual([]);
    expect(readLookbackArticle(wireOf(edge, material()).wire).ok).toBe(true);
  });
});
