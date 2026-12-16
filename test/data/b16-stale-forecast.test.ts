// 古い予報が新しい予報に紛れ込まない（12/16 外部の点検 B16、段3 中の決まり①）。入力は点検の再現と同じ合成の形（18 時、このあと 19〜24 時）。
// 前の取得を 100、新しい取得を 200 として前後を表す。答えは手で書いた（点検の「修正後に期待する表示」）。
// 前の形では 5 件のうち 4 件で、新しい予報に無い 20 時の値を古い予報で数えていた（いちばん危ないのは、古い 0mm で雨を否定する形）。
import { describe, expect, it } from "vitest";
import { decideHours } from "../../src/data/authority";
import { rainCoverage, restWord, splitToday, withDay } from "../../src/todaySplit";
import type { HourRecord } from "../../src/data/storage";
import type { WeatherRow } from "../../shared/types";

const date = "2026-12-16";
const station = "47893";
const times = [19, 20, 21, 22, 23, 24];
const record = (fetchedAt: number, ns: number[], rain: number | null): HourRecord =>
  ({
    date, station, key: `${station}/${date}`, kind: "variable", source: "forecast", fetchedAt, savedAt: fetchedAt,
    rows: ns.map((n) => ({ date, n, type: "forecast", temp: n === 20 ? 14 : 13, rain: n === 20 ? rain : 0, quality: {}, raw: {}, provider: "Open-Meteo" })),
  }) as unknown as HourRecord;
const obs = Array.from({ length: 18 }, (_, i) => ({ date, n: i + 1, type: "actual", from: "amedas", temp: i === 13 ? 18 : 15, rain: 1, quality: {}, raw: {}, provider: "JMA" })) as unknown as WeatherRow[];
const say = (r: HourRecord) => {
  const raw = splitToday([...obs, ...r.rows], 18)!;
  return { cov: rainCoverage(raw, "fc"), max: raw.fc.max?.v, rain: restWord(withDay(raw, { max: null, min: null }), "rainwind") };
};
const old2 = () => decideHours(undefined, record(100, times, 2));
const gap = () => record(200, times.filter((n) => n !== 20), null);

describe("B16：新しい予報に無い値を、古い予報で数えない", () => {
  it("新しい応答だけ（20 時の行なし）：5 時間分。雨の文は言わない", () => {
    expect(say(gap())).toEqual({ cov: { known: 5, expected: 6 }, max: 13, rain: "" });
  });
  it("古い 2mm ＋ 新しい応答に 20 時の行なし：5 時間分（古い 2mm を数えない）", () => {
    const r = say(decideHours(old2(), gap()));
    expect(r.rain).toBe("");
    expect(r).toEqual({ cov: { known: 5, expected: 6 }, max: 13, rain: "" });
  });
  it("古い 2mm ＋ 新しい応答で 20 時の雨だけ空：5 時間分。届いた 20 時の気温 14 は使う", () => {
    const r = say(decideHours(old2(), record(200, times, null)));
    expect(r.rain).toBe("");
    expect(r).toEqual({ cov: { known: 5, expected: 6 }, max: 14, rain: "" });
  });
  it("古い 2mm ＋ 新しい応答で 20 時に 0：6 時間分。0 は値として使う", () => {
    expect(say(decideHours(old2(), record(200, times, 0)))).toEqual({ cov: { known: 6, expected: 6 }, max: 14, rain: "このあと 0.5mm 以上の雨の予報はありません。" });
  });
  it("古い 0mm ＋ 新しい応答に 20 時の行なし：5 時間分。このあと全体を否定しない", () => {
    expect(say(decideHours(decideHours(undefined, record(100, times, 0)), gap()))).toEqual({ cov: { known: 5, expected: 6 }, max: 13, rain: "" });
  });
  it("古い応答が遅れて届いても、新しい予報の 20 時（2mm）を消さない", () => {
    const held = decideHours(undefined, record(200, times, 2));
    const r = say(decideHours(held, record(100, times.filter((n) => n !== 20), 0)));
    expect(r.rain).toBe("このあと雨 2.0mm の予報。");
    expect(r).toEqual({ cov: { known: 6, expected: 6 }, max: 14, rain: "このあと雨 2.0mm の予報。" });
  });
  it("観測の行は、新しい予報の写しに無くても消さない", () => {
    const withObs = decideHours(undefined, { ...record(100, [], 0), source: "current", rows: obs } as unknown as HourRecord);
    expect(decideHours(withObs, record(200, times, 0)).rows.filter((r) => r.type === "actual")).toHaveLength(18);
  });
});
