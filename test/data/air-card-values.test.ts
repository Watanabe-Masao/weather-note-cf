// 空気のカード（src/ui/AirQualityCard.tsx）：過ぎた日の「PM2.5 日平均」と「黄砂 最大」を取り違えない。
// 12/13 試験の在り方の外の審査 T1-05（P1）：PM2.5 日平均の欄に黄砂の最大を渡しても、関わる試験が通っていた。
// 取得（useAir・useMeasured）は固定の値に差し替える。PM2.5 は 24 時間とも 12、黄砂は 15 時だけ 40（ほかは 5）。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { AirHour } from "../../shared/airQuality";

vi.mock("../../src/data/air", () => ({
  airInRange: () => true,
  useAir: () => ({
    unsupported: false,
    r: { kind: "past", hours: Array.from({ length: 24 }, (_, h): AirHour => ({ h, pm2_5: 12, pm10: null, dust: h === 15 ? 40 : 5, aod: null })) },
  }),
  useMeasured: () => ({ r: { hours: [], newestOut: null }, failed: false }),
}));

const { AirQualityCard } = await import("../../src/ui/AirQualityCard");

/** 値の欄（名前・値・単位・出どころ）を「名前=値 単位（出どころ）」の並びで。 */
const vals = () =>
  [...renderToStaticMarkup(createElement(AirQualityCard, { station: "47893", date: "2026-12-10", today: "2026-12-13", hours: [] })).matchAll(/<span class="aq-val"><small>(.*?)<\/small><b[^>]*>(.*?)<\/b><small>(.*?)<\/small><em>(.*?)<\/em><\/span>/g)]
    .map((m) => `${m[1]}=${m[2]} ${m[3]}（${m[4].replace(/<[^>]+>/g, "")}）`);

describe("空気のカードの値の欄（過ぎた日）", () => {
  it("PM2.5 日平均は 12、黄砂の最大は 40 で 15 時", () => {
    const v = vals();
    expect(v.find((x) => x.startsWith("PM2.5 日平均="))?.split("（")[0]).toBe("PM2.5 日平均=12 µg/m³");
    expect(v.find((x) => x.startsWith("黄砂 最大="))).toBe("黄砂 最大=40 µg/m³（CAMS・15時）");
  });
});
