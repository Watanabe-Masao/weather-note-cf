// 空の読みもの「春分」（第 3 話、下書き）の文の事実を、計算と平年値で照らす（冬至の toji-facts・立春の risshun-facts と同じ考え）。
// 文の言葉（「数分」「一分半から三分」「二日から五日ほど前」など）が指す範囲をここに置き、全部の地点・2025〜2027 年で成り立つことを見る。
import { describe, expect, it } from "vitest";
import stationList from "../../shared/stations.json";
import { altitudeCrossing, solarAltitude, solarAzimuth, solarTimes, stationLatLon } from "../../shared/sunTimes";
import { termsOfYear } from "../../src/koyomi/koyomiNow";
import { addDays } from "../../src/reading/playFigs";
import { RISSHUN_NORMALS } from "../../src/reading/risshunNormals";
import { SHUNBUN, SHUNBUN_DAYS as D } from "../../src/reading/shunbun";
import { dayLength, gapWords } from "../../src/reading/figWords";
import { LIFT, SHUNBUN_TOWNS, SINK, SLIVER, SLIVER_MARKS, sliverAt, sliverWords, SUN_R, twelveSeries } from "../../src/reading/shunbunFigs";
import { SHUNBUN_READING } from "../../src/reading/ShunbunSheet";
import { refsOf, sentencesOf } from "../../src/reading/toji";

type At = { lat: number; lon: number };
const YEARS = [2025, 2026, 2027];
const termDate = (y: number, ja: string) => termsOfYear(y)!.find((t) => t.ja === ja)!.date;
const all = (stationList as { blockNo: string; name: string }[]).map((s) => ({ name: s.name, at: stationLatLon(s.blockNo)! }));
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const range = (a: string, b: string) => Array.from({ length: days(a, b) + 1 }, (_, i) => addDays(a, i));
/** 太陽のまん中の高さが deg を通るあいだの長さ（分）。 */
const span = (d: string, deg: number, at: At) => altitudeCrossing(d, deg, false, at.lat, at.lon)! - altitudeCrossing(d, deg, true, at.lat, at.lon)!;
const len = (d: string, at: At) => {
  const { rise, set } = solarTimes(d, at.lat, at.lon);
  return set - rise;
};
const nearest = (list: string[], f: (d: string) => number) => list.reduce((p, d) => (Math.abs(f(d) - 720) < Math.abs(f(p) - 720) ? d : p));
const note = (id: string) => SHUNBUN.notes.find((n) => n.id === id)!.text.replace(/\s/g, "");
const text = (id: string) => sentencesOf(SHUNBUN).find((x) => x.id === id)!.text.replace(/\s/g, "");

interface Case { name: string; at: At; y: number; v: string; a: string }
const cases: Case[] = all.flatMap(({ name, at }) => YEARS.map((y) => ({ name, at, y, v: termDate(y, "春分"), a: termDate(y, "秋分") })));
const near = ({ at, v }: Case) => days(v, nearest(range(addDays(v, -16), addDays(v, 15)), (d) => len(d, at)));
const growth = (d: string, at: At) => (len(addDays(d, 1), at) - len(d, at)) * 60;
/** 一年（365 日）でいちばん延びる日。1 年 1 地点の 365 日を 1 回だけ数える。 */
const fastest = new Map(cases.map((c) => {
  const list = range(`${c.y}-01-01`, `${c.y + 1}-01-01`).map((d) => len(d, c.at));
  const g = list.slice(1).map((x, i) => (x - list[i]!) * 60);
  const top = Math.max(...g);
  return [`${c.name}${c.y}`, { day: addDays(`${c.y}-01-01`, g.indexOf(top)), sec: top }] as const;
}));

/** 計算の文（src/reading/shunbun.ts）の判定。名前は文の支えの id と同じ */
const PREDICATES: Record<string, (c: Case) => boolean> = {
  // 春分の日の昼は 12 時間より 6.5〜10.2 分長い（＝夜より長い）
  day_longer: ({ at, v }) => len(v, at) - 720 >= 6.5 && len(v, at) - 720 <= 10.2,
  // 上の縁（まん中が −0.267 度）は、まん中（0 度）より朝は早く、夕方は遅い
  edge_first: ({ at, v }) =>
    altitudeCrossing(v, -SUN_R, true, at.lat, at.lon)! < altitudeCrossing(v, 0, true, at.lat, at.lon)! && altitudeCrossing(v, -SUN_R, false, at.lat, at.lon)! > altitudeCrossing(v, 0, false, at.lat, at.lon)!,
  // 日の入りの瞬間、空気が無ければ、太陽の上の縁は地平線の下
  below_horizon: ({ at, v }) => solarAltitude(v, solarTimes(v, at.lat, at.lon).set, at.lat, at.lon) + SUN_R < 0,
  // 朝と夕方に 3.6〜4.8 分ずつ
  few_minutes: ({ at, v }) => {
    const { rise, set } = solarTimes(v, at.lat, at.lon);
    return [altitudeCrossing(v, 0, true, at.lat, at.lon)! - rise, set - altitudeCrossing(v, 0, false, at.lat, at.lon)!].every((m) => m >= 3.6 && m <= 4.8);
  },
  // 同じ日に、1 度でも北の地点ほど延びが大きい
  north_longer: ({ at, v }) => {
    const more = (x: At) => len(v, x) - span(v, 0, x);
    return all.every((o) => o.at.lat < at.lat + 1 || more(o.at) > more(at));
  },
  fastest_growth: (c) => {
    const f = fastest.get(`${c.name}${c.y}`)!;
    return days(c.v, f.day) >= -3 && days(c.v, f.day) <= -1 && f.sec - growth(c.v, c.at) < 0.1;
  },
  growth_rate: ({ at, v }) => growth(v, at) >= 85 && growth(v, at) <= 193,
  // 春分の 2〜5 日前。彼岸の入り（3 日前）から 2 日以内
  nearest_before: (c) => near(c) >= -5 && near(c) <= -2,
  // まん中・空気なしなら、春分の日か次の日
  centre_equal: ({ at, v }) => {
    const k = days(v, nearest(range(addDays(v, -16), addDays(v, 15)), (d) => span(d, 0, at)));
    return k >= 0 && k <= 1;
  },
  // 真西から 1.5 度まで
  set_west: ({ at, v }) => Math.abs(solarAzimuth(v, solarTimes(v, at.lat, at.lon).set, at.lat, at.lon) - 270) <= 1.5,
  autumn_longer: ({ at, a }) => len(a, at) > 720,
};

describe("春分の読みもの：空の計算", () => {
  it("くらべる日と本文の日時は、アプリの暦要項の写しと同じ。彼岸の入りは春分の 3 日前", () => {
    const t = termsOfYear(2027)!.find((x) => x.ja === "春分")!;
    expect([t.date, addDays(t.date, -3)]).toEqual([D.shunbun, D.higan]);
    const [m, d, hh, mm] = [t.date.slice(5, 7), t.date.slice(8, 10), t.at.slice(0, 2), t.at.slice(3, 5)].map(Number);
    expect(text("ko-2")).toContain(`2027年は、${m}月${d}日の${hh}時${mm}分`);
  });
  it("全部の地点・2025〜2027 年：計算の文の判定", () => {
    expect(all.filter((s) => !s.at)).toEqual([]);
    expect(note("no-01")).toContain(`${all.length}地点、2025〜2027年`);
    const bad = cases.flatMap((c) => Object.entries(PREDICATES).flatMap(([id, ok]) => (ok(c) ? [] : [`${id} ${c.name} ${c.y}`])));
    expect(bad).toEqual([]);
  });
  it("補足の数：6 分半から 10 分、夜との差はその倍、三分の一と三分の二、0.833 度、秋は 3〜5 日あと", () => {
    const more = cases.map((c) => len(c.v, c.at) - 720);
    expect(note("no-01")).toContain("6分半から10分ほど");
    expect([Math.round(Math.min(...more) * 2) / 2, Math.round(Math.max(...more))]).toEqual([6.5, 10]);
    for (const c of cases) {
      const night = solarTimes(addDays(c.v, 1), c.at.lat, c.at.lon).rise + 1440 - solarTimes(c.v, c.at.lat, c.at.lon).set;
      const ratio = (len(c.v, c.at) - night) / (len(c.v, c.at) - 720);
      expect(ratio > 1.9 && ratio < 2.3, `${c.name} ${ratio}`).toBe(true);
      const whole = len(c.v, c.at) - span(c.v, 0, c.at);
      const edge = (span(c.v, -SUN_R, c.at) - span(c.v, 0, c.at)) / whole;
      expect(Math.abs(edge - 1 / 3), c.name).toBeLessThan(0.02);
    }
    expect(note("no-03")).toContain(`${(SUN_R + LIFT).toFixed(3)}度下`);
    const autumn = cases.map((c) => days(c.a, nearest(range(addDays(c.a, -10), addDays(c.a, 20)), (d) => len(d, c.at))));
    const kan = "〇一二三四五六七八九";
    expect(note("no-07")).toContain(`秋分の${kan[Math.min(...autumn)]}日から${kan[Math.max(...autumn)]}日ほどあと`);
    const spring = cases.map(near);
    const words = `春分の${kan[-Math.max(...spring)]}日から${kan[-Math.min(...spring)]}日ほど前`;
    expect(text("ki-5")).toContain(words);
    expect(SHUNBUN.questions.find((q) => q.id === "q2")!.a).toContain(words);
    // 一分半から三分ほど（30 秒きざみ）
    const sec = cases.map((c) => growth(c.v, c.at));
    expect([Math.round(Math.min(...sec) / 30) / 2, Math.round(Math.max(...sec) / 60)]).toEqual([1.5, 3]);
    expect(text("ki-4")).toContain("一分半から三分ほど");
  });
  it("計算の文の判定は、どれも試験にある。試験の判定は、どれも本文で使う", () => {
    const used = new Set(sentencesOf(SHUNBUN).flatMap((x) => (x.support ?? []).flatMap((u) => (u.type === "計算" ? [u.id] : []))));
    expect([...used].sort()).toEqual(Object.keys(PREDICATES).sort());
  });
  it("平年の気温が十度に届き、そのあと下回らない最初の日：大阪 3/17・東京 3/20、札幌は 4 月の終わり", () => {
    const first = (town: string) => {
      const t = RISSHUN_NORMALS.find((x) => x.town === town)!.t; // 2026-11-01 から
      return addDays("2026-11-01", t.findLastIndex((x) => x < 100) + 1);
    };
    expect(["大阪", "東京", "札幌"].map(first)).toEqual(["2027-03-17", "2027-03-20", "2027-04-28"]);
  });
});

describe("春分の読みもの：図 1（最後のひとかけら）", () => {
  const at = (i: number) => (SLIVER.from + i) / 100;
  it("定数はアプリの日の入りの定義（−0.833 度）と同じで、沈む速さは高知の春分の日の計算と合う", () => {
    const k = stationLatLon("47893")!;
    const { set } = solarTimes(D.shunbun, k.lat, k.lon);
    expect(solarAltitude(D.shunbun, set, k.lat, k.lon)).toBeCloseTo(-(SUN_R + LIFT), 3);
    expect((solarAltitude(D.shunbun, set - 8, k.lat, k.lon) - solarAltitude(D.shunbun, set, k.lat, k.lon)) / 8).toBeCloseTo(SINK, 2);
    expect(LIFT).toBeGreaterThan(SUN_R * 2); // 「太陽ひとつぶんより少し大きい」
    expect(LIFT).toBeLessThan(SUN_R * 2.2);
    expect(sliverAt(0).seen + SUN_R).toBeCloseTo(0, 9);
  });
  it("目印の 3 つの時刻と、升の言葉", () => {
    expect(SLIVER_MARKS.map((m) => at(m.at))).toEqual([-4, -1.28, 0]);
    expect(SLIVER_MARKS.map((m) => sliverWords(at(m.at)))).toEqual([
      { when: "4.0分前", seen: "丸ごと見える", real: "まん中が地平線" },
      { when: "1.3分前", seen: "まん中が地平線", real: "もう丸ごと下" },
      { when: "ちょうど", seen: "沈んだ", real: "もう丸ごと下" },
    ]);
  });
  it("丸めて 0.0 になる所は「ちょうど」と言わない", () => {
    expect([-0.05, -0.04, -0.01, 0, 0.01, 0.04, 0.05].map((t) => sliverWords(t).when)).toEqual(["0.1分前", "まもなく", "まもなく", "ちょうど", "すぐあと", "すぐあと", "0.1分あと"]);
  });
  it("全部の場面で、沈む向きに順に変わる。「ひとかけら」のあいだ、空気が無い側はいつも丸ごと下（本文 sc-5）", () => {
    const w = Array.from({ length: SLIVER.count }, (_, i) => sliverWords(at(i)));
    const order = (xs: string[]) => xs.filter((x, i) => x !== xs[i - 1]);
    expect(order(w.map((x) => x.seen))).toEqual(["丸ごと見える", "下が欠けている", "まん中が地平線", "半分より小さい", "ひとかけら", "沈んだ"]);
    expect(order(w.map((x) => x.real))).toEqual(["まだ丸ごと上", "下が欠けている", "まん中が地平線", "半分より小さい", "もう丸ごと下"]);
    expect(w.filter((x) => x.seen === "ひとかけら" && x.real !== "もう丸ごと下")).toEqual([]);
    expect([at(0), at(SLIVER.count - 1)]).toEqual([-8, 2]);
  });
});

describe("春分の読みもの：図 2（十二時間に届く日）", () => {
  const towns = SHUNBUN_TOWNS.map((t) => ({ ...t, s: twelveSeries(stationLatLon(t.blockNo)!) }));
  it("町は 7 つで、名前と番号は地点の表と同じ。日は 3/8〜3/27 の 20 日がそろう", () => {
    expect(new Set(towns.map((t) => t.town)).size).toBe(7);
    for (const t of towns) {
      expect((stationList as { blockNo: string; name: string }[]).find((x) => x.blockNo === t.blockNo)!.name).toBe(t.town);
      expect([t.s.list.length, t.s.list[0]!.date, t.s.list.at(-1)!.date]).toEqual([20, "2027-03-08", "2027-03-27"]);
      expect([t.s.list[t.s.higan]!.date, t.s.list[t.s.shunbun]!.date]).toEqual([D.higan, D.shunbun]);
      expect(t.s.list.every((x) => Number.isFinite(x.now) && Number.isFinite(x.mid) && x.now > x.mid)).toBe(true);
    }
  });
  it("十二時間にいちばん近い日・春分の日の昼・翌日までの延びは、原稿の表と同じ", () => {
    const sec = (s: (typeof towns)[number]["s"]) => Math.round((s.list[s.shunbun + 1]!.now - s.list[s.shunbun]!.now) * 60);
    expect(towns.map(({ town, s }) => [town, dayLength(s.list[s.shunbun]!.now), s.list[s.near]!.date.slice(5), sec(s)])).toEqual([
      ["稚内", "12時間10分", "03-18", 192],
      ["札幌", "12時間10分", "03-18", 177],
      ["東京", "12時間9分", "03-17", 136],
      ["大阪", "12時間9分", "03-17", 131],
      ["高知", "12時間8分", "03-17", 126],
      ["那覇", "12時間8分", "03-16", 93],
      ["石垣島", "12時間8分", "03-16", 86],
    ]);
  });
  it("差の字：1 分より小さい差は秒だけ、高知の 3/17 は ＋3秒", () => {
    const s = towns.find((t) => t.town === "高知")!.s;
    expect([gapWords(s.list[s.near]!.now), gapWords(s.list[s.shunbun]!.now), gapWords(-2.5), gapWords(-0.5), gapWords(0.001)]).toEqual(["＋3秒", "＋8分27秒", "−2分30秒", "−30秒", "0秒"]);
  });
});

describe("春分の読みもの：台帳と画面", () => {
  it("文の番号は重ならず、資料は全部どこかで使い、問いの答えは本文にある", () => {
    const ids = sentencesOf(SHUNBUN).map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...new Set(sentencesOf(SHUNBUN).flatMap((s) => refsOf(s)))].sort()).toEqual(SHUNBUN.sources.map((s) => s.id).sort());
    expect(SHUNBUN.questions.flatMap((q) => q.answers).filter((x) => !ids.includes(x))).toEqual([]);
  });
  it("記事が指す図と絵は、どれもシートにある。太陽を見つめない注意は、図 1 のすぐ下に、たたまずに出る", () => {
    const blocks = SHUNBUN.sections.flatMap((x) => x.blocks);
    expect(blocks.flatMap((x) => (x.k === "fig" ? [x.fig] : [])).sort()).toEqual(Object.keys(SHUNBUN_READING.figs).sort());
    expect(blocks.flatMap((x) => (x.k === "art" ? [x.art] : [])).filter((f) => !SHUNBUN_READING.art[f])).toEqual([]);
    const i = blocks.findIndex((x) => x.k === "fig" && x.fig === "lastSliver");
    expect(blocks[i + 1]).toEqual({ k: "caption", text: "太陽は、沈むときでも、直接見つめないでください。" });
  });
  it("祝日の段：年・祭りの名・資料と法律の言葉は、内閣府の頁のまま（1/2 に原稿の担当が原文から写した）", () => {
    for (const [id, words] of [
      ["bu-02", "国立天文台が、前の年の二月に官報で"],
      ["bu-03", "昭和23年（1948年）"],
      ["bu-03", "「春季皇霊祭（しゅんきこうれいさい）」"],
      ["bu-04", "「自然のあらゆる生命が若々しく盛り上がる時」"],
      ["bu-05", "「自然をたたえ、生物をいつくしむ」日"],
      ["bu-06", "「祖先をうやまい、なくなった人々をしのぶ」日"],
    ] as const) expect(text(id), id).toContain(words);
  });
  it("一年のいつでも開けるので「今日・明日・昨日」を言わない。補足は 800 字まで", () => {
    const words = [...sentencesOf(SHUNBUN).map((s) => s.text), ...SHUNBUN.questions.flatMap((q) => [q.q, q.a])];
    expect(words.filter((t) => /今日|明日|昨日|きょう|あした|きのう/.test(t))).toEqual([]);
    expect(SHUNBUN.notes.reduce((n, x) => n + x.text.length, 0)).toBeLessThanOrEqual(800);
  });
});
