// 雨の見込みの答えと帯（src/rainRadar.ts rainOutlook、12/25 渡辺さん「新しい案で直す」）。答えは手で書いた。
// 前の形（4 枚の札）の守り（12/16 外部の点検 B07〜B11、12/17 の重なり、12/18 雨のレビュー RN-01〜RN-03）は、この形に移した。
// 今は 2026-11-27 23:15（UTC 14:15）。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { rainLineOf } from "../../shared/claims/rainOutlook";
import { frameKey, type Level, type RainFrame } from "../../shared/rainNow";
import { rainOutlook } from "../../src/rainRadar";
import { RainOutlook } from "../../src/ui/rainNow/RainOutlook";
import { rainOutlookText } from "../support/rainText";

const NOW = "20261127141500";
const LIST_MS = Date.UTC(2026, 10, 27, 14, 15);
const f = (m: number, kind: RainFrame["kind"]): RainFrame => ({ m, kind, product: kind === "hourly" ? "rasrf" : "hrpns", basetime: NOW, member: "none", validtime: `${m}` });
const five = (to: number, skip: number[] = []) => [f(0, "obs"), ...Array.from({ length: to / 5 }, (_, k) => f((k + 1) * 5, "nowcast")).filter((x) => !skip.includes(x.m))];
const hours = (...ms: number[]) => ms.map((m) => f(m, "hourly"));
type Over = Record<number, Level>;
const lv = (fr: RainFrame[], h: RainFrame[], over: Over = {}, hourOver: Over = {}) =>
  new Map<string, Level>([...fr.map((x) => [frameKey(x), over[x.m] ?? -1] as const), ...h.map((x) => [frameKey(x), hourOver[x.m] ?? -1] as const)]);
const say = (fr: RainFrame[], h: RainFrame[], over: Over = {}, hourOver: Over = {}, late = 0) => rainOutlookText(NOW, fr, h, lv(fr, h, over, hourOver), LIST_MS + late * 60_000);
const wet = (from: number, to: number, l: number): Over => Object.fromEntries(Array.from({ length: (to - from) / 5 + 1 }, (_, k) => [from + k * 5, l]));
const H = hours(120, 180, 240, 300);

describe("雨の見込みの一言", () => {
  it("12/25 7:56 の実機の場面：いまは弱い雨、8:35 から強まり、13 時までに上がる（5 分ごとの予報の終わりをまたぐ 8:40〜9:40 の強い雨も帯に入る）", () => {
    const now = "20261224225500"; // 7:55
    const g = (m: number, kind: RainFrame["kind"]) => ({ ...f(m, kind), basetime: now });
    const fr = [g(0, "obs"), ...Array.from({ length: 11 }, (_, k) => g((k + 1) * 5, "nowcast"))]; // 8:50 まで
    const h = [105, 165, 225, 285, 365, 425].map((m) => g(m, "hourly")); // 8:40〜9:40・〜10:40・〜11:40・〜12:40、13:00〜14:00・〜15:00
    const m = lv(fr, h, { 0: 0, ...wet(5, 35, 1), ...wet(40, 55, 2) }, { 105: 2, 165: 1, 225: 1, 285: 1 });
    const at = Date.UTC(2026, 11, 24, 22, 56);
    expect(rainOutlookText(now, fr, h, m, at)).toEqual({
      say: "13時までに上がる見込み／いまは弱い雨。8:35ごろから強まる",
      band: "8:50まで＝5分ごとの強さ・その先＝1時間の量／13時から15時まで雨の予報なし・底の点線＝予報が無い時間",
    });
    expect(rainOutlook({ now, frames: fr, hours: h }, m, at).band!.amounts.map(({ from, to, level }) => [from, to, level])).toEqual([[55, 105, 2], [105, 285, 1]]);
  });
  it("いま降っておらず先に雨：降り出しを大きく、上がる時刻を小さく", () => {
    expect(say(five(60), H, wet(30, 45, 1)).say).toBe("23:45ごろから雨の見込み／あす 0:05までに上がる見込み");
  });
  it("1 時間の量の雨は、その 1 時間のどこで降るか分からない：正時でなければ始まりと終わりを言う（RN-06）", () => {
    expect(say(five(60), H, {}, { 180: 1 }).say).toBe("あす 1:15〜2:15の間から雨の見込み／あす 2:15までに上がる見込み");
    // 5 分ごとの予報が 45 分（0:00）まで、そのあと正時のこま
    expect(say(five(45), hours(105, 165, 225, 285), {}, { 165: 1 }).say).toBe("あす 1時台から雨の見込み／あす 2時までに上がる見込み");
  });
  it("B09・B11：60 分続く雨なしが無ければ、上がるとも降り続くとも言わず、読めた雨の終わりまで", () => {
    expect(say(five(60), H, wet(0, 60, 1), { 120: 1, 180: 1, 240: 1, 300: 1 }).say).toBe("あす 4:15ごろまで雨の見込み／いまは雨／その先は分からない");
    expect(say(five(60), [], { 0: 1, 5: 1 }).say).toBe("23:20ごろまで雨の見込み／いまは雨／その先は分からない");
  });
  it("短い晴れ間（60 分より短い雨なし）を「上がる」と言わない", () => {
    expect(say(five(60), H, { ...wet(0, 10, 1), ...wet(40, 55, 1) }).say).toBe("あす 0:15までに上がる見込み／いまは雨");
  });
  it("5 分ごとの予報の終わりがまだ雨なら、その時刻までに上がるとは言わない（同じ時刻を雨とも上がるとも言わない）", () => {
    expect(say(five(60), H, wet(0, 60, 1)).say).toBe("あす 0:20までに上がる見込み／いまは雨");
  });
  it("上がったあと、また雨があれば添える", () => {
    expect(say(five(60), H, wet(0, 10, 1), { 300: 1 }).say).toBe("23:30までに上がる見込み／いまは雨／あす 3:15〜4:15の間からまた雨の見込み");
  });
  it("R4：強まるかは 5 分ごとの強さの中だけで決める（1 時間の量がどれだけ多くても「強まる」と言わない）", () => {
    expect(say(five(60), H, wet(0, 60, 1), { 120: 5 }).say).toBe("あす 1:15までに上がる見込み／いまは雨");
    expect(say(five(60), H, { ...wet(0, 20, 1), ...wet(25, 60, 4) }).say).toBe("あす 0:20までに上がる見込み／いまは雨。23:40ごろから強い雨");
  });
});

describe("雨の見込み：雨なし・取れなかった・読み込み中を分ける", () => {
  it("雨なしには予報の終わりを添える（届いた長さで決め、15 時間と言わない。B08）", () => {
    expect(say(five(60), H)).toEqual({ say: "雨の予報なし／予報は あす 4:15 まで", band: null });
    expect(say(five(60), hours(120)).say).toBe("雨の予報なし／予報は あす 1:15 まで");
    expect(say(five(30), []).say).toBe("雨の予報なし／予報は 23:45 まで"); // RN-03
  });
  it("RN-01・RN-02：穴や読めないこまの先は、雨なしの範囲に入れない", () => {
    expect(say(five(60), hours(110, 170, 240, 300)).say).toBe("雨の予報なし／あす 2:05 まで。その先は一部予報なし");
    expect(say(five(60, [10]), H).say).toBe("雨の予報なし／23:20 まで。その先は一部予報なし");
    expect(say(five(60), H, {}, { 180: "missing" }).say).toBe("雨の予報なし／あす 1:15 まで。その先は一部取れず");
  });
  it("RN-02：穴の先の雨なしは「までに上がる」の時刻にはなるが、穴の手前で上がったとは言わない", () => {
    expect(say(five(60), H, { 0: 1, 5: 1, 10: "missing" }).say).toBe("23:30までに上がる見込み／いまは雨／一部のこまは取れなかった");
    expect(say(five(60, [10]), [], { 0: 1, 5: 1 }).say).toBe("23:20ごろまで雨の見込み／いまは雨／その先は一部予報なし／一部のこまは取れなかった");
  });
  it("いまのこまだけ読めなければ、いまは取れなかったと添える", () => {
    expect(say(five(60), H, { 0: "missing" }).say).toBe("雨の予報なし／予報は あす 4:15 まで／いまの雨は取れなかった");
  });
  it("B07：5 分ごとの予報しか無ければ、その先は取れなかったと帯に添える", () => {
    expect(say(five(60), [], wet(0, 60, 1)).band).toBe("5分ごとの強さ・その先の予報は取れなかった");
  });
  it("どれも読めなければ「取れなかった」、1 こまでも読み込み中なら「読み込み中」、60 分より古い一覧なら「一覧が古い」（どれも雨なしと言わない）", () => {
    const none = Object.fromEntries([...five(60).map((x) => [x.m, "missing"])]) as Over;
    expect(say(five(60), hours(120), none, { 120: "unread" })).toEqual({ say: "取れなかった／雨がないという意味ではありません", band: null });
    const m = lv(five(60), H);
    m.delete(frameKey(H[1]!));
    expect(rainOutlookText(NOW, five(60), H, m, LIST_MS).say).toBe("読み込み中…");
    expect(say(five(60), H, {}, {}, 61).say).toBe("一覧が古い／雨の見込みは、新しい一覧が届いてから出します");
  });
});

// 出どころの違う予報は、同じ時間について言わない（12/17 渡辺さん、段3 中の①）。5 分ごとの予報の終わりまでは five、その先は hour だけ。
describe("5 分ごとの予報と 1 時間の量は、同じ時間について言わない", () => {
  const check = (to: number, h: number[]) => {
    const line = rainLineOf(five(to), hours(...h), lv(five(to), hours(...h)))!;
    const at = (s: "five" | "hour") => line.slots.filter((x) => x.source === s);
    return `5分ごと〜${Math.max(...at("five").map((x) => x.to))}・1時間 ${at("hour").map((x) => `${x.from}〜${x.to}`).join("・")}`;
  };
  it("時ちょうど・終わりをまたぐこま・短い予報のどれも、5 分ごとの予報の終わりから先だけ", () => {
    expect(check(60, [60, 120, 180])).toBe("5分ごと〜60・1時間 60〜120・120〜180");
    expect(check(60, [59, 119, 179])).toBe("5分ごと〜60・1時間 60〜119・119〜179");
    expect(check(30, [60, 120])).toBe("5分ごと〜30・1時間 30〜60・60〜120");
  });
  it("間の空いた所は穴として持つ（こまをつないで埋めない。RN-01）", () => {
    const h = hours(110, 170, 240);
    expect(rainLineOf(five(60), h, lv(five(60), h))!.holes.map((x) => `${x.from}〜${x.to}`).join("・")).toBe("170〜180");
  });
});

describe("帯の図", () => {
  const draw = (fr: RainFrame[], h: RainFrame[], over: Over = {}, hourOver: Over = {}) => renderToStaticMarkup(createElement(RainOutlook, { say: rainOutlook({ now: NOW, frames: fr, hours: h }, lv(fr, h, over, hourOver), LIST_MS) }));
  const count = (s: string, t: string) => s.split(t).length - 1;
  it("雨があれば帯を出し、段の高い棒ほど高い。雨なしなら帯は出さない", () => {
    const s = draw(five(60), H, wet(0, 60, 1), { 120: 5 });
    const height = (l: number) => Number(new RegExp(`data-level="${l}"[^>]*? height="([\\d.]+)"`).exec(s)![1]);
    expect(height(5) / height(1)).toBeCloseTo(3, 5); // 下から 6 段目と 2 段目
    expect(s).toContain("30〜50mm");
    expect(draw(five(60), H)).not.toContain("<svg");
  });
  it("穴は底の点線、読めないこまは枠で、雨なしと分ける", () => {
    const s = draw(five(60), hours(110, 170, 240, 300, 360), wet(0, 60, 1), { 110: 1, 170: 1 });
    expect(count(s, "data-hole=")).toBe(1);
    expect(s).toContain("底の点線＝予報が無い時間");
    expect(count(draw(five(60), H, { ...wet(0, 60, 1), 20: "missing" }), "rn-missbox")).toBe(1);
  });
});
