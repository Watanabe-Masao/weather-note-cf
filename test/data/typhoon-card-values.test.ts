// 台風のカード（src/ui/TyphoonCard.tsx）：最大風速の欄は最大風速の値（瞬間風速と取り違えない）。
// 12/13 試験の在り方の外の審査 T1-05（P1）：最大風速に t.gust を渡しても、関わる試験が通っていた。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { TyphoonNow } from "../../shared/typhoonForecast";
import { TyphoonCard } from "../../src/ui/TyphoonCard";

// 高知（47893）の上に強風域がある台風。最大風速 25 m/s・最大瞬間風速 35 m/s（違う値にして取り違えを見分ける）。
const t = (o: Partial<TyphoonNow> = {}): TyphoonNow => ({
  tc: "TC2632", number: 32, name: "CEMPAKA", category: "台風", scale: null, intensity: null, issued: "2026-09-10T12:00:00+09:00",
  at: { lat: 33, lon: 133.5, location: "土佐湾", course: "北", speedKmh: 20 }, pressure: 980, wind: 25, gust: 35,
  gale: { lat: 33, lon: 133.5, km: 300 }, storm: null, warning: [], warningTimes: [], ahead: [], ...o,
});
const where = (x: TyphoonNow) =>
  renderToStaticMarkup(createElement(TyphoonCard, { station: "47893", info: { state: "ok", typhoons: [x], at: "2026-09-10T12:10:00+09:00" }, onCompare: () => {} }))
    .match(/<p class="typhoon-where">(.*?)<\/p>/)?.[1] ?? "（欄が無い）";

describe("台風のカードの最大風速", () => {
  it("最大風速 25・瞬間 35 なら「最大風速 25m/s」", () => {
    expect(where(t())).toBe("土佐湾・北へ 20km/h・最大風速 25m/s");
  });
  it("最大風速が無く瞬間だけあるときは、最大風速を言わない（瞬間を最大と言わない）", () => {
    expect(where(t({ wind: null }))).toBe("土佐湾・北へ 20km/h");
  });
});
