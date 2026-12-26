// きのうの振り返り（毎日の読み物）：入れる・読む・下げる（worker/src/lookback.ts）と、形の確かめ（shared/lookback.ts）。
import { describe, expect, it } from "vitest";
import { type LookbackArticle, readLookbackArticle } from "../shared/lookback";
import { listLookback, putLookback, readLookback, removeLookback } from "../worker/src/lookback";
import { d1 } from "./d1";

const article = (): LookbackArticle => ({
  form: 1,
  title: ["朝は降り続く雨。", "夕方から晴れて、乾いた夜。"],
  pair: [
    ["雨（6時から12時）", "16.0mm", "うち8時から11時に13.0mm"],
    ["晴れ（16時から23時）", "8回", "日照は15時から17時に0.9時間"],
  ],
  line: "雨、くもり、晴れの順に空が入れ替わった一日。",
  sections: [{ h: "未明：くもり、ときどき弱い雨", p: ["気温は11℃前後のまま。"] }],
  forecast: { lead: "予報は「雨、昼過ぎからくもり」。", sections: [] },
  day: { sky: Array.from({ length: 24 }, (_, i) => (i < 12 ? "rain" : "clear")), temp: Array.from({ length: 24 }, () => 11.1), rain: Array.from({ length: 24 }, (_, i) => (i === 3 ? null : 0)) },
});

describe("記事の形（shared/lookback.ts）", () => {
  it("合う形は通し、知らない項目は捨てる", () => {
    const r = readLookbackArticle({ ...article(), secret: "x" });
    expect(r.ok).toBe(true);
    if (r.ok) expect("secret" in r.article).toBe(false);
  });
  it("合わない形は、どこが合わないかを返す", () => {
    const bad = (patch: Record<string, unknown>) => readLookbackArticle({ ...article(), ...patch });
    expect(bad({ form: 2 })).toMatchObject({ ok: false });
    expect(bad({ title: [] })).toEqual({ ok: false, why: "title" });
    expect(bad({ title: ["a", "b", "c"] })).toEqual({ ok: false, why: "title" });
    expect(bad({ line: "" })).toEqual({ ok: false, why: "line" });
    expect(bad({ pair: [["a", "b"]] })).toEqual({ ok: false, why: "pair" });
    expect(bad({ sections: [{ h: "x", p: [1] }] })).toEqual({ ok: false, why: "sections" });
    expect(bad({ day: { ...article().day, sky: article().day.sky.slice(1) } })).toEqual({ ok: false, why: "day.sky" });
    expect(bad({ day: { ...article().day, sky: article().day.sky.map(() => "fog") } })).toEqual({ ok: false, why: "day.sky" });
    expect(bad({ day: { ...article().day, rain: article().day.rain.map(() => -1) } })).toMatchObject({ ok: false });
    expect(readLookbackArticle(null)).toMatchObject({ ok: false });
  });
  it("大きすぎる記事は通さない", () => {
    const big = article();
    big.sections = Array.from({ length: 12 }, () => ({ h: "h", p: Array.from({ length: 8 }, () => "あ".repeat(1200)) }));
    expect(readLookbackArticle(big)).toEqual({ ok: false, why: "大きすぎます" });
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
    const next = { ...article(), line: "直した一文。" };
    await putLookback(db, "47893", "2026-11-24", next, 2);
    expect((await readLookback(db, "47893", "2026-11-24")).article?.line).toBe("直した一文。");
    expect(await putLookback(db, "47893", "2026-11-24", { ...article(), line: "" }, 3)).toEqual({ ok: false, why: "line" });
    expect((await readLookback(db, "47893", "2026-11-24")).article?.line).toBe("直した一文。");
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
