// 比較日のまとめ：見込みの印は予報の側の値に付ける（12/13 段2 の審査 SA-03・SB-10、再審査 SA-R2-06、本番の誤り）。
// 「雨なし」と言えるのは、実績で気象庁の表が「--」（品質 none）のときだけ（DS-10、再審査 SA-R2-05）。0.0 は 0.5mm に届かない雨を含む。
// 答えは手で書いた（実装から写さない）。
import { describe, expect, it } from "vitest";
import { pairInsights } from "../../shared/insights/pair";
import type { Sky } from "../../shared/insights/types";
import type { WeatherRow } from "../../shared/types";

const row = (date: string, type: "actual" | "forecast", rain: number, extra: Record<string, unknown> = {}) =>
  ({ date, n: 10, type, provider: "JMA", raw: {}, quality: {}, max: 20, min: 10, rain, ...extra }) as unknown as WeatherRow;
const week = (r: WeatherRow) => [null, null, null, r, null, null, null];
const all = (a: WeatherRow, b: WeatherRow, sky: [Sky, Sky] = [null, null]) =>
  pairInsights({ target: a.date, compare: b.date, targetName: "今日", compareLabel: "'25/11/10（月）", targetWeek: week(a), compareWeek: week(b), targetSky: sky[0], compareSky: sky[1] });
const rainOf = (a: WeatherRow, b: WeatherRow) => all(a, b).find((i) => i.kind === "pair.rain");

describe("比較日のまとめの雨の行（見込みの印の置き場所）", () => {
  it("今日が予報・比較日が実績：見込みは今日の値に付く（前は比較日の実績の後ろに付いて見えた）", () => {
    const i = rainOf(row("2026-11-10", "forecast", 0), row("2025-11-10", "actual", 5.1));
    expect(i?.rows?.[0].v).toBe("今日 0.0mm（見込み）／比較日 5.1mm");
    expect(i?.rows?.[0].fc).toBeUndefined();
    expect(i?.text).toBe("比較日は雨が5.1mm降り、今日は雨が0.0mmの見込みです。");
  });
  it("比較日だけ予報：見込みは比較日の値に付き、比較日を「降り」と言わない", () => {
    const i = rainOf(row("2026-11-10", "actual", 0, { quality: { rain: "none" } }), row("2026-11-17", "forecast", 5.1));
    expect(i?.rows?.[0].v).toBe("今日 雨なし／比較日 5.1mm（見込み）");
    expect(i?.text).toBe("比較日は雨が5.1mmの見込み、今日は雨なしです。");
  });
  it("1mm 未満は雨なしと言わない（0.5mm は量を言う）", () => {
    const i = rainOf(row("2026-11-10", "actual", 0.5), row("2025-11-10", "actual", 5.1));
    expect(i?.rows?.[0].v).toBe("今日 0.5mm／比較日 5.1mm");
    expect(i?.text).toBe("比較日は雨が5.1mm降り、今日は雨が0.5mmです。");
  });
});

describe("実績の 0：「雨なし」は「--」（品質 none）のときだけ（DS-10）", () => {
  it("実績の 0.0（品質 none でない）は量を言う（前は雨なしと言っていた）", () => {
    const i = rainOf(row("2026-11-10", "actual", 0, { quality: { rain: "normal" } }), row("2025-11-10", "actual", 5.1));
    expect(i?.rows?.[0].v).toBe("今日 0.0mm／比較日 5.1mm");
  });
  it("実績の「--」（品質 none）は雨なし。左右を入れ替えても同じ", () => {
    expect(rainOf(row("2026-11-10", "actual", 0, { quality: { rain: "none" } }), row("2025-11-10", "actual", 5.1))?.rows?.[0].v).toBe("今日 雨なし／比較日 5.1mm");
    expect(rainOf(row("2026-11-10", "actual", 5.1), row("2025-11-10", "actual", 0, { quality: { rain: "none" } }))?.text).toBe("比較日は雨なし、今日は雨が5.1mmです。");
  });
});

describe("日照と天気の見込み（SA-R2-06）", () => {
  it("日照：今日が予報なら今日の値に見込み（前は「今日 1.0時間／比較日 7.0時間」と落ちていた）", () => {
    const s = all(row("2026-11-10", "forecast", 0, { sun: 1 }), row("2025-11-10", "actual", 0, { sun: 7 })).find((i) => i.kind === "pair.sun");
    expect(s?.rows?.[0].v).toBe("今日 1.0時間（見込み）／比較日 7.0時間");
    expect(s?.text).toBe("日照は比較日が7.0時間、今日は1.0時間の見込みです。");
  });
  it("日照：比較日だけ予報なら比較日の値に見込み", () => {
    const s = all(row("2026-11-10", "actual", 0, { sun: 1 }), row("2026-11-17", "forecast", 0, { sun: 7 })).find((i) => i.kind === "pair.sun");
    expect(s?.rows?.[0].v).toBe("今日 1.0時間／比較日 7.0時間（見込み）");
  });
  it("天気：今日が予報なら「（今日は晴れの見込み）」。同じ天気でも種類が違えば側ごとに言う", () => {
    const t = (sky: [Sky, Sky]) => all(row("2026-11-10", "forecast", 0), row("2025-11-10", "actual", 0), sky).find((i) => i.kind === "pair.sky")?.text;
    expect(t(["sun", "cloud"])).toBe("'25/11/10（月）は、くもりでした（今日は晴れの見込み）。");
    expect(t(["cloud", "cloud"])).toBe("'25/11/10（月）は、くもりでした（今日もくもりの見込み）。");
  });
  it("天気：両方実績で同じなら「今日と同じ」", () => {
    const t = all(row("2026-11-10", "actual", 0), row("2025-11-10", "actual", 0), ["cloud", "cloud"]).find((i) => i.kind === "pair.sky")?.text;
    expect(t).toBe("'25/11/10（月）は、今日と同じくもりでした。");
  });
});
