// 公開の入口（shared/wpe/public.ts、WPE M3a）：降水と気温の下がりの重なり（recipe.rainCool@1）を、実際の行から作った系列で、
// 入口を通して走らせる。断ったら結果を返さない。公開の印と、材料をこの中でだけ使うこと（componentOf）を確かめる。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { assetsOf } from "../../shared/wpe/assets";
import { checkUse } from "../../shared/wpe/gate";
import { RAIN_COOL_NAME, rainCoolPublic } from "../../shared/wpe/public";
import { rainCoolComponentParams, runRainCool } from "../../shared/wpe/rainCool";
import { type HourDay, seriesOfHours } from "../../shared/wpe/series";

const row = (date: string, n: number, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n, type: "actual", provider: "JMA", raw: {}, quality: { temp: "normal", rain: "normal" }, ...o });
const day = (date: string, temp: (h: number) => number, rain: (h: number) => number = () => 0, o: Partial<WeatherRow> = {}): HourDay => ({
  date,
  rows: Array.from({ length: 24 }, (_, i) => row(date, i + 1, { temp: temp(i + 1), rain: rain(i + 1), ...o })),
});
const DAY = { from: "2026-12-05T00:00", to: "2026-12-06T00:00" };
const WITH_PREV = { from: "2026-12-04T22:00", to: "2026-12-06T00:00" };
const prev = day("2026-12-04", () => 18);
const today = day("2026-12-05", (h) => (h <= 13 ? 18 : h === 14 ? 16 : 13.8), (h) => (h === 15 ? 8.5 : h === 14 ? 2 : 0));
const series = (days: { prev: HourDay; today: HourDay }, where = "47893", fetchedAt = "2026-12-07T09:00") => ({
  rain: seriesOfHours("hour.rain", [days.today], DAY, { where, fetchedAt }),
  temp: seriesOfHours("hour.temp", [days.prev, days.today], WITH_PREV, { where, fetchedAt }),
});
const REQ = { dataUse: "past-observed" as const, claimUse: "fact" as const, now: "2026-12-07T10:00" };

describe("公開の入口：降水と気温の下がりの重なり", () => {
  it("確定した過去の高知の観測：入口を通り、重なりと由来（本番＝traceable、構成資産と実際の値）が返る。結果は入口を通さない実行と同じ", () => {
    const { rain, temp } = series({ prev, today });
    const r = rainCoolPublic(rain, temp, DAY, REQ);
    expect(r.answer).toMatchObject({ ok: true, asset: RAIN_COOL_NAME, verification: "provisional", effective: "provisional", notes: [] });
    expect(r.traced!.result).toEqual(runRainCool(rain, temp, DAY));
    expect(r.traced!.result).toMatchObject({ state: "match", complete: true, matches: [{ drop: { d: -4.2 } }] });
    expect(r.traced!.provenance).toMatchObject({ asset: RAIN_COOL_NAME, params: { rainAt: 0.5, lag: 0 }, reproducibility: { kind: "traceable" } });
    expect(r.traced!.provenance.components).toEqual(expect.arrayContaining([{ asset: "temp.fallSharp@2", kind: "pattern", params: { win: 2, maxFall: 3.5 } }]));
    expect(r.traced!.provenance.inputs.map((i) => [i.name, i.origin, i.source?.id, i.where])).toEqual([
      ["rain", "obs", "jma.hourly", "47893"],
      ["temp", "obs", "jma.hourly", "47893"],
    ]);
  });

  it("断ったら結果を返さない：取得より前に終わっていない日（今日の途中）・予報・ほかの地点・ほかの取得元", () => {
    const early = series({ prev, today }, "47893", "2026-12-05T16:00");
    expect(rainCoolPublic(early.rain, early.temp, DAY, REQ)).toEqual({ answer: expect.objectContaining({ ok: false, refused: "data-use" }) });
    const fc = { prev: day("2026-12-04", () => 18, () => 0, { type: "forecast" }), today: day("2026-12-05", () => 18, () => 0, { type: "forecast" }) };
    const f = series(fc);
    expect(rainCoolPublic(f.rain, f.temp, DAY, REQ)).toEqual({ answer: expect.objectContaining({ ok: false, refused: "data-use" }) });
    const other = series({ prev, today }, "47898");
    expect(rainCoolPublic(other.rain, other.temp, DAY, REQ)).toEqual({ answer: expect.objectContaining({ ok: false, refused: "out-of-scope", why: expect.stringContaining("47898") }) });
    const amedas = { prev, today: { ...today, rows: today.rows.map((r) => ({ ...r, provider: "JMA-amedas" })) } };
    const a = series(amedas);
    expect(rainCoolPublic(a.rain, a.temp, DAY, REQ)).toEqual({ answer: expect.objectContaining({ ok: false, refused: "out-of-scope" }) });
  });

  it("振る舞い：断ったときは計算を走らせない（走らせると投げる入力でも、断りだけが返る。M3a 第1回実装審査 6 章）", () => {
    const fc = { prev: day("2026-12-04", () => 18, () => 0, { type: "forecast" }), today: day("2026-12-05", () => 18, () => 0, { type: "forecast" }) };
    const f = series(fc);
    const bad = { from: "2026-12-05T00:30", to: "2026-12-06T00:00" }; // 格子にそろわない対象の期間：走らせれば runRainCool が投げる
    expect(() => runRainCool(f.rain, f.temp, bad)).toThrow();
    expect(rainCoolPublic(f.rain, f.temp, bad, REQ)).toEqual({ answer: expect.objectContaining({ ok: false, refused: "data-use" }) });
  });

  it("公開したのは組み合わせと、研究済みの型 temp.fallSharp@2（12/8 M3b）だけ。段 2 の演算は、許した資産の中でだけ使う", () => {
    const list = assetsOf();
    const meta = (n: string) => list.find((a) => a.name === n)!.meta!;
    expect(meta(RAIN_COOL_NAME)).toMatchObject({ published: true, verification: "provisional" });
    expect(meta("temp.fallSharp@2")).toMatchObject({ published: true, verification: "validated", componentOf: [RAIN_COOL_NAME] });
    for (const n of ["temp.change@2", "series.features@4"]) expect(meta(n), n).toMatchObject({ published: false, componentOf: expect.arrayContaining([RAIN_COOL_NAME]) });
    // temp.change@2 は temp.fallSharp@2 の材料としても許すが、直接は公開しない
    expect(meta("temp.change@2").componentOf).toEqual([RAIN_COOL_NAME, "temp.fallSharp@2"]);
    const { temp } = series({ prev, today });
    expect(checkUse("temp.change@2", { channel: "public", dataUse: "past-observed", claimUse: "fact", inputs: [temp], now: REQ.now })).toMatchObject({ ok: false });
    // 入口が渡す構成資産の値は、研究で選んだ値と同じ
    expect(rainCoolComponentParams()).toEqual({ "temp.fallSharp@2": { win: 2, maxFall: 3.5 }, "temp.change@2": { win: 2 } });
  });
});
