// 空の読みもの「立春」（第 2 話、下書き）の文の事実を、計算と平年値で照らす（冬至の toji-facts と同じ考え）。
// 文の言葉（「同じくらい」「四月の半ば」「五月に入ってから」など）が指す範囲をここに置き、全部の地点・全部の年で成り立つことを見る。
import { describe, expect, it } from "vitest";
import stationList from "../../shared/stations.json";
import { solarAltitude, solarNoon, solarTimes, stationLatLon } from "../../shared/sunTimes";
import { termsOfYear } from "../../src/koyomi/koyomiNow";
import { addDays } from "../../src/reading/playFigs";
import { RISSHUN, RISSHUN_DAYS as D } from "../../src/reading/risshun";
import { noonSeries, warmSeries } from "../../src/reading/risshunFigs";
import { RISSHUN_NORMALS } from "../../src/reading/risshunNormals";
import { refsOf, sentencesOf } from "../../src/reading/toji";

const termDate = (y: number, ja: string) => termsOfYear(y)!.find((t) => t.ja === ja)!.date;
const all = (stationList as { blockNo: string; name: string }[]).map((s) => ({ name: s.name, at: stationLatLon(s.blockNo) }));
const len = (d: string, at: { lat: number; lon: number }) => {
  const { rise, set } = solarTimes(d, at.lat, at.lon);
  return set - rise;
};
const noonAlt = (d: string, at: { lat: number; lon: number }) => solarAltitude(d, solarNoon(d, at.lon), at.lat, at.lon);

describe("立春の読みもの：空の計算", () => {
  it("くらべる日は暦要項の表と同じ", () => {
    expect([termDate(2026, "立冬"), termDate(2026, "冬至"), termDate(2027, "立春")]).toEqual([D.ritto, D.toji, D.risshun]);
  });
  it("全部の地点・2025〜2027 年：昼の差は 1 分以内、真昼の高さはほぼ同じで冬至はそれより低い、翌日は 1〜3 分ほど短く／長くなる、日の出と日の入りは 30 分ほどあと", () => {
    const bad: string[] = [];
    expect(all.filter((s) => !s.at)).toEqual([]);
    for (const { name, at } of all)
      for (const y of [2025, 2026, 2027]) {
        const a = termDate(y - 1, "立冬");
        const b = termDate(y, "立春");
        const dec = termDate(y - 1, "冬至");
        const ok =
          Math.abs(len(a, at!) - len(b, at!)) <= 1 &&
          Math.abs(noonAlt(a, at!) - noonAlt(b, at!)) <= 0.1 &&
          noonAlt(dec, at!) < noonAlt(b, at!) - 5 &&
          [len(a, at!) - len(addDays(a, 1), at!), len(addDays(b, 1), at!) - len(b, at!)].every((m) => m >= 1 && m <= 3) &&
          [solarTimes(b, at!.lat, at!.lon).rise - solarTimes(a, at!.lat, at!.lon).rise, solarTimes(b, at!.lat, at!.lon).set - solarTimes(a, at!.lat, at!.lon).set].every((m) => m >= 29 && m <= 32);
        if (!ok) bad.push(`${name} ${y}`);
      }
    expect(bad).toEqual([]);
  });
});

describe("立春の読みもの：平年の気温（7 つの町）", () => {
  const towns = RISSHUN_NORMALS.map((n) => ({ n, s: warmSeries(n) }));
  const at = (s: ReturnType<typeof warmSeries>, d: string) => s.list.find((x) => x.date === d)!.t;
  it("7 つの町、11 月 1 日〜5 月 31 日の 212 日がそろう", () => {
    expect(towns).toHaveLength(7);
    for (const { n, s } of towns) {
      expect(n.t, n.town).toHaveLength(212);
      expect(s.list.every((x) => Number.isInteger(x.t) && Number.isFinite(x.len)), n.town).toBe(true);
    }
  });
  it("どの町も、立春は冬至の日より寒く、いちばん寒いころとほとんど変わらない（0.5℃ 以内）", () => {
    for (const { n, s } of towns) {
      expect(at(s, D.risshun), n.town).toBeLessThan(at(s, D.toji));
      expect(at(s, D.risshun) - Math.min(...n.t), n.town).toBeLessThanOrEqual(5);
    }
  });
  it("立冬の値へ戻るのは、早い町で四月の半ば、遅い町で五月に入ってから。戻ったあとは下回らない", () => {
    const back = towns.map(({ s }) => s.list[s.back]!.date).sort();
    expect(back[0]! >= "2027-04-11" && back[0]! <= "2027-04-20", back[0]).toBe(true);
    expect(back.at(-1)! >= "2027-05-01" && back.at(-1)! <= "2027-05-10", back.at(-1)).toBe(true);
    for (const { n, s } of towns) expect(s.list.slice(s.back).every((x) => x.t >= s.list[s.ritto]!.t), n.town).toBe(true);
  });
  it("東京・大阪・高知は、桜の満開の平年日（補足の日）にまだ届いていない", () => {
    const note = RISSHUN.notes.find((x) => x.id === "no-04")!.text;
    const days = [...note.matchAll(/(東京|大阪|高知)\D*(\d+)\D+(\d+)/g)].map((m) => [m[1]!, `2027-${m[2]!.padStart(2, "0")}-${m[3]!.padStart(2, "0")}`] as const);
    expect(days.map((d) => d[0])).toEqual(["東京", "大阪", "高知"]);
    for (const [town, d] of days) {
      const { s } = towns.find((x) => x.n.town === town)!;
      expect(at(s, d), `${town} ${d}`).toBeLessThan(s.list[s.ritto]!.t);
    }
  });
});

describe("立春の読みもの：図と台帳", () => {
  it("図 1：真昼の太陽は立冬から低くなり、冬至でいちばん低く、立春へ高くなる", () => {
    const s = noonSeries();
    for (let i = s.ritto; i < s.toji - 1; i++) expect(s.list[i + 1]!.alt, s.list[i]!.date).toBeLessThan(s.list[i]!.alt);
    for (let i = s.toji + 1; i < s.risshun; i++) expect(s.list[i + 1]!.alt, s.list[i]!.date).toBeGreaterThan(s.list[i]!.alt);
    expect(s.list[s.toji]!.alt).toBeCloseTo(Math.min(...s.list.map((x) => x.alt)), 2);
  });
  it("文の番号は重ならず、資料の番号は出典の表にある。問いの答えは本文か補足の文にある", () => {
    const ids = sentencesOf(RISSHUN).map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const src = new Set(RISSHUN.sources.map((s) => s.id));
    expect(sentencesOf(RISSHUN).flatMap((s) => refsOf(s)).filter((r) => !src.has(r))).toEqual([]);
    expect(RISSHUN.questions.flatMap((q) => q.answers ?? []).filter((x) => !ids.includes(x))).toEqual([]);
  });
  it("一年のいつでも開けるので「今日・明日・昨日」を言わない。補足は 500 字まで", () => {
    const text = [...sentencesOf(RISSHUN).map((s) => s.text), ...RISSHUN.questions.flatMap((q) => [q.q, q.a])];
    expect(text.filter((t) => /今日|明日|昨日|きょう|あした|きのう/.test(t))).toEqual([]);
    expect(RISSHUN.notes.reduce((n, x) => n + x.text.length, 0)).toBeLessThanOrEqual(500);
  });
});
