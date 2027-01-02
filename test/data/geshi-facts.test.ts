// 空の読みもの「夏至」（第 5 話）の文の事実を、計算と平年値で照らす（risshun-facts・shunbun-facts・rikka-facts と同じ考え）。
// 文の言葉（「95 分ほど」「朝四時前」「ひと月あまり」など）が指す範囲をここに置き、2025〜2027 年で成り立つことを見る。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import stationList from "../../shared/stations.json";
import { altitudeCrossing, solarAltitude, solarTimes, stationLatLon } from "../../shared/sunTimes";
import { sekkiAskOf } from "../../src/koyomi/koyomiAsk";
import { termsOfYear } from "../../src/koyomi/koyomiNow";
import { noonHeight } from "../../src/reading/figWords";
import { GESHI, GESHI_DAYS as D } from "../../src/reading/geshi";
import { bandWords, bandYear, geshiTables, HOURS, TERMS, viewOf, VIEWS, YEAR_DAYS } from "../../src/reading/geshiFigs";
import { GESHI_READING } from "../../src/reading/GeshiSheet";
import { PART_DEG, PARTS, ringWords, StickFig, stickScene } from "../../src/reading/geshiStickFig";
import { addDays } from "../../src/reading/playFigs";
import { refsOf, sentencesOf } from "../../src/reading/toji";
import { YEAR_NORMALS } from "../../src/reading/yearNormals";
import NORMALS from "./geshi-normals.json";

type At = { lat: number; lon: number };
const YEARS = [2025, 2026, 2027];
const termOf = (y: number, ja: string) => termsOfYear(y)!.find((t) => t.ja === ja)!;
const all = (stationList as { blockNo: string; name: string }[]).map((s) => ({ name: s.name, at: stationLatLon(s.blockNo)! }));
const S = stationLatLon("47412")!, N = stationLatLon("47936")!;
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const day = (md: string) => days("2027-01-01", `2027-${md}`);
const text = (id: string) => sentencesOf(GESHI).find((x) => x.id === id)!.text.replace(/[\s\u200b]/g, "");
const sun = (date: string, at: At) => solarTimes(date, at.lat, at.lon);
const len = (date: string, at: At) => sun(date, at).set - sun(date, at).rise;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
/** 「n 分ほど」：5 分きざみの言葉。丸めて n になる幅（±2.5 分）。 */
const about = (x: number, n: number) => Math.abs(x - n) <= 2.5;
/** その年の節気の日の、2 つの町の端の差（札幌が早い・那覇が遅い・札幌が長い、を＋）。 */
const gaps = (y: number, ja: string) => {
  const d = termOf(y, ja).date;
  const [s, n] = [sun(d, S), sun(d, N)];
  return { d, s, n, rise: n.rise - s.rise, set: n.set - s.set, longer: s.set - s.rise - (n.set - n.rise), shift: (n.rise + n.set - s.rise - s.set) / 2 };
};
const order = (d: string, f: (at: At) => number, sign: number) => {
  const xs = [...all].sort((a, b) => a.at.lat - b.at.lat).map((x) => f(x.at) * sign);
  return xs.every((x, i) => i === 0 || x > xs[i - 1]!);
};
const yearLens = (y: number, at: At) => Array.from({ length: YEAR_DAYS }, (_, i) => len(addDays(`${y}-01-01`, i), at));
const rain10 = (v: readonly number[], i: number) => mean(Array.from({ length: 10 }, (_, k) => v[(i + k) % YEAR_DAYS]!));
/** 10 日の平均がいちばん大きい（sign −1 なら小さい）始まりの日。 */
const top10 = (v: readonly number[], sign = 1) => {
  const xs = v.map((_, i) => sign * rain10(v, i));
  return xs.indexOf(Math.max(...xs));
};

/** 計算の文の判定（年ごと）。名前は文の支えの id と同じ。 */
const SKY: Record<string, (y: number) => boolean> = {
  sapporo_dawn: (y) => { const r = gaps(y, "夏至").s.rise; return r < 240 && r > 230; },
  sapporo_dusk: (y) => { const s = gaps(y, "冬至").s.set; return s > 960 && s < 970; },
  // 札幌の日の出の時刻、那覇は空が白みはじめる前（天文薄明の −18 度より下）
  naha_night: (y) => { const g = gaps(y, "夏至"); return solarAltitude(g.d, g.s.rise, N.lat, N.lon) < -18; },
  rise_gap: (y) => about(gaps(y, "夏至").rise, 100),
  set_gap: (y) => { const x = gaps(y, "夏至").set; return x > 0 && x < 10; },
  summer_gap: (y) => about(gaps(y, "夏至").longer, 95),
  north_east: () => S.lat > N.lat && S.lon > N.lon,
  north_half: (y) => Math.round(gaps(y, "夏至").longer / 2) === 48,
  // 東にある分は、一年のどの日も 55 分ほど
  east_shift: (y) => Array.from({ length: YEAR_DAYS }, (_, i) => addDays(`${y}-01-01`, i)).every((d) => { const [s, n] = [sun(d, S), sun(d, N)]; return about((n.rise + n.set - s.rise - s.set) / 2, 55); }),
  // 朝は北と東が重なり、夕方は残りが 10 分より小さい
  ends_add: (y) => { const g = gaps(y, "夏至"); return g.longer / 2 > 0 && g.shift > 0 && g.rise > Math.max(g.longer / 2, g.shift) && Math.abs(g.longer / 2 - g.shift) < 10; },
  equal_days: (y) => ["春分", "秋分"].every((t) => Math.abs(gaps(y, t).longer) < 5),
  winter_gap: (y) => about(-gaps(y, "冬至").longer, 90),
  winter_ends: (y) => { const g = gaps(y, "冬至"); return g.longer < 0 && g.rise > 0 && g.rise < 10 && about(g.set, 100) && about(g.shift, 55); },
  year_mean: (y) => { const [s, n] = [S, N].map((at) => mean(yearLens(y, at))) as [number, number]; return [s, n].every((x) => x > 720 && x < 735) && about(s - n, 4); },
  // 真昼の高さがいちばん高い日は夏至の日（全部の地点）
  noon_highest: (y) => all.every(({ at }) => {
    const g = termOf(y, "夏至").date;
    const near = Array.from({ length: 21 }, (_, k) => addDays(g, k - 10));
    return near.every((d) => noonHeight(d, at) <= noonHeight(g, at)) && noonHeight(addDays(g, -90), at) < noonHeight(g, at) && noonHeight(addDays(g, 90), at) < noonHeight(g, at);
  }),
  noon_order: (y) => order(termOf(y, "夏至").date, (at) => noonHeight(termOf(y, "夏至").date, at), -1) && all.every((x) => x.at.lat > 23.44),
  // 高さ 1 の窓から日の届く奥行き。冬至は窓の高さより奥、夏至は半分に届かない
  window_foot: (y) => all.every(({ at }) => { const r = (t: string) => 1 / Math.tan((noonHeight(termOf(y, t).date, at) * Math.PI) / 180); return r("冬至") > 1 && r("夏至") < 0.41; }),
  north_longer: (y) => order(termOf(y, "夏至").date, (at) => len(termOf(y, "夏至").date, at), 1) && order(termOf(y, "冬至").date, (at) => len(termOf(y, "冬至").date, at), -1),
  // 北緯 67 度：夏至の日、太陽がいちばん低い真夜中にも、日の出の高さ（−0.833 度）より上
  polar_day: (y) => Array.from({ length: 145 }, (_, k) => solarAltitude(termOf(y, "夏至").date, k * 10, 67, 135)).every((h) => h > -0.833),
  // 2027 年だけの文「この年の夏至は、夜のうちに訪れます。」：どの地点でも、日の入りのあと
  night_moment: (y) => { if (y !== 2027) return true; const t = termOf(y, "夏至"); const m = Number(t.at.slice(0, 2)) * 60 + Number(t.at.slice(3, 5)); return all.every(({ at }) => m > sun(t.date, at).set); },
  // 昼がいちばん長い日は夏至の日から 1 日以内で、そのあとは縮んでいく
  longest_day: (y) => all.every(({ at }) => {
    const g = termOf(y, "夏至").date;
    const xs = Array.from({ length: 41 }, (_, k) => len(addDays(g, k - 20), at));
    return Math.abs(xs.indexOf(Math.max(...xs)) - 20) <= 1 && xs.slice(22).every((x, k) => x < xs[21 + k]!);
  }),
};
const normal = (town: "大阪" | "高知") => NORMALS[town];
/** 平年値の判定。 */
const HEAT: Record<string, () => boolean> = {
  // 大阪の気温がいちばん高い日（8/2〜12 が同じ値）は、6 月 30 日の 31〜45 日あと
  heat_ahead: () => { const t = YEAR_NORMALS.find((x) => x.town === "大阪")!.t; const top = Math.max(...t); return t.flatMap((x, i) => (x === top ? [i - day("06-30")] : [])).every((n) => n > 30 && n <= 45); },
  // 雨がいちばん多い 10 日・日照がいちばん少ない 10 日の始まりは、夏至の 1 日前から 1 日あと
  rain_most: () => (["大阪", "高知"] as const).every((t) => [top10(normal(t).rain), top10(normal(t).sun, -1)].every((i) => Math.abs(i - day("06-21")) <= 1)),
};

describe("夏至の読みもの：空の計算", () => {
  it("くらべる日と本文の日時は、アプリの暦要項の写しと同じ", () => {
    expect(["春分", "夏至", "秋分", "冬至"].map((t) => termOf(2027, t).date)).toEqual([D.shunbun, D.geshi, D.shubun, D.toji]);
    const t = termOf(2027, "夏至");
    const n = [t.date.slice(5, 7), t.date.slice(8, 10), t.at.slice(0, 2), t.at.slice(3, 5)].map(Number);
    expect(text("ko-5")).toBe(`2027年の夏至は、${n[0]}月${n[1]}日の${n[2]}時${n[3]}分（日本時間）。`);
    expect(text("ko-x1")).toBe("夏至の瞬間は、夜のうちに訪れる年もあります。"); // 2027 年（判定 night_moment）がその年
  });
  it("半夏生（太陽が黄経 100 度、暦要項 2027 の 7/2 10:49）は、夏至から十日あまり", () => {
    const t = termOf(2027, "夏至");
    const gone = (Date.parse("2027-07-02T10:49:00+09:00") - Date.parse(`${t.date}T${t.at}:00+09:00`)) / 86400000;
    expect([gone > 10, gone < 11]).toEqual([true, true]);
    expect([text("bu-3").startsWith("夏至から十日あまりで、暦は半夏生"), text("no-07").startsWith("2027年の半夏生は7月2日です。")]).toEqual([true, true]);
  });
  it("2025〜2027 年：計算の文の判定", () => {
    expect(text("no-01")).toContain(`${all.length}地点の2025〜2027年`);
    expect(YEARS.flatMap((y) => Object.entries(SKY).flatMap(([id, ok]) => (ok(y) ? [] : [`${id} ${y}`])))).toEqual([]);
  });
  it("数の言葉は、判定の数と同じ。問いの答え・アプリの「今日の問い」とも同じ", () => {
    const has: [string, string][] = [
      ["in-x1", "朝四時前"], ["in-1b", "朝の四時前に昇ります"], ["ku-5", "夕方の四時すぎに沈みます"], ["in-3", "100分ほどあと"], ["sc-4", "那覇より95分ほど長い"], ["ku-1", "那覇のほうがわずかに遅い"],
      ["ku-6", "朝と夕方の両方へ、48分ほどずつ"], ["ku-4", "まるごと55分ほど早い"], ["ku-7", "夕方の端では、ほとんど打ち消し合います"], ["sc-x4", "札幌の朝が100分ほど早く"],
      ["se-1", "春分と秋分のころ"], ["se-2", "那覇の昼が90分ほど長い"], ["se-3", "朝の端がほとんどそろい、夕方の端が離れます"], ["se-3", "100分ほどあります"], ["se-4", "一日に12時間あまり"],
      ["sc-x3", "東の町には、朝も、真昼も、夕方も、早く来ます"], ["se-3", "札幌が暮れてから那覇に"], ["ko-1", "いちばん北へ来る"], ["ko-3", "南の町ほど高く"], ["no-02", "北の町が長く、冬至はその逆"], ["sc-3", "北の町ほど、日の当たる側を長く"],
    ];
    expect(has.filter(([id, w]) => !text(id).includes(w))).toEqual([]);
    expect(GESHI.questions[1]!.a).toMatch(/^朝です。.*帯がまるごと早い時刻へ寄る/);
    expect([GESHI.questions[2]!.a.includes("那覇の昼が 90 分ほど長く"), GESHI.questions[3]!.a.includes("一日の平均で 4 分ほど長く")]).toEqual([true, true]);
    expect(sekkiAskOf(D.geshi, S)!.a).toMatch(/95 分ほど長く.*那覇の昼が 90 分ほど長く/);
  });
  it("補足：太陽のまん中で数えると、夏至も冬至も 93 分ほど。一年の平均が 12 時間を超えるおもな理由も数え方", () => {
    const mid = (d: string, at: At) => altitudeCrossing(d, 0, false, at.lat, at.lon)! - altitudeCrossing(d, 0, true, at.lat, at.lon)!;
    for (const y of YEARS) for (const t of ["夏至", "冬至"]) expect(Math.round(Math.abs(mid(termOf(y, t).date, S) - mid(termOf(y, t).date, N))), `${y} ${t}`).toBe(93);
    expect(text("no-03")).toContain("夏至の差（95分）と冬至の差（90分）");
    expect(text("no-03")).toContain("どちらも93分ほど");
    for (const at of [S, N]) {
      const over = mean(yearLens(2026, at)) - 720;
      const left = mean(Array.from({ length: YEAR_DAYS }, (_, i) => mid(addDays("2026-01-01", i), at))) - 720;
      expect(left / over).toBeLessThan(0.3);
    }
  });
  it("計算の文の判定は、どれも試験にある。試験の判定は、どれも本文で使う", () => {
    const used = new Set(sentencesOf(GESHI).flatMap((x) => (x.support ?? []).flatMap((u) => (u.type === "計算" ? [u.id] : []))));
    expect([...used].sort()).toEqual([...Object.keys(SKY), ...Object.keys(HEAT)].sort());
  });
});

describe("夏至の読みもの：平年値と梅雨", () => {
  it("平年値の文の判定と、その言葉", () => {
    expect([normal("大阪"), normal("高知")].flatMap((x) => [x.rain.length, x.sun.length])).toEqual([365, 365, 365, 365]);
    expect(Object.entries(HEAT).flatMap(([id, ok]) => (ok() ? [] : [id]))).toEqual([]);
    expect(text("bu-10")).toBe("大阪の平年では、このころ、暑さの盛りは、まだひと月あまり先です。");
    expect(text("bu-11")).toMatch(/^大阪や高知では.*夏至からの十日ほどが、一年でいちばん雨が多く、日の照る時間がいちばん少ないころです。$/);
  });
  it("梅雨：夏至の日、九州南部から東北北部は平年の梅雨のなか。沖縄は明けるころ（気象庁の平年の日）", () => {
    const BAIU: Record<string, [string, string]> = {
      沖縄: ["05-10", "06-21"], 九州南部: ["05-30", "07-15"], 九州北部: ["06-04", "07-19"], 四国: ["06-05", "07-17"], 中国: ["06-06", "07-19"], 近畿: ["06-06", "07-19"], 東海: ["06-06", "07-19"],
      関東甲信: ["06-07", "07-19"], 北陸: ["06-11", "07-23"], 東北南部: ["06-12", "07-24"], 東北北部: ["06-15", "07-28"],
    };
    const g = day("06-21");
    for (const [name, [a, b]] of Object.entries(BAIU)) expect(name === "沖縄" ? Math.abs(day(b) - g) <= 2 : day(a) < g && g < day(b), name).toBe(true);
    expect(text("bu-2")).toBe("平年なら、夏至のころ、九州から東北は梅雨のさなかです。沖縄では、梅雨が明けるころ。北海道は、梅雨がないと言われます。");
  });
});

describe("夏至の読みもの：図と表", () => {
  const year = bandYear();
  const at = (ja: string) => year[TERMS.find(([t]) => t === ja)![1]]!;
  const cells = (ja: string, v: (typeof VIEWS)[number][0]) => bandWords(at(ja), v).cells.map(([, w]) => w.replace("\n", ""));
  it("升と文：夏至・冬至・春分の、3 つの見方", () => {
    expect(cells("夏至", "real")).toEqual(["札幌が102分早い", "那覇が7分遅い", "札幌が95分長い"]);
    expect(cells("夏至", "north")).toEqual(["札幌が48分早い", "札幌が48分遅い", "札幌が95分長い"]);
    expect(cells("夏至", "east")).toEqual(["札幌が55分早い", "那覇が55分遅い", "同じ"]);
    expect(cells("冬至", "real")).toEqual(["札幌が10分早い", "那覇が100分遅い", "那覇が90分長い"]);
    expect(bandWords(at("夏至"), "real").say).toEqual(["札幌の昼が、95分長い日です。", "離れ方が大きいのは、朝の端です。"]);
    expect(bandWords(at("冬至"), "real").say).toEqual(["那覇の昼が、90分長い日です。", "離れ方が大きいのは、夕方の端です。"]);
    expect(bandWords(at("春分"), "real").say).toEqual(["二つの町の昼は、同じくらいの長さです。", "朝の端と夕方の端は、同じくらい離れています。"]);
    expect(bandWords(at("夏至"), "north").say).toEqual(["札幌の帯は、朝と夕方の両方へ、48分ほどずつ長くなります。"]);
    expect(bandWords(at("冬至"), "north").say).toEqual(["札幌の帯は、朝と夕方の両方から、45分ほどずつ短くなります。"]);
    expect(bandWords(at("夏至"), "east").say).toEqual(["札幌の帯は、長さを変えずに、まるごと55分ほど早い時刻へ寄ります。"]);
  });
  it("一年のどの日も、3 つの見方の帯が 3 時〜21 時に収まる。「北にある分だけ」は 20 時を過ぎる日がある", () => {
    const bands = year.flatMap((d) => [d.n, ...VIEWS.map(([v]) => viewOf(d, v).band)]);
    expect([Math.min(...bands.map((b) => b.rise)) > HOURS.from * 60, Math.max(...bands.map((b) => b.set)) < HOURS.to * 60]).toEqual([true, true]);
    expect(year.filter((d) => viewOf(d, "north").band.set > 20 * 60).length).toBe(55);
  });
  it("分けた帯を足すと、じっさいの帯に戻る", () => {
    for (const d of year) {
      const [r, n, e] = VIEWS.map(([v]) => viewOf(d, v).band) as [typeof d.s, typeof d.s, typeof d.s];
      expect(n.rise + e.rise - d.n.rise).toBeCloseTo(r.rise, 6);
      expect(n.set + e.set - d.n.set).toBeCloseTo(r.set, 6);
    }
  });
  it("補足の表は、原稿の表と同じ", () => {
    expect(geshiTables()).toEqual({
      geshi: [["札幌", "3:55", "19:18", "15時間22分", "約70度"], ["那覇", "5:37", "19:24", "13時間47分", "約87度"], ["石垣島", "5:56", "19:34", "13時間39分", "約89度"]],
      toji: [["札幌", "7:03", "16:03", "9時間0分"], ["那覇", "7:13", "17:42", "10時間30分"], ["石垣島", "7:23", "18:01", "10時間38分"]],
    });
  });
});

describe("夏至の読みもの：棒の影の図", () => {
  const len = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);
  const corner = (o: { x: number; y: number }, p: { x: number; y: number }, q: { x: number; y: number }) => (Math.acos(((p.x - o.x) * (q.x - o.x) + (p.y - o.y) * (q.y - o.y)) / (len(o, p) * len(o, q))) * 180) / Math.PI;
  it("上の絵：棒と日差し（真下）の間の角は、地球のまん中で二つの町を分ける角と同じ。影は北（シエネと反対）へのび、先は地面の上", () => {
    const { center, foot, tip, shade } = stickScene();
    expect(corner(tip, foot, shade)).toBeCloseTo(corner(center, foot, { x: center.x, y: 0 }), 6);
    expect(shade.x).toBe(tip.x);
    expect(len(center, shade)).toBeCloseTo(len(center, foot), 6);
    expect([shade.x < foot.x, foot.x < center.x, tip.y < foot.y]).toEqual([true, true, true]);
  });
  it("下の輪：五十本でひとまわり。本文の「五十分の一」「五十倍」と同じ", () => {
    expect([PARTS, PART_DEG]).toEqual([50, 7.2]);
    expect([1, 25, 50].map((n) => ringWords(n).map(([, w]) => w))).toEqual([["1本ぶん", "7.2度", "50分の1"], ["25本ぶん", "180度", "50分の25"], ["50本ぶん", "360度", "ひとまわり"]]);
    expect([text("hi-x4").includes("円の五十分の一ほど傾いて"), text("hi-x6").includes("道のりの五十倍ほどが、地球のひとまわり")]).toEqual([true, true]);
    const svg = renderToStaticMarkup(createElement(StickFig));
    expect(svg.match(/class="rd-dr-base"/g)!.length).toBe(50);
    // 並べた数だけくさびがあり、つながって、左回りに n 番目の目盛りで終わる
    for (const n of [1, 25, 50]) {
      const at = renderToStaticMarkup(createElement(StickFig, { first: n }));
      const wedges = [...at.matchAll(/class="rd-gs-part[^"]*" d="M(\S+) (\S+)L(\S+) (\S+)A(\S+) \S+ 0 0 0 (\S+) (\S+)Z"/g)].map((m) => m.slice(1).map(Number) as [number, number, number, number, number, number, number]);
      expect(wedges.length).toBe(n);
      expect(wedges.slice(1).every((w, k) => w[2] === wedges[k]![5] && w[3] === wedges[k]![6])).toBe(true);
      const [cx, cy, , , r, x, y] = wedges.at(-1)!;
      const turn = (2 * Math.PI * n) / 50;
      expect([x, y]).toEqual([expect.closeTo(cx - r * Math.sin(turn), 0), expect.closeTo(cy - r * Math.cos(turn), 0)]);
    }
  });
  it("描いた 2 つの角の弧は、棒と日差しの間・まん中の 2 本の線の間にある", () => {
    const { center, foot, tip, shade } = stickScene();
    const svg = renderToStaticMarkup(createElement(StickFig));
    const bows = [...svg.matchAll(/class="rd-dr-main" d="M(\S+) (\S+?)A(\S+) \S+ 0 0 0 (\S+) (\S+?)"/g)].slice(0, 2).map((m) => m.slice(1).map(Number) as [number, number, number, number, number]);
    const on = (o: { x: number; y: number }, p: { x: number; y: number }, r: number) => [expect.closeTo(o.x + ((p.x - o.x) * r) / len(o, p), 0), expect.closeTo(o.y + ((p.y - o.y) * r) / len(o, p), 0)];
    expect(bows[0]!.filter((_, k) => k !== 2)).toEqual([...on(tip, shade, bows[0]![2]), ...on(tip, foot, bows[0]![2])]);
    expect(bows[1]!.filter((_, k) => k !== 2)).toEqual([...on(center, { x: center.x, y: 0 }, bows[1]![2]), ...on(center, foot, bows[1]![2])]);
  });
});

describe("夏至の読みもの：台帳と画面", () => {
  it("文の番号は重ならず、資料は全部どこかで使い、問いの答えは本文にある", () => {
    const ids = sentencesOf(GESHI).map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...new Set(sentencesOf(GESHI).flatMap((s) => refsOf(s)))].sort()).toEqual(GESHI.sources.map((s) => s.id).sort());
    expect(GESHI.questions.flatMap((q) => q.answers).filter((x) => !ids.includes(x))).toEqual([]);
  });
  it("記事が指す図と絵は、どれもシートにある。本文の文には、行き先の題を書かない（行き先は 1 行の入口で出す）", () => {
    const blocks = GESHI.sections.flatMap((x) => x.blocks);
    expect(blocks.flatMap((x) => (x.k === "fig" ? [x.fig] : [])).sort()).toEqual(Object.keys(GESHI_READING.figs).sort());
    expect(blocks.flatMap((x) => (x.k === "art" ? [x.art] : [])).filter((f) => !GESHI_READING.art[f])).toEqual([]);
    expect(sentencesOf(GESHI).filter((x) => x.text.includes("空が、高くなるころ"))).toEqual([]);
  });
  it("一年のいつでも開けるので「今日・明日・昨日」を言わない。補足は 800 字まで", () => {
    const words = [...sentencesOf(GESHI).map((s) => s.text), ...GESHI.questions.flatMap((q) => [q.q, q.a])];
    expect(words.map((t) => t.replace("じょうきょうれき", "")).filter((t) => /今日|明日|昨日|きょう|あした|きのう/.test(t))).toEqual([]);
    expect(GESHI.notes.reduce((n, x) => n + x.text.length, 0)).toBeLessThanOrEqual(800);
  });
});
