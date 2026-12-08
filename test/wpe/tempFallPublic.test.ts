// 気温の下がりの公開の入口（shared/wpe/public.ts の tempFallOfDay・tempFallPublic、WPE M3b、12/8 設計審査・#863 実装審査 M3b-P01・P03・P04）。
// 1日の画面の気温グラフが使う。M3a（降水と気温低下の重なり）と同じ候補（tempFall.ts）・同じ入力の確かめ（dayInputs）を使う。
import { describe, expect, it, vi } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { isoOf } from "../../shared/wpe/grid";
import { rainCoolOfDay, TEMP_FALL_NAME, tempFallOfDay, tempFallPublic } from "../../shared/wpe/public";
import { seriesOfHours } from "../../shared/wpe/series";
import * as tempFall from "../../shared/wpe/tempFall";
import { runTempFall } from "../../shared/wpe/tempFall";

// M3a が実際に受け取った候補を記録する（M3b-P04：降水と組み合わせる前の候補で、不成立も含めて比べる）。
// runTempFall（M3b）は同じファイルの中の関数を直に呼ぶので、記録には入らない。
const seen = vi.hoisted(() => ({ calls: [] as unknown[] }));
vi.mock("../../shared/wpe/tempFall", async (orig) => {
  const m = await orig<typeof import("../../shared/wpe/tempFall")>();
  return { ...m, tempFallCandidates: (...a: Parameters<typeof m.tempFallCandidates>) => (seen.calls.push(m.tempFallCandidates(...a)), seen.calls.at(-1)) };
});

const row = (date: string, n: number, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n, type: "actual", provider: "JMA", raw: {}, quality: { temp: "normal", rain: "normal" }, ...o });
const rows = (date: string, temp: (h: number) => number | null, rain: (h: number) => number = () => 0) =>
  Array.from({ length: 24 }, (_, i) => row(date, i + 1, { ...(temp(i + 1) === null ? {} : { temp: temp(i + 1)! }), rain: rain(i + 1) }));
const FETCHED = Date.parse("2026-12-07T00:00:00Z");
const D = "2026-12-05";
const P = "2026-12-04";
const NOW = { now: "2026-12-07T10:00" };
const fixed = (r: WeatherRow[]) => ({ rows: r, fixed: true, fetchedAt: FETCHED });
// 12〜14時・13〜15時に 18 → 14℃（−4.0）、20時が欠測、前の日 23時 → 1時に 19 → 15℃（−4.0、日付をまたぐ）
const day = rows(D, (h) => (h === 1 ? 15 : h <= 13 ? 18 : h === 20 ? null : 14));
const prev = rows(P, (h) => (h === 23 ? 19 : 18));

describe("公開の入口：気温の下がり（temp.fallSharp@2、M3b）", () => {
  it("M3b-P01：確定した過去の高知の観測は入口を通る。研究で選んだ値（2時間・3.5℃）を定義から読んで照らし、検証状態は validated のまま", () => {
    const r = tempFallOfDay("47893", D, { prev: fixed(prev), day: fixed(day) }, NOW);
    expect(r.answer).toMatchObject({ ok: true, asset: TEMP_FALL_NAME, verification: "validated", effective: "validated", notes: [] });
    expect(r.result!.params).toEqual({ win: 2, maxFall: 3.5 });
    expect(r.fetchedAt).toBe("2026-12-07T09:00");
  });
  it("その日に終わる組をすべて返す：成立（日付をまたぐ組も、本来の観測間隔で）・不成立・不明（わけの構造）", () => {
    const r = tempFallOfDay("47893", D, { prev: fixed(prev), day: fixed(day) }, NOW).result!;
    expect(r.drops).toHaveLength(24);
    expect(r.drops.filter((x) => x.ok === true).map((x) => [x.start, x.end, x.d])).toEqual([
      ["2026-12-04T23:00", "2026-12-05T01:00", -4],
      ["2026-12-05T12:00", "2026-12-05T14:00", -4],
      ["2026-12-05T13:00", "2026-12-05T15:00", -4],
    ]);
    expect(r.drops.filter((x) => x.ok === null).map((x) => [x.start, x.end, x.missing])).toEqual([
      ["2026-12-05T18:00", "2026-12-05T20:00", [{ t: "2026-12-05T20:00", code: "absent" }]],
      ["2026-12-05T20:00", "2026-12-05T22:00", [{ t: "2026-12-05T20:00", code: "absent" }]],
    ]);
    expect(r.counts).toEqual({ fall: 3, no: 19, unknown: 2 });
    expect(r.complete).toBe(false);
    // 詳しく示す両端の値（M3b-D03）：前の日 23時 19℃ → 1時 15℃
    expect(r.evidence.map((e) => [e.t, e.v])).toEqual(expect.arrayContaining([["2026-12-04T23:00", 19], ["2026-12-05T01:00", 15]]));
  });
  it("確定していない日・取得の時刻が分からない日は断る。前の日が確定していなければ、前の日に頼る組は不明", () => {
    expect(tempFallOfDay("47893", D, { prev: fixed(prev), day: { ...fixed(day), fixed: false } }, NOW).answer).toMatchObject({ ok: false, refused: "data-use" });
    expect(tempFallOfDay("47893", D, { prev: fixed(prev), day: { rows: day, fixed: true } }, NOW).answer).toMatchObject({ ok: false });
    const r = tempFallOfDay("47893", D, { prev: { ...fixed(prev), fixed: false }, day: fixed(day) }, NOW).result!;
    expect(r.drops.filter((x) => x.ok === null).map((x) => x.start)).toEqual(expect.arrayContaining(["2026-12-04T23:00", "2026-12-05T00:00"]));
  });
  it("ほかの地点は、研究で確かめた範囲の外として断る", () => {
    expect(tempFallOfDay("44132", D, { prev: fixed(prev), day: fixed(day) }, NOW).answer).toMatchObject({ ok: false, refused: "out-of-scope" });
  });
  it("M3b-P03：対象の期間の終わりまで値が無いとき、少ない候補で「該当しない」にしない（欠けた時刻の組は不明）。系列が期間を覆わなければ走らない", () => {
    const short = rows(D, (h) => (h <= 20 ? 18 : null));
    const r = tempFallOfDay("47893", D, { prev: fixed(prev), day: fixed(short) }, NOW).result!;
    expect(r.drops).toHaveLength(24);
    expect(r.drops.filter((x) => x.ok === null).map((x) => x.end)).toEqual(["2026-12-05T21:00", "2026-12-05T22:00", "2026-12-05T23:00", "2026-12-06T00:00"]);
    expect(r.complete).toBe(false);
    const temp = seriesOfHours("hour.temp", [{ date: P, rows: prev }, { date: D, rows: day }], { from: `${P}T22:00`, to: `${D}T20:00` }, { where: "47893", fetchedAt: "2026-12-07T09:00" });
    expect(() => runTempFall(temp, { from: `${D}T00:00`, to: "2026-12-06T00:00" })).toThrow(/覆っていない/);
    expect(tempFallPublic(temp, { from: `${D}T00:00`, to: "2026-12-06T00:00" }, { dataUse: "past-observed", claimUse: "fact", ...NOW })).toEqual({ answer: expect.objectContaining({ ok: false, refused: "frame" }) });
  });
});

describe("M3a と M3b の一致（M3b-D01・P04：降水と組み合わせる前の気温の下がりの候補）", () => {
  it("同じ日について、M3a が受け取った候補と M3b の組は、成立・不成立・不明・変化量・わけまで同じ。M3a の数え方とも合う", () => {
    for (const rain of [() => 0, () => 1, (h: number) => (h === 14 ? 2 : 0)]) {
      const d = rows(D, (h) => (h === 1 ? 15 : h <= 13 ? 18 : h === 20 ? null : 14), rain);
      seen.calls.length = 0;
      const a = rainCoolOfDay("47893", D, { prev: fixed(prev), day: fixed(d) }, NOW);
      const b = tempFallOfDay("47893", D, { prev: fixed(prev), day: fixed(d) }, NOW);
      expect(seen.calls).toHaveLength(1);
      const got = (seen.calls[0] as tempFall.FallCandidate[]).map((x) => ({ start: isoOf(x.start), end: isoOf(x.end), d: x.d, ok: x.ok, ...(x.missing ? { why: tempFall.tempWhyText(x.missing), missing: x.missing } : {}) }));
      expect(got).toEqual(b.result!.drops);
      const c = a.traced!.result.counts;
      expect([c.drops, c.dropUnknown]).toEqual([b.result!.counts.fall, b.result!.counts.unknown]);
      // M3a に出た気温の側は、M3b の組と同じ
      for (const p of [...a.traced!.result.matches, ...a.traced!.result.unknown]) {
        const m = b.result!.drops.find((x) => x.start === p.drop.start && x.end === p.drop.end)!;
        expect([p.drop.d, p.drop.ok, p.drop.missing, p.drop.why]).toEqual([m.d, m.ok, m.missing, m.why]);
      }
    }
  });
});
