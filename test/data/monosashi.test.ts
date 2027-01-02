// @vitest-environment jsdom
// 共通ページ「季節の、ものさし」（下書き）の、文・図・シート。期待値は、図の計算（src/reading/monoSky.ts）を通さずに、shared の天文の計算か、ここに別に書いた式から出す。
import { act, createElement, type FunctionComponent } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NAOJ_SOLAR_TERMS, SOLAR_TERMS } from "../../shared/solarTerms";
import { altitudeCrossing, solarAltitude, solarNoon, solarTimes, stationLatLon } from "../../shared/sunTimes";
import { BeamsFig, DayLineFig, HorizonFig, LightHeatFig, NoonSplitFig, SunDayFig, TwoTownsFig, YearBandFig, YearsFig } from "../../src/reading/monoFigs";
import { MONOSASHI, monoSentences } from "../../src/reading/monosashi";
import { EIGHT_DAYS } from "../../src/reading/monoSky";
import { noonParts } from "../../src/reading/noonParts";
import { MonosashiSheet } from "../../src/reading/MonosashiSheet";
import { YEAR_NORMALS } from "../../src/reading/yearNormals";

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
});
/** 開いた画面は、試験の終わりに片づける（あとから届く描き直しが、画面の無い所で動いて落ちないように）。 */
const roots: Root[] = [];
const close = () => act(() => roots.splice(0).forEach((r) => r.unmount()));
afterEach(close);
function open(Fig: FunctionComponent) {
  close();
  const host = document.createElement("div");
  document.body.replaceChildren(host);
  const root = createRoot(host);
  roots.push(root);
  act(() => root.render(createElement(Fig)));
  const all = (q: string) => [...document.body.querySelectorAll(q)];
  return {
    all,
    one: (q: string) => document.body.querySelector(q)!,
    texts: () => all("svg text").map((t) => t.textContent!),
    text: (w: string) => all("svg text").find((t) => t.textContent === w)!,
    cells: () => all(".rd-scrub-says b").map((c) => c.textContent),
    said: () => document.body.querySelector(".sr-only")!.textContent!,
    label: () => document.body.querySelector("svg[role=img]")!.getAttribute("aria-label")!,
    pick: (w: string) => act(() => (all(".rd-picks button").find((b) => b.textContent === w) as HTMLButtonElement).click()),
    to: (i: number, k = 0) => act(() => {
      const e = host.querySelectorAll<HTMLInputElement>("input[type=range]")[k]!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(e, String(i));
      e.dispatchEvent(new Event("input", { bubbles: true }));
    }),
  };
}
const num = (e: Element, k: string) => Number(e.getAttribute(k));
const pts = (e: Element) => [...e.getAttribute("d")!.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
const textOf = (id: string) => monoSentences().find((s) => s.id === id)!.text.replaceAll("\u200b", "").replace(/\s/g, " ");

// ---- 図を通さない計算 ----
const RAD = Math.PI / 180;
const at = (town: string) => stationLatLon(YEAR_NORMALS.find((x) => x.town === town)!.blockNo)!;
const KOCHI = at("高知");
const day = (n: number) => new Date(Date.UTC(2027, 0, 1 + n)).toISOString().slice(0, 10);
const nth = (mmdd: string) => (Date.parse(`2027-${mmdd}T00:00:00Z`) - Date.UTC(2027, 0, 1)) / 86_400_000;
const [HARU, NATSU, AKI, FUYU] = [nth("03-21"), nth("06-21"), nth("09-23"), nth("12-22")] as const;
const len = (date: string, p = KOCHI) => { const t = solarTimes(date, p.lat, p.lon); return t.set - t.rise; };
const noon = (date: string, p = KOCHI) => solarNoon(date, p.lon);
const high = (date: string, p = KOCHI) => solarAltitude(date, noon(date, p), p.lat, p.lon);
const hm = (m: number) => `${Math.floor(Math.round(m) / 60)}:${String(Math.round(m) % 60).padStart(2, "0")}`;
const hours = (m: number) => `${Math.floor(Math.round(m) / 60)}時間${Math.round(m) % 60}分`;
/** 2 つの目盛りの字から、数 → 座標の式を作る。 */
const scale = (p0: number, v0: number, p1: number, v1: number) => (v: number) => p0 + ((p1 - p0) * (v - v0)) / (v1 - v0);
/** 昔の空：傾き（度）から、真昼の高さと昼の長さ（高知の緯度）。赤道の太陽（時角と赤緯）の関係だけで、図とは別に書いた。 */
const PHI = KOCHI.lat;
const oldHigh = (decl: number) => 90 - Math.abs(PHI - decl);
const oldDay = (decl: number, lat = PHI) => {
  let [a, b] = [0, 180];
  for (let k = 0; k < 60; k++) {
    const h = (a + b) / 2;
    const alt = Math.asin(Math.sin(lat * RAD) * Math.sin(decl * RAD) + Math.cos(lat * RAD) * Math.cos(decl * RAD) * Math.cos(h * RAD)) / RAD;
    if (alt > -0.833) a = h;
    else b = h;
  }
  return 8 * a;
};
/** 補足と仕様の紙に書いた傾き（度）。 */
const TILT = { now: 23.436, 1000: 23.566, 2000: 23.693, 10000: 24.233 } as const;

it("文の番号は重ならず、出典の印は一覧にあり、どの出典も使われている", () => {
  const ids = monoSentences().map((s) => s.id);
  expect(new Set(ids).size).toBe(ids.length);
  const used = new Set(monoSentences().flatMap((s) => (s.support ?? []).map((x) => (x.type === "計算" ? "N5" : x.id))));
  expect([...used].sort()).toEqual(MONOSASHI.sources.map((s) => s.id).sort());
  expect(MONOSASHI.sources.filter((s) => !s.url).map((s) => s.id)).toEqual(["K17", "N5"]);
  for (const s of MONOSASHI.sources) if (s.url) expect(s.url, s.id).toMatch(/^https:\/\//);
});

it("図の 8 つの節気の日付は、暦要項の 2027 年", () => {
  const want = SOLAR_TERMS.flatMap((t, k) => (t.lon % 45 === 0 ? [[t.ja, NAOJ_SOLAR_TERMS[2027]![k]!.slice(0, 5)]] : []));
  expect([...EIGHT_DAYS].map((x) => [...x])).toEqual(want);
});

/** 文が、その言葉をそのまま含む（計算の数を、文の字とつなぐ）。 */
const says = (id: string, ...words: string[]) => words.forEach((w) => expect(textOf(id), id).toContain(w));
const THREE = [NATSU, HARU, FUYU] as const;
const wide = (s: string) => s.replace("時間", " 時間 ").replace("分", " 分");

it("一〜六章・八章の数は、計算と合う（本文の字も、補足の字も）", () => {
  const [su, wi] = [len(day(NATSU)), len(day(FUYU))];
  says("k1-3", "夏至のころの帯は十四時間あまり、冬至のころは十時間足らず");
  expect([Math.floor(su / 60), Math.ceil(wi / 60)]).toEqual([14, 10]);
  says("h-1", `夏至 ${wide(hours(su))}、冬至 ${wide(hours(wi))}`);
  // 二章：まん中・空気なしとの差は、一年を通して八分から九分ほど
  says("k2-8", "八分から九分ほど長く");
  const more = Array.from({ length: 365 }, (_, n) => len(day(n)) - (altitudeCrossing(day(n), 0, false, KOCHI.lat, KOCHI.lon)! - altitudeCrossing(day(n), 0, true, KOCHI.lat, KOCHI.lon)!));
  expect([Math.round(Math.min(...more)), Math.round(Math.max(...more))]).toEqual([8, 9]);
  says("h-2", "地平線の下 0.833 度", `春分・秋分 ${more[HARU]!.toFixed(1)} 分、夏至・冬至 ${more[NATSU]!.toFixed(1)} 分`);
  expect([more[AKI]!.toFixed(1), more[FUYU]!.toFixed(1)]).toEqual([more[HARU]!.toFixed(1), more[NATSU]!.toFixed(1)]);
  // 三章：いちばん遅い日・早い日・ひらき
  const noons = Array.from({ length: 365 }, (_, n) => noon(day(n)));
  const [late, early] = [Math.max(...noons), Math.min(...noons)];
  const jp = (v: number) => {
    const d = day(noons.indexOf(v));
    return `${+d.slice(5, 7)} 月 ${+d.slice(8)} 日（${hm(v).replace(":", " 時 ")} 分）`;
  };
  says("h-3", `いちばん遅い日が ${jp(late)}、いちばん早い日が ${jp(early)}`);
  says("k3-6", "二月の半ばにいちばん遅く、十一月の初めにいちばん早く");
  expect([day(noons.indexOf(late)), day(noons.indexOf(early))]).toEqual(["2027-02-11", "2027-11-03"]);
  says("k3-7", "三十分ほど");
  expect(late - early).toBeCloseTo(30.7, 1);
  // 四章・五章
  const highs = THREE.map((n) => high(day(n)));
  says("k4-2", "八十度ほど", "三十三度");
  expect([Math.round(highs[0]!), Math.round(highs[2]!)]).toEqual([80, 33]);
  says("h-5", `夏至 ${highs[0]!.toFixed(1)} 度、春分 ${highs[1]!.toFixed(1)} 度、冬至 ${highs[2]!.toFixed(1)} 度`);
  const cm = highs.map((a) => Math.round(100 / Math.tan(a * RAD)));
  says("k4-4", "二十センチ足らず", "一メートル半をこえます");
  says("h-5", `${cm[0]} センチ、${cm[1]} センチ、1 メートル ${cm[2]! - 100} センチ`, `約 ${Math.round(1 / Math.tan(5 * RAD))} 倍`);
  const times = highs.map((a) => 1 / Math.sin(a * RAD));
  says("k5-6", "一・八倍ほど");
  expect(times[2]!.toFixed(1)).toBe("1.8");
  says("k5-7", "夏至の真昼の半分あまり");
  says("h-6", `夏至 ${times[0]!.toFixed(2)} 倍、春分 ${times[1]!.toFixed(2)} 倍、冬至 ${times[2]!.toFixed(2)} 倍`, `夏至の真昼の ${Math.round((100 * times[0]!) / times[2]!)}％`);
  // 六章
  const step = (n: number) => Math.abs(len(day(n + 1)) - len(day(n))) * 60;
  says("k6-6", "一日に二分ほどずつ", "数秒しか変わりません");
  says("h-7", "春分のころ約 2 分、秋分のころ約 2 分", "次の日までは 3 秒未満", "一日に変わる長さは 20 秒ほど");
  for (const n of [HARU, AKI]) expect(Math.round(step(n) / 60)).toBe(2);
  for (const n of [NATSU, FUYU]) {
    expect(step(n)).toBeLessThan(3);
    for (const m of [n - 8, n + 7]) expect(Math.abs(step(m) - 20)).toBeLessThan(5);
  }
  // 八章
  const [sap, nah] = [high(day(NATSU), at("札幌")), high(day(NATSU), at("那覇"))];
  says("k8-3", "札幌で七十度ほど", "那覇では八十七度");
  expect([Math.round(sap), Math.round(nah)]).toEqual([70, 87]);
  const clock = (v: number) => `${hm(v).replace(":", " 時 ")} 分`;
  says("h-9", `札幌 ${sap.toFixed(1)} 度、那覇 ${nah.toFixed(1)} 度`, `札幌 ${clock(noon(day(NATSU), at("札幌")))}、高知 12 時 ${Math.round(noon(day(NATSU))) - 720} 分`);
  says("k8-5", "四分です");
  expect(solarNoon(day(NATSU), 134) - solarNoon(day(NATSU), 135)).toBeCloseTo(4, 2);
  says("k8-6", "札幌では十一時半すぎ");
});

it("三章：速さの分はひと山、傾きの分はふた山。一日の働きの秒数は、本文と補足のとおり", () => {
  const all = Array.from({ length: 366 }, (_, n) => ({ ...noonParts(day(n)), noon: noon(day(n)) - 720 - (135 - KOCHI.lon) * 4 }));
  const step = (k: "speed" | "tilt") => all.slice(0, 365).map((v, n) => (all[n + 1]![k] - v[k]) * 60);
  const tops = (k: "speed" | "tilt") => all.slice(0, 365).filter((v, n) => v[k] > all[(n + 364) % 365]![k] && v[k] >= all[(n + 1) % 365]![k]).length;
  expect([tops("speed"), tops("tilt")]).toEqual([1, 2]);
  says("k3-17", "速さの分が八秒ほど、傾きの分が二十秒ほど");
  says("h-4", "一日に最大 8 秒ほど", "3 秒以内");
  expect(Math.round(Math.max(...step("speed").map(Math.abs)))).toBe(8);
  for (const [n, w] of [[FUYU, "冬至"], [NATSU, "夏至"]] as const) says("h-4", `${w}のころ ${Math.round(step("tilt")[n]!)} 秒`);
  for (const n of [HARU, AKI]) expect(Math.abs(step("tilt")[n]! + 20)).toBeLessThan(1);
  expect(Math.max(...all.map((v) => Math.abs(v.speed + v.tilt - v.noon))) * 60).toBeLessThan(3.5);
});

it("九章の数は、傾きの式から出る（本文の字も、補足の字も）", () => {
  const dh = (n: 1000 | 2000 | 10000) => oldHigh(TILT[n]) - oldHigh(TILT.now);
  const dd = (n: 1000 | 2000 | 10000, lat = PHI, s = 1) => Math.abs(oldDay(s * TILT[n], lat) - oldDay(s * TILT.now, lat));
  says("c-2", `2027 年 ${TILT.now.toFixed(2)} 度、千年前 ${TILT[1000].toFixed(2)} 度、二千年前 ${TILT[2000].toFixed(2)} 度`);
  says("c-3", `千年前 ${dh(1000).toFixed(2)} 度・二千年前 ${dh(2000).toFixed(2)} 度`, `${dd(1000).toFixed(1)} 分・${dd(2000).toFixed(1)} 分長く`, `${dd(1000, PHI, -1).toFixed(1)} 分・${dd(2000, PHI, -1).toFixed(1)} 分短く`);
  says("c-5", `傾き ${TILT[10000].toFixed(2)} 度`, `ちがい ${dh(10000).toFixed(2)} 度`, `高知 ${dd(10000).toFixed(1)} 分・札幌 ${dd(10000, at("札幌").lat).toFixed(1)} 分・那覇 ${dd(10000, at("那覇").lat).toFixed(1)} 分`);
  says("k9-4", "〇・一度あまり", "四分の一ほど");
  expect(dh(1000)).toBeGreaterThan(0.1);
  expect(dh(1000) / 0.53).toBeCloseTo(0.25, 1);
  says("k9-5", "一分足らず");
  expect(dd(1000)).toBeLessThan(1);
  says("k9-6", "〇・三度足らず", "二分足らず");
  expect(dh(2000)).toBeLessThan(0.3);
  expect(dd(2000)).toBeLessThan(2);
  says("k9-9", "〇・三度足らず");
  expect(MONOSASHI.questions.find((q) => q.id === "q3")!.a).toContain("〇・一度あまり");
});

it("七章：七つの町で、寒さの底と暑さの頂は、ひと月前後から五十日ほどあと", () => {
  const lag = (sign: 1 | -1, from: number) => YEAR_NORMALS.flatMap(({ t }) => {
    const top = Math.max(...t.map((v) => v * sign));
    return t.flatMap((v, n) => (v * sign === top ? [(n - from + 365) % 365] : []));
  });
  const [hot, cold] = [lag(1, NATSU), lag(-1, FUYU)];
  says("k7-6", "ひと月前後から、五十日ほどあと");
  expect(MONOSASHI.questions.find((q) => q.id === "q2")!.a).toContain("ひと月ほどから、五十日あまりあと");
  says("h-8", `夏至の ${Math.min(...hot)}〜${Math.max(...hot)} 日あと`, `冬至の ${Math.min(...cold)}〜${Math.max(...cold)} 日あと`);
  expect([Math.min(...hot, ...cold), Math.max(...hot, ...cold)]).toEqual([28, 52]);
});

/** 書き手の一覧（出典の一覧_第7版）の「使う所」から写した。N5 はアプリの計算。 */
it("出典の印は、一覧の使う所のとおり", () => {
  const refs = Object.fromEntries(monoSentences().map((s) => [s.id, (s.support ?? []).map((x) => (x.type === "計算" ? "N5" : x.id)).sort().join(" ")]));
  const want = { "k2-4": "K1", "k2-9": "K2", "k3-20": "K3", "k7-5": "K7", "k7-7": "K20", "k8-2": "K5", "k8-5": "K6", "k9-4": "K17 N5", "k9-10": "K19", "k9-14": "K19", "h-2": "K1 K2 N5", "h-3": "K3 N5", "h-4": "K3 N5", "c-4": "K17 N5", "c-7": "K19" };
  for (const [id, w] of Object.entries(want)) expect(refs[id], id).toBe(w);
});

it("一年の帯：どの日も、帯の両端・丸・昼の面・升が、その日の日の出・真昼・日の入り", () => {
  const f = open(YearBandFig);
  const x = scale(num(f.text("6時"), "x"), 360, num(f.text("18時"), "x"), 1080);
  const area = pts(f.one("path.rd-dr-wash"));
  expect(area).toHaveLength(730);
  const way = pts(f.one("path.rd-dr-trail"));
  for (const n of [0, 41, HARU, 125, NATSU, AKI, 306, FUYU, 364]) {
    f.to(n);
    const t = solarTimes(day(n), KOCHI.lat, KOCHI.lon);
    const band = f.one(".rd-mo-band");
    expect(num(band, "x1")).toBeCloseTo(x(t.rise), 3);
    expect(num(band, "x2")).toBeCloseTo(x(t.set), 3);
    expect(num(f.one("circle"), "cx")).toBeCloseTo(x(noon(day(n))), 3);
    for (const [p, want] of [[area[n]!, t.rise], [area[729 - n]!, t.set], [way[n]!, noon(day(n))]] as const) {
      expect(p[0]).toBeCloseTo(x(want), 0);
      expect(p[1]).toBeCloseTo(num(band, "y1"), 0);
    }
    expect(f.cells()).toEqual([hm(t.rise), hours(t.set - t.rise), hm(t.set)]);
  }
  f.to(NATSU);
  expect(f.said()).toBe("高知、6月21日、夏至。日の出は4:56、昼の長さは14時間23分、日の入りは19:19。空の真昼は12:08。");
});

it("地平線の太陽：4 つの数え方で、見えている太陽・ほんとうの場所・昼の長さが変わる", () => {
  const f = open(HorizonFig);
  const H = num(f.one("line.rd-dr-tick"), "y1");
  const base = altitudeCrossing(day(HARU), 0, false, KOCHI.lat, KOCHI.lon)! - altitudeCrossing(day(HARU), 0, true, KOCHI.lat, KOCHI.lon)!;
  for (const [edge, air, deg] of [["上の縁で数える", "空気がある", 50 / 60], ["上の縁で数える", "空気が無い", 16 / 60], ["まん中で数える", "空気がある", 34 / 60], ["まん中で数える", "空気が無い", 0]] as const) {
    f.pick(edge);
    f.pick(air);
    const sun = f.one("circle.rd-mo-seen");
    const r = num(sun, "r"), perDeg = r / (16 / 60);
    // 見えている太陽は、上の縁かまん中が地平線に重なる
    expect(num(sun, "cy") - (edge === "上の縁で数える" ? r : 0)).toBeCloseTo(H, 5);
    expect(num(f.one("circle.rd-dr-sun"), "cy")).toBeCloseTo(H, 5);
    const real = f.all("circle.rd-dr-before");
    expect(real).toHaveLength(air === "空気がある" ? 1 : 0);
    if (real[0]) expect((num(real[0], "cy") - H) / perDeg).toBeCloseTo(deg, 2);
    const got = altitudeCrossing(day(HARU), -deg, false, KOCHI.lat, KOCHI.lon)! - altitudeCrossing(day(HARU), -deg, true, KOCHI.lat, KOCHI.lon)!;
    expect(f.cells()).toEqual([deg ? `${deg.toFixed(2)}度下` : "地平線に重なる", hours(got), deg ? `${(got - base).toFixed(1)}分` : "なし"]);
  }
  f.pick("上の縁で数える");
  f.pick("空気がある");
  expect(f.cells()[1]).toBe(hours(len(day(HARU)))); // こよみの数え方は、ほかの図と同じ長さ
});

it("真昼の一年：三本の線は足すと合い、選んだ線の上に丸があり、働きは次の日との差", () => {
  const f = open(NoonSplitFig);
  const y = scale(num(f.text("0"), "y") - 4, 0, num(f.all("svg text").filter((t) => t.textContent === "10")[0]!, "y") - 4, 10);
  const curve = (k: string) => pts(f.one(`path[data-part=${k}]`));
  const [sum, speed, tilt] = ["noon", "speed", "tilt"].map(curve) as [ReturnType<typeof curve>, ReturnType<typeof curve>, ReturnType<typeof curve>];
  const mean = 720 + (135 - KOCHI.lon) * 4;
  const back = (p: number) => (p - y(0)) / (y(1) - y(0));
  for (let n = 0; n < 365; n += 7) {
    expect(back(sum[n]![1])).toBeCloseTo(noon(day(n)) - mean, 1);
    expect(Math.abs(back(speed[n]![1]) + back(tilt[n]![1]) - back(sum[n]![1]))).toBeLessThan(0.1);
  }
  // ひと山と、ふた山
  const tops = (xs: typeof sum) => xs.filter((p, n) => n > 3 && n < 361 && p[1] < xs[n - 3]![1] - 0.05 && p[1] < xs[n + 3]![1] - 0.05 && p[1] === Math.min(...xs.slice(n - 3, n + 4).map((q) => q[1]))).length;
  expect([tops(speed), tops(tilt)].every((n) => n > 0)).toBe(true);
  const near = (w: string, n: number) => Math.abs(num(f.text(w), "x") - sum[n]![0]);
  expect(near("いちばん遅い", 41)).toBeLessThan(20);
  expect(near("いちばん早い", 306)).toBeLessThan(20);
  for (const w of ["速さの分", "傾きの分", "足したもの"]) { // どれを選んでも、三本は見分けがつく
    f.pick(w);
    expect(new Set(f.all("path[data-part]").map((e) => e.getAttribute("class"))).size, w).toBe(3);
  }
  expect(f.all("line[data-legend]").map((e) => [e.getAttribute("data-legend"), e.getAttribute("class")])).toEqual(["noon", "speed", "tilt"].map((k) => [k, f.one(`path[data-part=${k}]`).getAttribute("class")]));
  expect(new Set(f.all("line[data-legend]").map((e) => e.getAttribute("class"))).size).toBe(3);
  expect(f.one(".rd-scrub-date").textContent).toBe("2月11日");
  expect(f.cells()).toEqual(["14.2分遅い", expect.stringMatching(/^(なし|[1-3]秒.*)$/), "12:20"]);
  f.to(306);
  expect(f.cells()[2]).toBe("11:49");
  expect(f.cells()[0]).toMatch(/^16\.\d分早い$/);
  f.to(FUYU);
  f.pick("傾きの分");
  expect(f.cells()).toEqual(["ほぼ0分", "22秒遅らせる", hm(noon(day(FUYU)))]);
  expect(f.all("path.rd-dr-main").map((e) => e.getAttribute("data-part"))).toEqual(["tilt"]);
  f.to(HARU);
  expect(f.cells()[1]).toBe("20秒早める");
  f.pick("速さの分");
  expect(f.cells().slice(0, 2)).toEqual(["7.4分遅い", "2秒遅らせる"]);
  expect(num(f.one("circle.rd-dr-sun"), "cy")).toBeCloseTo(speed[HARU]![1], 0);
  expect(f.texts()).not.toContain("いちばん遅い");
});

it("棒の影：高さと影は計算と合い、長い影は途中で止めて数で出し、地平線より下では描かない", () => {
  const f = open(SunDayFig);
  const at5 = (min: number) => (min - 240) / 5;
  const stick = f.one("line.rd-mo-stick");
  const one = num(stick, "y1") - num(stick, "y2");
  for (const [n, min] of [[HARU, 870], [NATSU, 730], [FUYU, 725], [FUYU, 980], [NATSU, 310]] as const) {
      f.to(at5(min));
      f.to(n, 1);
      const peak = (e: Element) => Math.min(...pts(e).map((p) => p[1]));
      const yy = scale(num(f.text("0度"), "y") - 4, 0, num(f.text("60"), "y") - 4, 60);
      expect(peak(f.one("path.rd-dr-main"))).toBeCloseTo(yy(high(day(n))), 0); // 選んだ日の線
      for (const [w, k] of [["夏至", 0], ["冬至", 1]] as const) expect(peak(f.all("path.rd-mo-thin")[k]!), w).toBeCloseTo(yy(high(day([NATSU, FUYU][k]!))), 0);
      expect(Math.abs(num(f.text("夏至"), "y") - yy(high(day(NATSU))))).toBeLessThan(20);
      const a = solarAltitude(day(n), min, KOCHI.lat, KOCHI.lon), s = 1 / Math.tan(a * RAD);
      const sh = f.one("line.rd-mo-shadow");
      expect((num(sh, "x2") - num(sh, "x1")) / one).toBeCloseTo(Math.min(s, 4), 5);
      expect(f.texts().includes("まだ先へ →")).toBe(s > 4);
      expect(f.cells()[0]).toBe(a < 1 ? "1度未満" : `${Math.round(a)}度`);
      const cm = Math.round(s * 100);
      expect(f.cells()[1]).toBe(cm >= 1000 ? `約${Math.round(s)}メートル` : cm >= 100 ? `${Math.floor(cm / 100)}メートル${cm % 100 ? `${cm % 100}センチ` : ""}` : `${cm}センチ`);
      expect(f.cells()[2]).toBe(hm(noon(day(n))));
      const y = scale(num(f.text("0度"), "y"), 0, num(f.text("60"), "y"), 60);
      expect(num(f.one("circle.rd-dr-sun"), "cy") + 4).toBeCloseTo(y(a), 3);
    }
    for (const min of [240, 295]) { // 夏至の 4:55 は、こよみの日の出の 1 分前。太陽のまん中は、地平線の 1 度ほど下
    f.to(at5(min));
    expect(f.all("line.rd-mo-shadow")).toHaveLength(0);
    expect(f.all("circle.rd-dr-sun")).toHaveLength(0);
    expect(f.cells().slice(0, 2)).toEqual(["地平線の下", "なし"]);
    expect(f.label()).toContain("影はなし");
    expect(f.texts()).toContain("太陽のまん中が、地平線の下");
  }
});

it("光の束：束の幅は三本とも同じで、地面に広がる幅は 1 ÷ sin（高さ）", () => {
  const f = open(BeamsFig);
  const across = f.all("line.rd-mo-across").map((e) => Math.hypot(num(e, "x2") - num(e, "x1"), num(e, "y2") - num(e, "y1")));
  const wide = f.all("line.rd-mo-ground").map((e) => num(e, "x2") - num(e, "x1"));
  [NATSU, HARU, FUYU].forEach((n, k) => {
    const a = high(day(n));
    expect(across[k]).toBeCloseTo(across[0]!, 5);
    expect(wide[k]! / across[k]!).toBeCloseTo(1 / Math.sin(a * RAD), 5);
    const [foot, top] = [f.all("path.rd-dr-wash")[k]!.getAttribute("d")!.match(/M([\d.]+) ([\d.]+)l(-?[\d.]+) (-?[\d.]+)/)!].flatMap((m) => [[+m[1]!, +m[2]!], [+m[3]!, +m[4]!]]) as [number[], number[]];
    expect(foot[1]).toBe(num(f.one("line.rd-dr-tick"), "y1"));
    expect(Math.atan2(-top[1]!, -top[0]!) / RAD).toBeCloseTo(a, 3); // 束の傾きは、真昼の太陽の高さ
  });
  expect(f.all("text.rd-dt-key").map((t) => t.textContent)).toEqual(["1.02倍", "1.20倍", "1.84倍"]);
});

it("昼の長さの線：反対の側に同じくらいの昼があり、向きと次の日までの差が合う", () => {
  const f = open(DayLineFig);
  for (const [n, way] of [[34, "長くなる途中"], [HARU, "長くなる途中"], [200, "短くなる途中"], [311, "短くなる途中"], [340, "短くなる途中"], [360, "長くなる途中"]] as const) {
    f.to(n);
    const gap = Math.round((len(day(n + 1)) - len(day(n))) * 60), g = Math.abs(gap);
    expect(f.cells()).toEqual([hours(len(day(n))), way, `${gap < 0 ? "−" : "＋"}${g >= 60 ? `${Math.floor(g / 60)}分` : ""}${g % 60}秒`]);
    const [, m, d] = f.said().match(/昼は、(\d+)月(\d+)日にも/)!;
    const other = nth(`${m!.padStart(2, "0")}-${d!.padStart(2, "0")}`);
    expect(Math.abs(len(day(other)) - len(day(n)))).toBeLessThan(1.1);
    const curve = pts(f.one("path.rd-mo-year")), sun = f.one("circle.rd-dr-sun"); // 線の上に、丸がある
    expect([curve[n]![0], curve[n]![1]].map((v, k) => Math.abs(v - num(sun, k ? "cy" : "cx")) < 0.1)).toEqual([true, true]);
    expect(Math.sign(len(day(other + 1)) - len(day(other)))).toBe(-Math.sign(gap));
    expect(f.texts().some((t) => t.includes(`${m}月${d}日`))).toBe(true);
  }
  for (const [n, w] of [[NATSU, "夏至"], [FUYU, "冬至"]] as const) {
    f.to(n);
    expect(f.cells()[1]).toBe("折り返し");
    expect(f.texts()).toContain(`${w}は、折り返しの日`);
    expect(f.all("circle")).toHaveLength(1);
  }
});

it("昼の長さと気温：町を替えると両方の線・頂・底・升が替わり、前の町の数が残らない", () => {
  const f = open(LightHeatFig);
  for (const { town, t } of YEAR_NORMALS) {
    f.pick(town);
    for (const n of [NATSU, 30]) {
      f.to(n);
      const hot = t.flatMap((v, k) => (v === Math.max(...t) ? [k - NATSU] : []));
      const lag = hot.length > 1 ? `${hot[0]}〜${hot.at(-1)}日` : `${hot[0]}日`;
      expect(f.cells(), town).toEqual([hours(len(day(n), at(town))), `${(t[n]! / 10).toFixed(1).replace("-", "−")}℃`, lag]);
      const yt = scale(num(f.text("0度"), "y") - 4, 0, num(f.text("20度"), "y") - 4, 200);
      const yl = scale(num(f.text("10時間"), "y") - 4, 600, num(f.text("15時間"), "y") - 4, 900);
      expect(num(f.one("circle.rd-dr-ring"), "cy")).toBeCloseTo(yt(t[n]!), 3);
      expect(num(f.one("circle.rd-dr-sun"), "cy")).toBeCloseTo(yl(len(day(n), at(town))), 3);
      const temp = pts(f.one("path.rd-mo-year")), light = pts(f.one("path.rd-dr-main"));
      expect(temp[n]![1]).toBeCloseTo(yt(t[n]!), 0);
      expect(light[n]![1]).toBeCloseTo(yl(len(day(n), at(town))), 0);
      // 帯は、頂と底の日を覆う。点線は、夏至と冬至の日
      const zones = f.all("rect.rd-dr-zone").map((e) => [num(e, "x"), num(e, "x") + num(e, "width")] as const);
      [1, -1].forEach((g, k) => {
        const days = t.flatMap((v, m) => (v * g === Math.max(...t.map((q) => q * g)) ? [temp[m]![0]] : []));
        expect(Math.abs(zones[k]![0] + 1 - days[0]!)).toBeLessThan(0.1);
        expect(Math.abs(zones[k]![1] - 1 - days.at(-1)!)).toBeLessThan(0.1);
      });
      expect(f.all("line.rd-mo-dash").map((e, k) => Math.abs(num(e, "x1") - temp[[NATSU, FUYU][k]!]![0]) < 0.1)).toEqual([true, true]);
    }
    expect(f.label()).toContain(`${town}の一年`);
    const cold = t.flatMap((v, k) => (v === Math.min(...t) ? [(k - FUYU + 365) % 365] : []));
    expect(f.said()).toContain(`寒さの底は、冬至の${cold.length > 1 ? `${cold[0]}〜${cold.at(-1)}` : cold[0]}日あと`);
  }
});

it("二つの町：帯・真昼・高さは、それぞれの町の計算。西の町ほど真昼が遅い", () => {
  const f = open(TwoTownsFig);
  const x = scale(num(f.text("6時"), "x"), 360, num(f.text("18時"), "x"), 1080);
  for (const town of ["網走", "札幌", "東京", "大阪", "那覇", "石垣島"]) {
    f.pick(town);
    for (const n of [NATSU, FUYU]) {
      f.to(n);
      const bands = f.all(".rd-mo-band"), dots = f.all("circle");
      [KOCHI, at(town)].forEach((p, k) => {
        const t = solarTimes(day(n), p.lat, p.lon);
        expect(num(bands[k]!, "x1")).toBeCloseTo(x(t.rise), 3);
        expect(num(bands[k]!, "x2")).toBeCloseTo(x(t.set), 3);
        expect(num(dots[k]!, "cx")).toBeCloseTo(x(noon(day(n), p)), 3);
        expect(f.texts()).toContain(`真昼の高さ${Math.round(high(day(n), p))}度`);
        for (const v of [t.rise, noon(day(n), p), t.set]) expect(f.texts()).toContain(hm(v));
      });
      expect(f.said()).toContain(`真昼の高さは${Math.round(high(day(n), at(town)))}度。`);
      const gap = Math.round((len(day(n), at(town)) - len(day(n))) * 60), g = Math.abs(gap);
      expect(f.cells()).toEqual([hours(len(day(n), at(town))), `${gap < 0 ? "−" : "＋"}${g >= 60 ? `${Math.floor(g / 60)}分` : ""}${g % 60}秒`, hm(noon(day(n), at(town)))]);
    }
  }
});

it("年を動かす：今とのちがいは傾きから出て、春分・秋分は重なり、月日と時計の時刻は出ない", () => {
  const f = open(YearsFig);
  const sign = (v: number, d: number, u: string) => `${v > 0 ? "＋" : "−"}${Math.abs(v).toFixed(d)}${u}`;
  for (const [w, n] of [["千年前", 1000], ["二千年前", 2000], ["一万年前", 10000]] as const) {
    f.pick(w);
    const e = TILT[n];
    expect(f.cells(), w).toEqual([sign(oldHigh(e) - oldHigh(TILT.now), 2, "度"), sign(oldDay(e) - oldDay(TILT.now), 1, "分"), sign(oldDay(-e) - oldDay(-TILT.now), 1, "分")]);
    expect(f.one('[data-old="春分・秋分"]').getAttribute("d")).toBe(f.one('[data-arc="春分・秋分"]').getAttribute("d"));
    for (const w2 of ["夏至", "冬至"]) expect(f.one(`[data-old="${w2}"]`).getAttribute("d")).not.toBe(f.one(`[data-arc="${w2}"]`).getAttribute("d"));
    expect(f.label()).toContain(n > 3000 ? "夏至は今より少し高く、冬至は少し低い" : "どれもほとんど重なる");
    const top = (q: string) => Math.min(...pts(f.one(q)).map((p) => p[1]));
    expect(top('[data-zoom="old"]')).toBeLessThan(top('[data-zoom="now"]'));
    // 大きくした図の丸は、太陽の見かけの直径（約 0.53 度）と同じ縮尺
    const per = (top('[data-zoom="now"]') - top('[data-zoom="old"]')) / (e - TILT.now);
    if (n === 10000) expect((2 * num(f.one("circle"), "r")) / per).toBeCloseTo(0.53, 1);
    expect(f.texts().includes("（目安）")).toBe(n > 3000);
    expect(f.said()).toContain("春分と秋分は、高さも昼の長さも変わらない");
    expect(document.body.textContent).not.toMatch(/\d月\d|\d:\d\d/);
  }
  f.to(100);
  expect(f.cells()).toEqual(["同じ", "同じ", "同じ"]);
  expect(f.all("[data-old]")).toHaveLength(0);
  expect(f.label()).not.toContain("重ねた");
});

it("シート：章 10・図 9、計算していない物の断り、要の一文、話への行き先、補足と出典が出る", () => {
  const f = open(() => createElement(MonosashiSheet, { onClose: () => {} }));
  const words = (q: string) => f.all(q).map((e) => e.textContent!.replaceAll("\u200b", ""));
  const titles = ["昼の、長さと位置", "数え方の、約束", "空の真昼、時計の正午", "太陽の、高さ", "光の、広がり", "向きと、速さ", "あとから来る、暖かさ", "立つ場所", "変わるもの、変わらないもの", "暦が、名前を置く場所"];
  expect(words(".rd-mono .rd-tz-title")).toEqual(titles);
  expect(words(".rd-mono .rd-toc-title")).toEqual(titles);
  const figs = f.all("figure.rd-fig");
  expect(figs).toHaveLength(9);
  expect(figs.map((e) => e.closest("[data-section]")!.getAttribute("data-section"))).toEqual(["band", "count", "noon", "height", "spread", "speed", "warm", "place", "years"]);
  expect(figs[8]!.textContent!.replaceAll("\u200b", "")).toContain("土地の動き、海面、空気や雲、気温や天気、自転の速さの変化、太陽との距離は、入れていません");
  expect(f.all("p.rd-lead")).toHaveLength(11);
  // 行き先：九章には無く、十章は 8 話ぜんぶ
  const go = Object.fromEntries(f.all("[data-section]").map((s) => [s.getAttribute("data-section"), [...s.querySelectorAll(".rd-go small")].map((e) => e.textContent)]));
  expect(go.count).toEqual(["春分"]);
  expect(go.spread).toEqual(["季節の空"]);
  expect(go.years).toEqual([]);
  expect(go.names).toEqual(["立春", "春分", "立夏", "夏至", "立秋", "秋分", "立冬", "冬至"]);
  expect(words(".rd-fold > summary")).toEqual(["補足：計算の前提", "補足：一〜八章の数", "補足：九章の数", "補足：十章のもと", "出典"]);
  expect(f.all(".rd-sources li")).toHaveLength(MONOSASHI.sources.length);
  expect(f.all(".rd-q")).toHaveLength(4);
});

it("ほかの話からの行き先：start の章から開く。渡さなければ頭のまま", () => {
  const seen: string[] = [];
  Element.prototype.scrollIntoView = function (this: Element) { seen.push(this.getAttribute("data-section")!); };
  open(() => createElement(MonosashiSheet, { onClose: () => {} }));
  expect(seen).toEqual([]);
  open(() => createElement(MonosashiSheet, { onClose: () => {}, start: "height" }));
  expect(seen).toEqual(["height"]);
  expect(MONOSASHI.sections[3]!.id).toBe("height"); // 季節の空の「四章へ」
});
