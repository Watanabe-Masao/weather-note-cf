// 〔こよみ〕の段の図（太陽の一年の通り道）：図の場所・向きの言葉を、暦要項の節気の日の、太陽の高さの計算（shared/sunTimes）と照らす。
// 図の式（傾き 23.44 度と通り道の場所）とは別の道で出した値とくらべるので、角度と言葉の取り違えがあれば落ちる。描いた絵の向きは、下の試験が svg から読む。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { NAOJ_SOLAR_TERMS, SOLAR_TERMS } from "../../shared/solarTerms";
import { solarAltitude, solarNoon } from "../../shared/sunTimes";
import { TiltedEarthFig } from "../../src/reading/geshiFigs";
import { RISSHUN_READING } from "../../src/reading/RisshunSheet";
import { northOf, placeName, sideWords, SunPathFig } from "../../src/reading/sunPath";

it("24 の節気の場所で、赤道の線からの北・南は、その日の真昼の太陽の高さから出した値と合う（0.3 度まで）", () => {
  const at = { lat: 35, lon: 135 };
  SOLAR_TERMS.forEach((t, k) => {
    const date = `2027-${NAOJ_SOLAR_TERMS[2027]![k]!.slice(0, 5)}`;
    const north = solarAltitude(date, solarNoon(date, at.lon), at.lat, at.lon) - (90 - at.lat);
    expect(Math.abs(north - northOf(t.lon)), t.ja).toBeLessThan(0.3);
    expect(placeName(t.lon)).toBe(t.ja);
  });
});
it("場所と向きの言葉：一年をまたぐ所も、春分・秋分の前後も", () => {
  expect([0, 180, 360, -180].map(sideWords)).toEqual(Array(4).fill("線の上"));
  expect([1, 359, 179, 181].map(sideWords)).toEqual(["線のすぐ北", "線のすぐ南", "線のすぐ北", "線のすぐ南"]);
  expect([45, 90, 270, 315].map(sideWords)).toEqual(["北へ16度", "北へ23度", "南へ23度", "南へ16度"]);
  expect([-45, 46, 359, 405].map(placeName)).toEqual(["立春", "立夏と小満の間", "啓蟄と春分の間", "立夏"]);
});

const draw = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/\u200b/g, "");
it("描いた絵の向き：空の輪も、横に開いた線も、夏至は上・冬至は下。太陽は春分から右の夏至へ進む", () => {
  const html = draw(createElement(SunPathFig, { term: "shunbun" }));
  // 名前の字の置き場所（はじめの 4 つが空の輪、あとが開いた線）
  const names = [...html.matchAll(/<text[^>]*?x="([\d.]+)"[^>]*?y="([\d.]+)"[^>]*>(春分|夏至|秋分|冬至)</g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), name: m[3]! }));
  const at = (list: typeof names, n: string) => list.find((p) => p.name === n)!;
  const sky = names.slice(0, 4), flat = names.slice(4);
  expect(sky.map((p) => p.name).sort()).toEqual(["春分", "夏至", "秋分", "冬至"].sort());
  for (const list of [sky, flat]) expect(at(list, "夏至").y).toBeLessThan(at(list, "冬至").y - 30);
  expect([at(sky, "夏至").x > at(sky, "春分").x, at(sky, "冬至").x < at(sky, "春分").x]).toEqual([true, true]); // 北を上にして外から見ると、手前は左から右へ
  expect([at(flat, "夏至").x > at(flat, "春分").x, at(flat, "冬至").x < at(flat, "春分").x]).toEqual([true, true]);
  const suns = [...html.matchAll(/<circle class="rd-dr-sun" cx="([\d.]+)" cy="([\d.]+)"/g)].map((m) => Number(m[1]));
  expect(suns).toHaveLength(2); // 上と下に 1 つずつ
});
it("立春の図：はじめは 315 度の立春で、冬至と春分のちょうど間（両どなりまで 45 度ずつ）。記事では、その文のすぐあとに出る", () => {
  const html = draw(RISSHUN_READING.figs.sunPath!.fig as Parameters<typeof draw>[0]);
  expect(html).toContain("いまの場所は立春、315度");
  const flat = (w: string) => Number([...html.matchAll(new RegExp(`<text[^>]*?x="([\\d.]+)"[^>]*>${w}<`, "g"))].at(-1)![1]);
  const [toji, own, shunbun] = ["冬至", "立春", "春分"].map(flat) as [number, number, number];
  expect(own - toji).toBeCloseTo(shunbun - own, 3);
  expect(own).toBeGreaterThan(toji);
  expect(html.match(/>45度</g)).toHaveLength(2);
  const blocks = RISSHUN_READING.a.sections.find((s) => s.id === "koyomi")!.blocks;
  const at = blocks.findIndex((b) => b.k === "fig" && b.fig === "sunPath");
  const before = blocks[at - 1]!;
  expect(before.k === "p" && before.s.map((x) => x.text).join("")).toContain("立春は、冬至と春分のちょうど間");
});
it("傾いた地球の絵：夏至は北の端が日の側、冬至は反対。昼の側は日の側、夜の側はその反対", () => {
  const html = draw(createElement(TiltedEarthFig));
  const num = (re: RegExp) => [...html.matchAll(re)].map((m) => m.slice(1).map(Number));
  const centers = num(/<circle class="rd-dr-ring" cx="([\d.]+)"/g).map(([x]) => x!);
  const suns = [...html.matchAll(/<text[^>]*?x="([\d.]+)"[^>]*>日</g)].map((m) => Number(m[1]));
  const north = [...html.matchAll(/<text[^>]*?x="([\d.]+)"[^>]*>北</g)].map((m) => Number(m[1]));
  // 半円の向き（A の sweep が 0 なら左の半分、1 なら右の半分。上から下へ引く）
  const side = (k: string) => [...html.matchAll(new RegExp(`<path class="${k}" d="M[\\d.]+ [\\d.]+A52 52 0 0 ([01])`, "g"))].map((m) => (m[1] === "0" ? -1 : 1));
  const day = side("rd-gs-day rd-door-glow"), night = side("rd-dr-shade");
  expect([centers.length, suns.length, north.length, day.length, night.length]).toEqual([2, 2, 2, 4, 2]);
  centers.forEach((c, i) => {
    const sun = Math.sign(suns[i]! - c);
    expect([day[i * 2], day[i * 2 + 1], night[i]]).toEqual([sun, sun, -sun]);
    expect(Math.sign(north[i]! - c)).toBe(i === 0 ? sun : -sun); // 軸はどちらの絵でも左へ傾く
  });
});
