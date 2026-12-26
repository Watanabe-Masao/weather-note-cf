// きのうの振り返りの記事を、記事の置き場から入れる道（worker/src/lookbackPublish.ts）と、
// 置き場の形を画面の形へ変える道具（scripts/lookback-wire-lib.mjs）。
import { describe, expect, it } from "vitest";
import { LOOKBACK_LIMITS, readLookbackArticle } from "../shared/lookback";
// @ts-expect-error 型の無い .mjs
import { SCREEN_LIMITS, screenLimitsOf } from "../scripts/lookback-check-lib.mjs";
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
  title: ["上の題", "2行目"],
  lead: "上の段の書き出し。",
  s: [{ h: "朝", p: ["朝は晴れ。"], tbl: { h: "朝の表", cols: ["", "a"], rows: [["x", "b"]], note: "注" } }],
  rows: ["wind", "dew", "hum", "wind"],
  yo: { hero: ["予報", "20℃", "実際", "23.5℃"], lead: "予報は「晴れ」。", s: [{ h: "気温", p: ["3.5℃高い。"] }] },
  sou: ["こう考えると、つじつまが合います。"],
  end: "次の日も晴れ。",
  calc: ["3.5℃：23.5−20"],
  k: { title: ["晴れて、", "23.5℃。"], pair: [["最高", "23.5℃", "予報 20℃"]], line: "晴れた一日。" },
});
const material = () => ({
  date: "2026-12-07",
  hours: {
    weather: Array.from({ length: 24 }, (_, i) => (i === 0 ? null : i < 6 ? "快晴" : i < 12 ? "薄曇" : i === 12 ? "雷" : i === 13 ? "みぞれ" : "雨")),
    temp: Array.from({ length: 24 }, (_, i) => (i === 3 ? null : 10 + i / 10)),
    rain: Array.from({ length: 24 }, (_, i) => (i > 13 ? 0.5 : 0)),
    sun: Array.from({ length: 24 }, (_, i) => (i < 6 ? null : 0.5)),
    dew: Array.from({ length: 24 }, () => 5.5),
    wind: Array.from({ length: 24 }, () => 2.1),
    direction: Array.from({ length: 24 }, (_, i) => (i === 0 ? "静穏" : "西南西")),
    pressure: Array.from({ length: 24 }, () => 1020.1),
  },
});
const post = (body: unknown, key: string | null = KEY, method = "POST") =>
  new Request("https://example.test/api/lookback-publish", {
    method,
    headers: key === null ? {} : { authorization: `Bearer ${key}` },
    ...(method === "POST" ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}),
  });

describe("置き場の形を、画面の形へ変える（lookback-wire-lib）", () => {
  it("文は変えずに移し、画面の形の確かめを通る", () => {
    const r = wireOf(source(), material());
    expect(r.ok).toBe(true);
    expect(r.station).toBe("47893");
    expect(r.wire.title).toEqual(["晴れて、", "23.5℃。"]);
    expect(r.wire.entry).toBe("予報は「晴れ」。");
    expect(r.wire.sections).toEqual([{ h: "朝", p: ["朝は晴れ。"], table: { h: "朝の表", cols: ["", "a"], rows: [["x", "b"]], note: "注" } }]);
    // 図の段：日照をいつも先に、そのあとに記事が選んだ段（材料に無い hum は作らない）
    expect(r.wire.day.rows.map((x: { key: string }) => x.key)).toEqual(["sun", "wind", "dew"]);
    expect(r.wire.day.rows[1].dir.slice(0, 2)).toEqual(["静穏", "西南西"]);
    expect(r.wire.forecast).toEqual({ lead: "予報は「晴れ」。", sections: [{ h: "気温", p: ["3.5℃高い。"] }] });
    expect(r.wire.thinking).toEqual(["こう考えると、つじつまが合います。"]);
    expect(r.wire.after).toBe("次の日も晴れ。");
    expect(r.wire.day.sky.slice(0, 2)).toEqual([null, "clear"]);
    expect(r.wire.day.sky.slice(11, 15)).toEqual(["cloud", "thunder", "snow", "rain"]);
    expect(r.wire.day.temp[3]).toBeNull();
    expect(readLookbackArticle(r.wire).ok).toBe(true);
  });
  it("足りない物があれば、作らずにわけを返す", () => {
    expect(wireOf(source(), { ...material(), date: "2026-12-08" })).toMatchObject({ ok: false });
    expect(wireOf({ ...source(), k: undefined }, material())).toMatchObject({ ok: false });
    expect(wireOf(source(), { date: "2026-12-07", hours: { ...material().hours, temp: [1] } })).toMatchObject({ ok: false });
    expect(wireOf(null, material())).toMatchObject({ ok: false });
    expect(wireOf(source(), null)).toMatchObject({ ok: false });
  });
  it("予報の段・仮説の段・あとの一行が無い記事は、その項目を作らない", () => {
    const r = wireOf({ ...source(), yo: undefined, sou: [], end: "" }, material());
    expect(r.ok).toBe(true);
    expect("entry" in r.wire || "forecast" in r.wire || "thinking" in r.wire || "after" in r.wire).toBe(false);
    expect(readLookbackArticle(r.wire).ok).toBe(true);
  });
  it("天気の欄の言葉を 5 つにまとめる", () => {
    expect([skyOf("晴"), skyOf("曇"), skyOf("雨"), skyOf("雪"), skyOf("雷"), skyOf(""), skyOf(undefined), skyOf("×")]).toEqual(["clear", "cloud", "rain", "snow", "thunder", null, null, null]);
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
    expect((await readLookback(db, "47893", "2026-12-07")).article?.title).toEqual(["晴れて、", "23.5℃。"]);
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
    expect(await st({ station: "47893", date: "2026-12-07", article: { ...wire(), form: 2 } })).toBe(400);
    expect(await st("{")).toBe(400);
    expect(await st("x".repeat(50_000))).toBe(400);
  });
});

describe("画面の形の上限を、記事の検査でも見る", () => {
  it("検査の数は、画面の形の正本（shared/lookback.ts）と同じ", () => {
    expect(SCREEN_LIMITS).toEqual({ ...LOOKBACK_LIMITS });
  });
  it("上限を超えた見出し・段落を、どこかと一緒に返す。上限ちょうどは通す", () => {
    const over = { ...source(), yo: { ...source().yo, s: [{ h: "あ".repeat(LOOKBACK_LIMITS.heading + 1), p: ["x"] }] }, sou: ["い".repeat(LOOKBACK_LIMITS.paragraph + 1)] };
    expect(screenLimitsOf(over).map((x: { where: string }) => x.where)).toEqual(["yo.s[0].h", "sou[0]"]);
    expect(readLookbackArticle(wireOf(over, material()).wire).ok).toBe(false);
    const edge = { ...source(), yo: { ...source().yo, s: [{ h: "あ".repeat(LOOKBACK_LIMITS.heading), p: ["x"] }] }, sou: ["い".repeat(LOOKBACK_LIMITS.paragraph)] };
    expect(screenLimitsOf(edge)).toEqual([]);
    expect(readLookbackArticle(wireOf(edge, material()).wire).ok).toBe(true);
  });
});
