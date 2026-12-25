// X1 PR 5a：端末が店から比べの材料を作る（src/data/x1/input.ts）。D2（比べの側が自分で頼みを持つ）と、店の材料の読み方。期待値は手で書いた。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { nearClaims, sideKey } from "../../shared/x1/near";
import { x1HourDates, x1InputOf } from "../../src/data/x1/input";
import { fakeStore } from "../support/store";

const S = "47893";
const TODAY = "2026-12-17";
const at = (hm: string) => Date.parse(`${TODAY}T${hm}:00+09:00`);
const hr = (date: string, n: number, temp: number) => ({ date, n, type: "actual", provider: "JMA-amedas", raw: {}, quality: {}, temp }) as unknown as WeatherRow;
const day = (date: string, type: "actual" | "forecast", max: number) => ({ date, n: +date.slice(8), type, provider: type === "forecast" ? "open-meteo" : "JMA", raw: {}, quality: {}, max, min: 5, rain: 0 }) as unknown as WeatherRow;
const hours24 = (date: string, peak: number) => Array.from({ length: 24 }, (_, i) => hr(date, i + 1, i + 1 === 14 ? peak : 10));
const storeOf = (asked: string[]) =>
  fakeStore({
    days: { "2026-12-10": day("2026-12-10", "actual", 16.4), "2026-12-16": day("2026-12-16", "actual", 17.5), [TODAY]: day(TODAY, "forecast", 18.0), "2026-12-18": day("2026-12-18", "forecast", 16.3), "2026-12-24": day("2026-12-24", "forecast", 13.1) },
    other: "ready",
    kind: "fixed",
    fetchedAt: 1,
    hours: { "2026-12-10": hours24("2026-12-10", 15.0), "2026-12-16": hours24("2026-12-16", 17.0), [TODAY]: hours24(TODAY, 18.9).slice(0, 15) },
    hoursAsked: asked,
  });

describe("X1 端末の比べの材料（PR 5a）", () => {
  it("時間の行が要る日：今日と、昨日・先週の今日の曜日（1〜T 時を作る日）だけ", () => {
    expect(x1HourDates(S, TODAY, TODAY, at("15:30")).sort()).toEqual(["2026-12-10", "2026-12-16", TODAY]);
  });
  it("頼んだ日は 1〜T 時の最高を作る。昨日・先週との差は 15 時までどうし（表の昨日 17.5 ではなく 17.0）", () => {
    const x = x1InputOf(storeOf(["2026-12-10", "2026-12-16", TODAY]), S, TODAY, TODAY, at("15:30"));
    const y = x.sides.get(sideKey("2026-12-16", "T"));
    expect(y?.state === "ok" ? [y.value.knowing.v, y.value.meaning.T] : y).toEqual([17.0, 15]);
    const [week, yday] = nearClaims(x, TODAY, TODAY);
    expect([week!.value.v?.toFixed(1), yday!.value.v?.toFixed(1)]).toEqual(["3.9", "1.9"]);
  });
  it("頼んでいない日は断る（読み込み中・無いと読まない、D2）", () => {
    const x = x1InputOf(storeOf([TODAY]), S, TODAY, TODAY, at("15:30"));
    expect(x.sides.get(sideKey("2026-12-16", "T"))).toEqual({ state: "refused", why: "notAsked" });
  });
  it("明日との比べは、重ねる前の予報の行（Open-Meteo どうし）。今日の表に重ねた観測（18.9）は使わない", () => {
    const x = x1InputOf(storeOf([]), S, TODAY, TODAY, at("15:30"));
    const t = x.sides.get(sideKey(TODAY, "F"));
    expect(t?.state === "ok" ? [t.value.meaning.quantity, t.value.knowing.v] : t).toEqual(["dayOpenMeteo", 18.0]);
  });
});
