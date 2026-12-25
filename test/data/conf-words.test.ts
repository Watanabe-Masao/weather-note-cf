// 信頼度の説明は出どころで分ける（12/14 保守。design-system 4.0a「気象庁の言葉とアプリの言葉を分ける」）。
// 前は、気象庁の週間天気予報の信頼度にも、Weather Note がアンサンブルから計算した印の説明（「計算のばらつきが大きい」）を出していた。
// 気象庁の信頼度の言葉は気象庁の定義（確度が高い・やや高い・やや低い予報）。答えは手で書いた。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { isJmaConfidence } from "../../src/sourceTag";
import { Badge, Conf } from "../../src/ui/kit";

function has(html: string, want: string, not: string) {
  if (!html.includes(want)) throw new Error(`「${want}」が無い：${html}`);
  if (html.includes(not)) throw new Error(`「${not}」がある：${html}`);
}
const row = (o: Record<string, unknown>) => ({ date: "2026-12-18", n: 18, type: "forecast", provider: "open-meteo", raw: {}, quality: {}, confidence: "C", ...o }) as unknown as WeatherRow;

describe("信頼度の札の説明（title）", () => {
  it("気象庁の信頼度は気象庁の言葉", () => has(renderToStaticMarkup(createElement(Conf, { value: "C", jma: true })), "確度がやや低い予報", "ばらつき"));
  it("補完の日の印は Weather Note の計算の言葉", () => has(renderToStaticMarkup(createElement(Conf, { value: "C", jma: false })), "ばらつき", "確度"));
  it("日の札：週間は気象庁、補完はアプリの計算", () => {
    has(renderToStaticMarkup(createElement(Badge, { kind: "weekly", confidence: "B" })), "確度がやや高い予報", "ばらつき");
    has(renderToStaticMarkup(createElement(Badge, { kind: "filled", confidence: "B" })), "ばらつき", "確度");
  });
});

describe("信頼度の出どころ（isJmaConfidence）", () => {
  it("気象庁の発表から取った信頼度だけ気象庁", () => {
    if (!isJmaConfidence(row({ jmaSources: { confidence: { kind: "VPFW51", issuedAt: "2026-12-14T11:00:00+09:00" } } }))) throw new Error("気象庁の信頼度を気象庁と見ない");
    if (isJmaConfidence(row({ jmaSources: { max: { kind: "VPFW51", issuedAt: "2026-12-14T11:00:00+09:00" } } }))) throw new Error("最高だけ気象庁の日の信頼度を気象庁と見た");
    if (isJmaConfidence(row({}))) throw new Error("補完の日を気象庁と見た");
  });
});
