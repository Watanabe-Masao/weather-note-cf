// 〔こよみ〕の段の図（太陽の一年の通り道）：図の場所・向きの言葉を、暦要項の節気の日の、太陽の高さの計算（shared/sunTimes）と照らす。
// 図の式（傾き 23.44 度と通り道の場所）とは別の道で出した値とくらべるので、南北や場所の取り違えがあれば落ちる。
import { expect, it } from "vitest";
import { NAOJ_SOLAR_TERMS, SOLAR_TERMS } from "../../shared/solarTerms";
import { solarAltitude, solarNoon } from "../../shared/sunTimes";
import { northOf, placeName, sideWords } from "../../src/reading/sunPath";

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
