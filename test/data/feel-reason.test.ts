// 体感が変わったわけ（12/28 渡辺さん、shared/claims/feelReason.ts）：分け方の性質・欠けと予報の扱い・日の差さない時間帯・一言の選び方。
import { describe, expect, it } from "vitest";
import { type FeelBand, FACTORS, feelReasonOf, feelStepsOf, isGap, stepsOf } from "../../shared/claims/feelReason";
import { readSaid } from "../../shared/said";
import type { WeatherRow } from "../../shared/types";
import { contrastSaid, feelSaid, spanSaid, spansSaid } from "../../shared/words/feelReason";

const KOCHI = "47893";
const [BEFORE, TODAY] = ["2026-11-25", "2026-11-26"];
type Over = Partial<Record<string, unknown>>;
const day = (date: string, over: (n: number) => Over = () => ({})): WeatherRow[] =>
  Array.from({ length: 24 }, (_, i) => {
    const n = i + 1;
    const light = n > 7 && n < 17;
    return { date, n, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 13, humidity: 50, wind: 3, rain: 0, sun: light ? 1 : null, ...over(n) } as WeatherRow;
  });
const of = (before: WeatherRow[], after: WeatherRow[]) => feelReasonOf(KOCHI, TODAY, before, after)!;
const band = (r: ReturnType<typeof of>, id: string) => {
  const b = r.bands.find((x) => x.id === id)!;
  expect(isGap(b)).toBe(false);
  return b as FeelBand;
};
const text = (b: FeelBand, e: "sun" | "shade") => feelSaid(b[e].say, e === "shade", b.over).map(readSaid).join("");
const dull = (n: number) => (n > 7 && n < 17 ? { sun: 0 } : {});

describe("分け方", () => {
  const r = of(day(BEFORE), day(TODAY, (n) => ({ temp: 9, humidity: 70, wind: 6, ...dull(n) })));
  it("4 つを足すと、体感の差にちょうど一致する", () => {
    for (const b of r.bands as FeelBand[]) for (const e of ["sun", "shade"] as const) expect(FACTORS.reduce((s, f) => s + b[e].parts[f], 0)).toBeCloseTo(b[e].total, 9);
  });
  it("昨日と今日を入れ替えると、符号だけが逆になる", () => {
    const back = of(day(BEFORE, (n) => ({ temp: 9, humidity: 70, wind: 6, ...dull(n) })), day(TODAY));
    // 太陽の高さが 1 日でわずかに違う分だけ、日差しは同じにならない。
    for (const f of FACTORS) expect(band(back, "noon").shade.parts[f]).toBeCloseTo(-band(r, "noon").shade.parts[f], 0);
  });
  it("昨日と同じ物は、体感を動かさない", () => {
    const b = band(of(day(BEFORE), day(TODAY, () => ({ wind: 6 }))), "night");
    expect([b.shade.parts.temp, b.shade.parts.humidity, b.shade.parts.sun]).toEqual([0, 0, 0]);
    expect(b.shade.parts.wind).toBeLessThan(0);
  });
  it("段の図は、昨日の高さ（0）から始まり、今日の高さで終わり、途中で切れない", () => {
    const steps = stepsOf(band(r, "noon").sun);
    expect(steps[0]!.from).toBe(0);
    steps.slice(1).forEach((s, i) => expect(s.from).toBeCloseTo(steps[i]!.to, 9));
    expect(steps.at(-1)!.to).toBeCloseTo(band(r, "noon").sun.total, 9);
  });
});

describe("一言", () => {
  it("日差しだけが減った日は、わけまで言う。日かげの側では言わない", () => {
    const b = band(of(day(BEFORE), day(TODAY, dull)), "noon");
    expect(b.sun.lead).toBe("sun");
    expect(text(b, "sun")).toBe("平均気温はほぼ同じでも、日差しが減って寒く感じられたはず");
    expect(b.shade.lead).toBeNull();
    expect(text(b, "shade")).toBe("日かげなら、昨日とほぼ同じ体感だったはず");
  });
  it("気温が下がった日は「ほぼ同じでも」と言わない", () => {
    expect(text(band(of(day(BEFORE), day(TODAY, () => ({ temp: 7 }))), "noon"), "sun")).toBe("昨日より気温が下がって寒く感じられたはず");
  });
  it("暑い時季は、暖かい側を「暑く」と言う", () => {
    const b = band(of(day(BEFORE, () => ({ temp: 28 })), day(TODAY, () => ({ temp: 33 }))), "night");
    expect(text(b, "sun")).toBe("昨日より気温が上がって暑く感じられたはず");
  });
  it("2 つの物が同じくらい効いた日は、わけを決めない", () => {
    const b = band(of(day(BEFORE, () => ({ wind: 1.5 })), day(TODAY, () => ({ temp: 11, wind: 3.5 }))), "night");
    expect(Math.abs(b.sun.parts.temp - b.sun.parts.wind)).toBeLessThan(1);
    expect(b.sun.lead).toBeNull();
    expect(text(b, "sun")).not.toMatch(/て(少し)?寒く/);
  });
});

describe("日の差さない時間帯（12/28 渡辺さんの問い「日射を計算に含めてないが適切？」）", () => {
  it("昨日も今日も日照が 0 でも、日なたは開けた場所の値のまま（空からの日射が入る）。日かげの値は入れず、印で伝える", () => {
    const b = band(of(day(BEFORE, dull), day(TODAY, (n) => ({ temp: 9, rain: 5, ...dull(n) }))), "noon");
    expect(b.noBeam).toBe(true);
    // 今日は雨で空が暗いので、開けた場所のほうが日差しの分だけ余計に下がる。
    expect(b.sun.parts.sun).toBeLessThan(b.shade.parts.sun);
    expect(readSaid(spanSaid(b, "sun"))).toContain("日は差しません");
    expect(readSaid(spanSaid(b, "shade"))).not.toContain("日は差しません");
  });
  it("どちらかの日に日が差せば印を付けない。夜にも付けない", () => {
    const r = of(day(BEFORE), day(TODAY, dull));
    expect(band(r, "noon").noBeam).toBe(false);
    expect(band(r, "night").noBeam).toBe(false);
    expect(band(r, "night").sun.total).toBeCloseTo(band(r, "night").shade.total, 9);
    expect(r.head.sun).toEqual({ band: "noon", contrast: null });
  });
});

describe("対比（12/28 渡辺さん「〇〇は同じでも　朝と昼過ぎ　ひなたと日かげでは」、札「表の4つとも作る」）", () => {
  const noonOnly = (o: Over) => (n: number) => (n > 11 && n < 16 ? o : {});
  const early = (o: Over) => (n: number) => (n < 9 ? o : {});
  const head = (r: ReturnType<typeof of>, e: "sun" | "shade") => {
    const h = r.head[e];
    return (h.contrast ? contrastSaid(h.contrast, h.band, e === "shade", band(r, h.band).over) : feelSaid(band(r, h.band)[e].say, e === "shade", band(r, h.band).over)).map(readSaid).join("／");
  };
  it("日なたと日かげ：日かげは暖かい側、日なたは日差しが減って寒い側の日", () => {
    // 昼過ぎだけ、日が陰り、気温は上がる
    const r = of(day(BEFORE), day(TODAY, noonOnly({ sun: 0, temp: 17 })));
    expect(band(r, "noon").shade.total).toBeGreaterThan(0);
    expect(r.head.sun.contrast).toMatchObject({ kind: "exposures", how: "opposite", other: { band: "noon", exposure: "shade" } });
    expect(head(r, "sun")).toBe("日かげは昨日より暖かくても、日なたは／日差しが減って寒く感じられたはず");
  });
  it("朝と昼過ぎ：朝はほぼ同じで昼過ぎだけ違う日・向きが逆の日・昼過ぎがほぼ同じで朝だけ違う日", () => {
    const same = of(day(BEFORE), day(TODAY, noonOnly({ temp: 7 })));
    expect(head(same, "sun")).toBe("朝は昨日とほぼ同じでも、昼過ぎは／気温が下がって寒く感じられたはず");
    expect(head(same, "shade")).toBe("日かげの朝は昨日とほぼ同じでも、昼過ぎは／気温が下がって寒く感じられたはず");
    const opposite = of(day(BEFORE), day(TODAY, (n) => ({ ...early({ temp: 19 })(n), ...noonOnly({ temp: 7 })(n) })));
    expect(head(opposite, "sun")).toBe("朝は昨日より暖かくても、昼過ぎは／気温が下がって寒く感じられたはず");
    expect(readSaid(spansSaid(band(opposite, "morning"), band(opposite, "noon")))).toBe("今日の朝（6〜8時のうち1時間）と昼過ぎ（11〜15時）を昨日と比べて");
    const morning = of(day(BEFORE), day(TODAY, early({ temp: 7 })));
    expect([morning.head.sun.band, head(morning, "sun")]).toEqual(["morning", "昼過ぎは昨日とほぼ同じでも、朝は／気温が下がって寒く感じられたはず"]);
  });
  it("一日じゅう同じように違う日は、対比にしない", () => {
    expect(of(day(BEFORE), day(TODAY, () => ({ temp: 7 }))).head.sun.contrast).toBeNull();
  });
  // 夜：気温が 4℃ 下がり、風が弱まって、ちょうど消し合う
  const cancelled = day(TODAY, () => ({ temp: 9, wind: 1 }));
  const windy = day(BEFORE, () => ({ wind: 5 }));
  it("打ち消し：ほぼ同じでも、大きく効いた 2 つを言う。予報が入れば、ただの「ほぼ同じ」", () => {
    const b = band(of(windy, cancelled), "night");
    expect(Math.abs(b.sun.total)).toBeLessThan(2);
    expect(b.sun.say).toEqual({ kind: "cancel", though: "temp", thoughWay: "colder", by: "wind", byWay: "warmer" });
    expect(text(b, "sun")).toBe("気温は下がっても、風が弱まって体感は昨日とほぼ同じだったはず");
    expect(band(of(windy, cancelled.map((r) => ({ ...r, type: "forecast" }) as WeatherRow)), "night").sun.say.kind).toBe("same");
  });
  it("気温と体感が逆：平均気温は下がったのに、風が弱まって暖かい。予報が入れば、気温のことは言わない", () => {
    const after = day(TODAY, () => ({ temp: 11.5, wind: 0.5 }));
    const b = band(of(day(BEFORE, () => ({ wind: 6 })), after), "night");
    expect(b.sun.say).toMatchObject({ kind: "against", way: "warmer", by: "wind" });
    expect(text(b, "sun")).toMatch(/^気温は下がっても、風が弱まって(少し)?暖かく感じられたはず$/);
    expect(band(of(day(BEFORE, () => ({ wind: 6 })), after.map((r) => ({ ...r, type: "forecast", wind: 0.3 }) as WeatherRow)), "night").sun.say.kind).toBe("change");
  });
});

describe("1 つ前の時間との比べ（12/29 渡辺さん「基準を昨日と時間で切り替え」「20から24時と24から6時を追加」）", () => {
  const steps = (before: WeatherRow[], after: WeatherRow[]) => feelStepsOf(KOCHI, TODAY, before, after)!;
  const at = (r: ReturnType<typeof steps>, id: string) => r.bands.find((b) => b.id === id) as FeelBand;
  const total = (p: FeelBand["sun"]["parts"]) => FACTORS.reduce((t, f) => t + p[f], 0);

  it("夜明け前は昨日の夜遅くと、ほかは今日の 1 つ前の時間帯と比べる。昨日の夜遅くのほかの時刻は効かない", () => {
    const r = steps(day(BEFORE), day(TODAY));
    expect(r.bands.map((b) => !isGap(b) && [b.id, b.base!.id, b.base!.yesterday])).toEqual([["predawn", "late", true], ["morning", "predawn", false], ["forenoon", "morning", false], ["noon", "forenoon", false], ["evening", "noon", false], ["night", "evening", false], ["late", "night", false]]);
    const night = at(r, "predawn").base!;
    const other = steps(day(BEFORE, (n) => (n <= night.from || n > night.to ? { temp: 30 } : {})), day(TODAY));
    expect(at(other, "predawn")).toEqual(at(r, "predawn"));
    expect(at(steps(day(BEFORE, () => ({ temp: 25 })), day(TODAY)), "predawn").values.temp.before).toBe(25);
  });
  it("長さの違う時間帯でも、4 つを足すと差に一致し、行って戻ると 0 になる", () => {
    const r = steps(day(BEFORE), day(TODAY, (n) => ({ temp: 8 + n / 2, wind: 1 + (n % 4), humidity: 90 - 2 * n })));
    for (const b of r.bands) if (!isGap(b)) for (const e of ["sun", "shade"] as const) expect(total(b[e].parts)).toBeCloseTo(b[e].total, 9);
    // 夜遅くどうしが同じ値なら、昨日の夜遅く → 夜明け前 → … → 夜遅くの差を足すと 0
    const same = (n: number) => ({ temp: 8 + n / 2, wind: 1 + (n % 4), humidity: 90 - 2 * n });
    const loop = steps(day(BEFORE, same), day(TODAY, same));
    expect(loop.bands.reduce((t, b) => t + (isGap(b) ? NaN : b.shade.total), 0)).toBeCloseTo(0, 1);
  });
  it("一言は向きと大きさまで。要因は図と表の側（lead）だけ", () => {
    const r = steps(day(BEFORE), day(TODAY, (n) => ({ temp: n < 12 ? 6 : 16 })));
    expect(at(r, "noon").sun.lead).toBe("temp");
    for (const b of r.bands) if (!isGap(b)) expect(["change", "same", "unclear"]).toContain(b.sun.say.kind);
  });
  it("元か先に予報が入れば見込み。昨日の夜遅くに予報が残る・値が欠けるときは、夜明け前だけ比べない", () => {
    const r = steps(day(BEFORE), day(TODAY, (n) => (n > 11 ? { type: "forecast" } : {})));
    expect(r.bands.map((b) => !isGap(b) && b.forecast)).toEqual([false, false, false, true, true, true, true]);
    for (const over of [{ type: "forecast" }, { humidity: null }]) expect(steps(day(BEFORE, () => over), day(TODAY)).bands.map(isGap)).toEqual([true, false, false, false, false, false, false]);
  });
  it("時間帯は 0 時から 24 時まで切れ目が無い（夏も冬も）。昨日が無くても、朝からは比べる", () => {
    for (const today of ["2026-06-21", "2026-12-22"]) {
      const r = feelStepsOf(KOCHI, today, [], day(today, (n) => ({ sun: n > 4 && n < 21 ? 1 : null })))!;
      expect([r.bands[0]!.from, r.bands[r.bands.length - 1]!.to]).toEqual([0, 24]);
      for (const [i, b] of r.bands.entries()) if (i) expect(b.from).toBe(r.bands[i - 1]!.to);
      expect(r.bands.map(isGap)).toEqual([true, false, false, false, false, false, false]);
    }
  });
  it("夜明け前と夜遅くは、差がいちばん大きくても、はじめの一言に選ばない。ほかに比べられる時間帯が無ければ選ぶ", () => {
    const cold = (n: number) => (n <= 5 || n > 21 ? { temp: 0 } : {});
    expect([of(day(BEFORE), day(TODAY, cold)), steps(day(BEFORE), day(TODAY, cold))].flatMap((r) => [r.head.sun.band, r.head.shade.band]).filter((id) => id === "predawn" || id === "late")).toEqual([]);
    expect(of(day(BEFORE), day(TODAY, (n) => (n > 5 ? { temp: null } : {}))).head.sun.band).toBe("predawn");
  });
});

describe("欠けと予報", () => {
  const noon = [13, 14, 15];
  it("欠けた時刻は計算に入れず、使った時間を言う。半分に満たなければ出さない", () => {
    const one = band(of(day(BEFORE), day(TODAY, (n) => (n === noon[0] ? { humidity: null } : {}))), "noon");
    expect(readSaid(spanSaid(one, "sun"))).toContain(`のうち${one.only}時間`);
    const most = of(day(BEFORE), day(TODAY, (n) => (n > 12 ? { wind: null } : {})));
    expect(isGap(most.bands.find((b) => b.id === "noon")!)).toBe(true);
  });
  it("資料不足の値と、予報から借りた値は、欠けと同じ", () => {
    for (const bad of [{ quality: { temp: "insufficient" } }, { origin: { temp: "forecast" } }]) expect(feelReasonOf(KOCHI, TODAY, day(BEFORE), day(TODAY, () => bad))).toBeNull();
  });
  it("日が出ている時間の日照の空欄は埋めない", () => {
    expect(isGap(of(day(BEFORE), day(TODAY, () => ({ sun: null }))).bands.find((b) => b.id === "noon")!)).toBe(true);
  });
  it("予報が入る時間帯は、差は出すが、いちばん効いた物を決めない。予報の風は 10m の風のまま比べる", () => {
    const b = band(of(day(BEFORE), day(TODAY, (n) => ({ type: "forecast", ...dull(n) }))), "noon");
    expect(b.forecast).toBe(true);
    expect(b.sun.lead).toBeNull();
    expect(b.values.wind.after).toBe(3);
    expect(b.values.wind.before).toBeLessThan(3);
    expect(text(b, "sun")).toBe("昨日より寒く感じられそう");
    expect(readSaid(spanSaid(b, "sun"))).toContain("見込み");
  });
  it("昨日が予報のままの時刻は比べない", () => {
    expect(feelReasonOf(KOCHI, TODAY, day(BEFORE, () => ({ type: "forecast" })), day(TODAY))).toBeNull();
  });
  it("値の欠けた予報の時刻があっても、予報が入ることは消えない（12/28 外部レビュー R3 ①）", () => {
    const b = band(of(day(BEFORE), day(TODAY, (n) => ({ ...dull(n), ...(n === 12 ? { type: "forecast", humidity: null } : {}) }))), "noon");
    expect([b.only, b.forecast, b.sun.lead, b.sun.say.kind]).toEqual([3, true, null, "change"]);
  });
  it("昨日の時間帯に予報が 1 つでも残っていれば、その時間帯は比べない", () => {
    const r = of(day(BEFORE, (n) => (n === 12 ? { type: "forecast", humidity: null } : {})), day(TODAY));
    expect(r.bands.filter(isGap).map((b) => b.id)).toEqual(["noon"]);
  });
  it("ありえない値と、式の範囲の外の値は、欠けと同じ（R3 ④）", () => {
    for (const bad of [{ temp: 60 }, { sun: 25 }, { rain: -1 }, { humidity: 120 }, { humidity: 2 }, { wind: -1 }]) expect(band(of(day(BEFORE), day(TODAY, (n) => (n === 13 ? bad : {}))), "noon").only, JSON.stringify(bad)).toBe(3);
  });
  it("それぞれの日は範囲の中でも、入れ替えた組の水蒸気圧が 50hPa を超える時刻は使わない", () => {
    const [was, now] = [{ temp: 28, humidity: 95 }, { temp: 38, humidity: 50 }];
    const at13 = (o: Over) => (n: number) => ({ temp: 28, humidity: 60, ...(n === 13 ? o : {}) });
    expect(band(of(day(BEFORE, at13(was)), day(TODAY, at13(now))), "noon").only).toBe(3);
    expect(band(of(day(BEFORE, at13(was)), day(TODAY, at13({ ...now, humidity: 60, temp: 28 }))), "noon").only).toBeNull();
  });
  it("別の日の行と、同じ時刻に 2 つある行は使わない（R3 ③）", () => {
    expect(feelReasonOf(KOCHI, TODAY, day(BEFORE), day("2026-11-24"))).toBeNull();
    const rows = day(TODAY);
    expect(band(of(day(BEFORE), [...rows, { ...rows[12]!, temp: 5 }]), "noon").only).toBe(3);
  });
  it("風速計を移した日（2023-03-02）をまたぐ比べは出さない", () => {
    expect(feelReasonOf(KOCHI, "2023-03-02", day("2023-03-01"), day("2023-03-02"))).toBeNull();
    expect(feelReasonOf(KOCHI, "2023-03-03", day("2023-03-02"), day("2023-03-03"))).not.toBeNull();
  });
});
