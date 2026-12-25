// 雨雲レーダーの言葉（shared/words/rainRadar.ts）と状態（shared/claims/rainRadar.ts）。場面ごとの文は test/ui/radar-brief.test.ts・test/data/rain-ahead.test.ts。
// ここは段の字と、強さの呼び方・雨を言うかの印。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { bandOf } from "../../shared/claims/rainRadar";
import { frameKey, type Level, RAIN_LEVELS, type RainFrame } from "../../shared/rainNow";
import { readSaid } from "../../shared/said";
import { bandSaid } from "../../shared/words/rainRadar";
import { RADAR_LOADING, RADAR_LOST, radarSay } from "../../src/rainRadar";
import { rainOutlookText } from "../support/rainText";

const NOW = "20261127030000"; // 12:00
const NOW_MS = Date.UTC(2026, 10, 27, 3, 0);
const f = (m: number, kind: RainFrame["kind"]): RainFrame => ({ m, kind, product: kind === "hourly" ? "rasrf" : "hrpns", basetime: NOW, member: "none", validtime: `${m}` });
const frames = [f(0, "obs"), f(5, "nowcast"), f(10, "nowcast")];
const levels = (...ls: Level[]) => new Map<string, Level>(frames.map((x, i) => [frameKey(x), ls[i]!]));

describe("雨雲レーダーの言葉", () => {
  it("段の幅の字は、凡例の字（RAIN_LEVELS の label）と同じ", () => {
    expect(RAIN_LEVELS.map((_, l) => readSaid(bandSaid(bandOf(l))))).toEqual(RAIN_LEVELS.map((l) => l.label));
  });
  it("強さの呼び方：いまの雨（段は言わず、呼び方だけ）", () => {
    const now = (l: number) => rainOutlookText(NOW, frames, [], levels(l, -1, -1), NOW_MS).say.split("／")[1];
    expect(RAIN_LEVELS.map((_, l) => now(l))).toEqual([
      "いまは弱い雨",
      "いまは雨",
      "いまは雨",
      "いまはやや強い雨",
      "いまは強い雨",
      "いまは激しい雨",
      "いまは非常に激しい雨",
      "いまは猛烈な雨",
    ]);
  });
  it("雨のことを言うのは、いま雨・このあと雨だけ（雨なし・取れず・読み込み中・古い は言わない）", () => {
    const say = (ls: Map<string, Level>, late = 0) => {
      const r = radarSay({ now: NOW, frames, hours: [] }, ls, NOW_MS + late);
      return `${readSaid(r.said)}｜${r.rain ? "雨" : "-"}`;
    };
    expect(say(levels(0, -1, -1))).toBe("いま雨｜雨");
    expect(say(levels(-1, -1, 0))).toBe("12:10ごろ雨の見込み｜雨");
    expect(say(levels(-1, -1, -1))).toBe("雨なし（予測は 12:10 まで）｜-");
    expect(say(levels("missing", "missing", "unread"))).toBe("取れず｜-");
    expect(say(new Map())).toBe("読み込み中｜-");
    expect(say(levels(0, 0, 0), 61 * 60_000)).toBe("一覧が古い｜-");
    expect([RADAR_LOADING, RADAR_LOST].map((r) => `${readSaid(r.said)}｜${r.rain ? "雨" : "-"}`)).toEqual(["読み込み中｜-", "取れず｜-"]);
  });
});
