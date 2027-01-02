// 空の読みもの「立春」（第 2 話、下書き）の文の事実を、計算と平年値で照らす（冬至の toji-facts と同じ考え）。
// 文の言葉（「同じくらい」「四月の半ば」「五月に入ってから」など）が指す範囲をここに置き、全部の地点・全部の年で成り立つことを見る。
import { describe, expect, it } from "vitest";
import stationList from "../../shared/stations.json";
import { solarAltitude, solarNoon, solarTimes, stationLatLon } from "../../shared/sunTimes";
import { termsOfYear } from "../../src/koyomi/koyomiNow";
import { addDays } from "../../src/reading/playFigs";
import { RISSHUN, RISSHUN_DAYS as D } from "../../src/reading/risshun";
import { noonSeries, warmSeries } from "../../src/reading/risshunFigs";
import { RISSHUN_READING } from "../../src/reading/RisshunSheet";
import { RISSHUN_NORMALS, RISSHUN_REST_MIN } from "../../src/reading/risshunNormals";
import { refsOf, sentencesOf } from "../../src/reading/toji";

const termDate = (y: number, ja: string) => termsOfYear(y)!.find((t) => t.ja === ja)!.date;
const all = (stationList as { blockNo: string; name: string }[]).map((s) => ({ name: s.name, at: stationLatLon(s.blockNo) }));
const len = (d: string, at: { lat: number; lon: number }) => {
  const { rise, set } = solarTimes(d, at.lat, at.lon);
  return set - rise;
};
const noonAlt = (d: string, at: { lat: number; lon: number }) => solarAltitude(d, solarNoon(d, at.lon), at.lat, at.lon);

type Case = { at: { lat: number; lon: number }; a: string; dec: string; b: string };
// 間の日（立冬と冬至、冬至と立春のまん中あたり）
const between = (x: string, y: string) => addDays(x, Math.round((Date.parse(y) - Date.parse(x)) / 86400000 / 2));
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const range = (a: string, b: string) => Array.from({ length: days(a, b) + 1 }, (_, i) => addDays(a, i));
const sun = (d: string, at: { lat: number; lon: number }) => ({ noon: solarNoon(d, at.lon), ...solarTimes(d, at.lat, at.lon) });
/** 立春 − 立冬（分）：真昼・日の出・日の入り */
const later = ({ at, a, b }: Case) => (["noon", "rise", "set"] as const).map((k) => sun(b, at)[k] - sun(a, at)[k]);
/** 冬至の日から次の日までの、真昼の遅れ（秒） */
const drift = ({ at, dec }: Case) => (solarNoon(addDays(dec, 1), at.lon) - solarNoon(dec, at.lon)) * 60;
/** 真昼が一年（前の年の 7 月から）でいちばん遅い日 */
const latestNoon = ({ at, b }: Case) =>
  range(`${Number(b.slice(0, 4)) - 1}-07-01`, `${b.slice(0, 4)}-06-30`).reduce((p, d) => (solarNoon(d, at.lon) > solarNoon(p, at.lon) ? d : p));
/** 立春のあと、日の出が立冬の時刻へ戻る最初の日 */
const riseBack = ({ at, a, b }: Case) => range(b, addDays(b, 90)).find((d) => sun(d, at).rise <= sun(a, at).rise)!;

/** 計算の文（src/reading/risshun.ts）の判定。名前は文の支えの id と同じ */
const PREDICATES: Record<string, (c: Case) => boolean> = {
  daylight_same: ({ at, a, b }) => Math.abs(len(a, at) - len(b, at)) <= 1,
  noon_altitude_same: ({ at, a, dec, b }) => Math.abs(noonAlt(a, at) - noonAlt(b, at)) <= 0.1 && noonAlt(dec, at) < noonAlt(b, at) - 5,
  // 真昼の高さも昼の長さも、冬至へ向かって小さくなり、冬至を過ぎると大きくなる
  turns_at_solstice: ({ at, a, dec, b }) =>
    [noonAlt, len].every((f) => {
      const v = [a, between(a, dec), dec, between(dec, b), b].map((d) => f(d, at));
      return v[0]! > v[1]! && v[1]! > v[2]! && v[2]! < v[3]! && v[3]! < v[4]!;
    }),
  next_day: ({ at, a, b }) => [len(a, at) - len(addDays(a, 1), at), len(addDays(b, 1), at) - len(b, at)].every((m) => m >= 1 && m <= 3),
  // 三十分ほど：真昼も日の出も日の入りも
  half_hour_later: (c) => later(c).every((m) => m >= 29 && m <= 32),
  // 立冬から立春まで、真昼は 1 日も早まらない。冬至のころは 1 日に 30 秒ほど
  noon_drifts_later: (c) => {
    const v = range(c.a, c.b).map((d) => solarNoon(d, c.at.lon));
    return v.every((x, i) => i === 0 || x > v[i - 1]!) && Math.abs(drift(c) - 30) <= 1;
  },
  // 一週間ほどあと（6〜8 日）にいちばん遅く、そこからひと月は毎日早まる
  noon_turns_after: (c) => {
    const top = latestNoon(c);
    const v = range(top, addDays(top, 30)).map((d) => solarNoon(d, c.at.lon));
    return days(c.b, top) >= 6 && days(c.b, top) <= 8 && v.every((x, i) => i === 0 || x < v[i - 1]!);
  },
  // 日の出は立春の前にいちばん遅くなり、立春ではもう早まっている。立冬の時刻へ戻るのは二月の末（21 日〜）から三月の半ば（〜20 日）
  sunrise_returns: (c) => {
    const rise = (d: string) => sun(d, c.at).rise;
    const last = range(c.a, addDays(c.b, 30)).reduce((p, d) => (rise(d) > rise(p) ? d : p));
    const back = riseBack(c).slice(5);
    return last < c.b && rise(addDays(c.b, 1)) < rise(c.b) && back >= "02-21" && back <= "03-20";
  },
};

describe("立春の読みもの：空の計算", () => {
  it("本文が言う立春の日時は、アプリの暦要項の写しと同じ", () => {
    const t = termsOfYear(2027)!.find((x) => x.ja === "立春")!;
    const [m, d, hh, mm] = [t.date.slice(5, 7), t.date.slice(8, 10), t.at.slice(0, 2), t.at.slice(3, 5)].map(Number);
    const text = sentencesOf(RISSHUN).find((x) => x.id === "ko-05")!.text.replace(/\s/g, "");
    expect(text).toContain(`2027年の立春は、${m}月${d}日の${hh}時${mm}分`);
  });
  it("くらべる日は暦要項の表と同じ", () => {
    expect([termDate(2026, "立冬"), termDate(2026, "冬至"), termDate(2027, "立春")]).toEqual([D.ritto, D.toji, D.risshun]);
  });
  it("全部の地点・2025〜2027 年：計算の文の判定（昼の差は 1 分以内、真昼の高さは同じくらいで冬至はそれより低い、冬至で折り返す、翌日は 1〜3 分ほど、真昼の遅れと日の出の戻り）", () => {
    const bad: string[] = [];
    expect(all.filter((s) => !s.at)).toEqual([]);
    expect(RISSHUN.notes.find((n) => n.id === "no-01")!.text).toMatch(new RegExp(`${all.length}\\s地点`));
    for (const { name, at } of all)
      for (const y of [2025, 2026, 2027]) {
        const c: Case = { at: at!, a: termDate(y - 1, "立冬"), dec: termDate(y - 1, "冬至"), b: termDate(y, "立春") };
        for (const [id, ok] of Object.entries(PREDICATES)) if (!ok(c)) bad.push(`${id} ${name} ${y}`);
      }
    expect(bad).toEqual([]);
  });
  it("補足 no-02 の数（30〜31 分、約 30 秒、2 月 11 日ごろ、21〜39 日あと）は、全部の地点・年の計算の端と同じ", () => {
    const cases = all.flatMap(({ at }) => [2025, 2026, 2027].map((y): Case => ({ at: at!, a: termDate(y - 1, "立冬"), dec: termDate(y - 1, "冬至"), b: termDate(y, "立春") })));
    const note = RISSHUN.notes.find((n) => n.id === "no-02")!.text.replace(/\s/g, "");
    const ends = (v: number[]) => `${Math.round(Math.min(...v))}〜${Math.round(Math.max(...v))}`;
    expect(note).toContain(`どれも立春のほうが${ends(cases.flatMap(later))}分遅く`);
    expect(new Set(cases.map((c) => Math.round(drift(c))))).toEqual(new Set([Number(note.match(/約(\d+)秒/)![1])]));
    const tops = cases.map((c) => latestNoon(c).slice(5));
    const [m, d] = note.match(/いちばん遅い日は(\d+)月(\d+)日ごろ/)!.slice(1).map(Number);
    for (const t of new Set(tops)) expect(Math.abs(days(`2027-0${m}-${d}`, `2027-${t}`)), t).toBeLessThanOrEqual(1);
    expect(note).toContain(`立春の${ends(cases.map((c) => days(c.b, riseBack(c))))}日あと`);
  });
  it("2027 年の八十八夜・二百十日は立春を 1 日目に数えた日、二月の最初の午の日は十二支の順と同じ", () => {
    const note = (id: string) => RISSHUN.notes.find((n) => n.id === id)!.text.replace(/\s/g, "");
    const md = (d: string) => `${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日`;
    expect(note("no-05")).toContain(`2027年は${md(addDays(D.risshun, 87))}と${md(addDays(D.risshun, 209))}`);
    // 十二支：ユリウス通日 + 1 を 12 で割った余り（0 が子、6 が午）。2000-01-01（通日 2451545）は戊午の日
    const branch = (d: string) => (2451545 + days("2000-01-01", d) + 1) % 12;
    expect(branch("2000-01-01")).toBe(6);
    expect(note("no-07")).toContain(`2027年は${md(range("2027-02-01", "2027-02-28").find((d) => branch(d) === 6)!)}`);
  });
  it("計算の文の判定は、どれも試験にある。試験の判定は、どれも本文で使う", () => {
    const used = new Set(
      sentencesOf(RISSHUN)
        .filter((x) => x.kind === "計算")
        .flatMap((x) => (x.support ?? []).map((u) => u.id)),
    );
    expect(used.size).toBeGreaterThan(0);
    expect([...used].filter((id) => !(id in PREDICATES))).toEqual([]);
    expect(Object.keys(PREDICATES).filter((id) => !used.has(id))).toEqual([]);
  });
});

describe("立春の読みもの：平年の気温（7 つの町）", () => {
  const towns = RISSHUN_NORMALS.map((n) => ({ n, s: warmSeries(n) }));
  const at = (s: ReturnType<typeof warmSeries>, d: string) => s.list.find((x) => x.date === d)!.t;
  it("補足が言う立冬の日は、図 2 が立冬の値に使う日と同じ", () => {
    const [m, d] = [Number(D.ritto.slice(5, 7)), Number(D.ritto.slice(8, 10))];
    expect(RISSHUN.notes.find((n) => n.id === "no-03")!.text).toMatch(new RegExp(`立冬の値は\\s?${D.ritto.slice(0, 4)}\\s年の立冬（${m}\\s月\\s${d}\\s日）の平年値`));
    for (const { s } of towns) expect(s.list[s.ritto]!.date).toBe(D.ritto);
  });
  it("7 つの町、11 月 1 日〜5 月 31 日の 212 日がそろう", () => {
    expect(towns).toHaveLength(7);
    // そろっているか：町は重ならず、地点の番号は地点の表にあり、写しは 11 月 1 日から 5 月 31 日まで
    expect(new Set(towns.map(({ n }) => n.town)).size).toBe(7);
    expect(new Set(towns.map(({ n }) => n.blockNo)).size).toBe(7);
    expect(towns.filter(({ n }) => !(stationList as { blockNo: string }[]).some((x) => x.blockNo === n.blockNo))).toEqual([]);
    expect(new Set(towns.map(({ n }) => n.t.join(","))).size).toBe(7);
    for (const { s } of towns) expect([s.list[0]!.date.slice(5), s.list.at(-1)!.date.slice(5)]).toEqual(["11-01", "05-31"]);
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
    // 補足が言う「次の立冬のころまで」：写しは 5 月 31 日まで、6 月 1 日〜11 月 7 日はいちばん低い値で見る
    for (const { s } of towns) expect(s.list.at(-1)!.date.slice(5)).toBe("05-31");
    for (const { n, s } of towns) expect(RISSHUN_REST_MIN[n.town], n.town).toBe(s.list[s.ritto]!.t); // いちばん低いのが立冬の日そのもの。小さくても大きくても落ちる
    expect(Object.keys(RISSHUN_REST_MIN).sort()).toEqual(towns.map(({ n }) => n.town).sort());
    expect(RISSHUN.notes.find((n) => n.id === "no-03")!.text).toContain("次の立冬のころまで下回らない最初の日");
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
  it("記事が指す図と絵は、どれもシートにある", () => {
    const blocks = RISSHUN.sections.flatMap((x) => x.blocks);
    expect(blocks.flatMap((x) => (x.k === "fig" ? [x.fig] : [])).filter((f) => !(f in RISSHUN_READING.figs))).toEqual([]);
    expect(blocks.flatMap((x) => (x.k === "art" ? [x.art] : [])).filter((f) => !RISSHUN_READING.art[f])).toEqual([]);
  });
  it("一年のいつでも開けるので「今日・明日・昨日」を言わない。補足は 800 字まで（冬至の 500 字から広げた：足した 3 つの段の数と出どころの分。たたんだ中に置く）", () => {
    const text = [...sentencesOf(RISSHUN).map((s) => s.text), ...RISSHUN.questions.flatMap((q) => [q.q, q.a])];
    expect(text.filter((t) => /今日|明日|昨日|きょう|あした|きのう/.test(t))).toEqual([]);
    expect(RISSHUN.notes.reduce((n, x) => n + x.text.length, 0)).toBeLessThanOrEqual(800);
  });
});
