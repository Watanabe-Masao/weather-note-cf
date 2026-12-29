// @vitest-environment jsdom
// 体感が変わったわけの札（src/ui/today/FeelReason.tsx）：表の行を押すと図が替わる・日かげへの切り替え・時間・印・値がそろわない行。
import { describe, expect, it, vi } from "vitest";
import { addDays } from "../../shared/dates";
import { cozySunOf } from "../../shared/claims/cozySun";
import { feelFlowsOf } from "../../shared/claims/feelFlow";
import { FEEL_COMPARE_VERSION, feelReasonOf, feelStepsOf, type FeelToday } from "../../shared/claims/feelReason";
import type { WeatherRow } from "../../shared/types";
import { FeelReason } from "../../src/ui/today/FeelReason";
import { renderPart } from "../support/renderPart";
import { storeWith, VARIABLE } from "../support/store";

const TODAY = "2026-11-26";
const hours = (date: string, over: (n: number) => Record<string, unknown> = () => ({})) =>
  Array.from({ length: 24 }, (_, i) => ({ date, n: i + 1, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 13, humidity: 50, wind: 3, rain: 0, sun: i > 6 && i < 16 ? 1 : 0, ...over(i + 1) }) as WeatherRow);
/** サーバーの答え（/api/feel-today）と同じ物を、同じ計算で作る。 */
const answerOf = (before: WeatherRow[], after: WeatherRow[]): FeelToday => {
  const yesterday = feelReasonOf("47893", TODAY, before, after);
  const flow = yesterday && feelFlowsOf({ station: "47893", base: addDays(TODAY, -1), target: TODAY, before, after }, yesterday);
  return { version: FEEL_COMPARE_VERSION, station: "47893", today: TODAY, yesterday, flow, cozy: yesterday && cozySunOf("47893", after, yesterday), previous: feelStepsOf("47893", TODAY, before, after) };
};
const keep = (answer: FeelToday | null, got = Date.now()) => (answer ? localStorage.setItem("weather-note:feel-today", JSON.stringify({ answer, got })) : localStorage.removeItem("weather-note:feel-today"));
/** humidity＝日ごとの平均湿度（空気の乾きの一言。無ければ決められない）。 */
const store = (after: WeatherRow[] | null, before = hours("2026-11-25"), humidity: number | null = null) => {
  const days = Array.from({ length: 11 }, (_, i) => addDays(TODAY, -i));
  const rows = Object.fromEntries(days.map((date) => [date, { date, n: 0, type: date === TODAY ? "forecast" : "actual", provider: "JMA", raw: {}, quality: {}, humidity, humidityMin: 30 } as WeatherRow]));
  const s = storeWith(VARIABLE, rows, { "2026-11-25": before, ...(after ? { [TODAY]: after } : {}) });
  return Object.assign(s, { answer: after && answerOf(before, after) });
};
/** 朝は両方の日が曇り、昼は今日だけ曇り、夜は予報で風が強い。夕方は値が無い。 */
const mixed = hours(TODAY, (n) => ({ ...(n < 17 ? { sun: 0 } : {}), ...(n > 17 ? { type: "forecast", wind: 9 } : {}), ...(n > 15 && n < 18 ? { temp: null } : {}) }));
const cloudyMorning = hours("2026-11-25", (n) => (n < 9 ? { sun: 0 } : {}));
const draw = (press: (b: HTMLElement) => void, read: (b: HTMLElement) => unknown, s = store(mixed, cloudyMorning), station = "47893", got = Date.now()) => {
  keep(s.answer, got);
  return JSON.parse(renderPart(FeelReason, { store: s, station, today: TODAY }, press, (b) => JSON.stringify(read(b) ?? null)));
};
const row = (b: HTMLElement, id: string) => b.querySelector<HTMLElement>(`[data-band="${id}"]`)!;
// 札は 2 枚：上が一日の流れ、下がわけ。同じ見た目の字は、上の札の分が先に並ぶ。
const shown = (b: HTMLElement, name: string) => [...b.querySelectorAll(`${name}:not(.unseen)`)].map((e) => e.textContent);
const say = (b: HTMLElement) => shown(b, ".fwhy-say").at(-1);
const span = (b: HTMLElement) => shown(b, ".fwhy-span").at(-1);
const flow = (b: HTMLElement) => (b.querySelector("[data-flow]") ? shown(b, ".fwhy-say")[0] : null);
const tab = (name: string) => (b: HTMLElement) => [...b.querySelectorAll<HTMLElement>("[role=tab]")].find((t) => t.textContent === name)!.click();

describe("体感が変わったわけの札", () => {
  it("はじめはわけを言える時間帯を日なたで開く", () => {
    const got = draw(() => {}, (b) => [say(b), span(b), b.querySelector("[aria-pressed=true]")?.textContent, [...b.querySelectorAll("[data-step]")].map((e) => e.getAttribute("data-step"))[0]]);
    expect(got).toEqual(["昼過ぎは、平均気温はほぼ同じでも、日差しが減って寒く感じられたはず", "今日の昼過ぎ（11〜15時）と昨日の体感の差（℃）", "昼過ぎ11〜15時", "sun"]);
  });
  it("図の棒・見出し・実際の値・表のますは、同じ順の 4 列で、印と名前は 1 回だけ", () => {
    const got = draw(() => {}, (b) => [
      [...b.querySelectorAll("[data-step]")].map((e) => e.getAttribute("data-step")),
      [...b.querySelectorAll(".fwhy-col b")].map((e) => e.textContent),
      [...b.querySelectorAll("[data-value]")].map((e) => [...e.children].map((c) => c.textContent)),
      [...row(b, "noon").querySelectorAll("[role=cell]")].map((c) => c.className),
    ]);
    expect(got).toEqual([
      ["sun", "wind", "temp", "humidity"],
      ["日差し", "風", "気温", "湿度"],
      [["昨日", "4.0", "1.8", "13.0", "50"], ["今日", "0.0", "1.8", "13.0", "50"]],
      ["fwhy-cell", "fwhy-cell", "fwhy-cell", "fwhy-cell", "fwhy-total"],
    ]);
  });
  it("時間帯を押すと、図と一言が替わる。予報の時間帯は「見込み」で、わけは言わない", () => {
    const got = draw((b) => row(b, "night").querySelector("button")!.click(), (b) => [say(b), span(b), row(b, "night").querySelector("small + small, b small")?.textContent, row(b, "night").querySelectorAll("[data-lead]").length]);
    expect(got).toEqual(["夜は、昨日より寒く感じられそう", "今日の夜（17〜20時）と昨日の体感の差（℃）の見込み", "見込み", 0]);
  });
  it("朝と昼過ぎで違う日は、一日の流れの札がそれを言う。わけの札は、はじめから開いている時間帯の一言だけ", () => {
    const expected = ["朝は昨日より暖かくても、昼過ぎは気温が下がって寒く感じられたはず", "昼過ぎは、昨日より気温が下がって寒く感じられたはず", "今日の昼過ぎ（11〜15時）と昨日の体感の差（℃）"];
    const split = store(hours(TODAY, (n) => (n < 9 ? { temp: 19, sun: 0 } : n > 11 && n < 16 ? { temp: 6 } : {})), cloudyMorning);
    const both = (b: HTMLElement) => [flow(b), say(b), span(b)];
    expect(draw(() => {}, both, split)).toEqual(expected);
    expect(draw((b) => row(b, "noon").querySelector("button")!.click(), both, split)).toEqual(expected);
  });
  it("比べる元を 1 つ前の時間に替えると、開いている時間帯のまま、1 つ前の時間と比べる。夜明け前の 1 つ前は昨日の夜遅く", () => {
    const press = (id: string) => (b: HTMLElement) => {
      row(b, id).querySelector("button")!.click();
      [...b.querySelectorAll<HTMLElement>("[role=tab]")].find((t) => t.textContent === "1つ前の時間と")!.click();
    };
    const read = (b: HTMLElement) => [say(b), span(b), b.querySelector("[aria-pressed=true]")?.textContent];
    const s = store(hours(TODAY, (n) => (n < 9 ? { temp: 6, sun: 0 } : {})), cloudyMorning);
    expect(draw(press("morning"), read, s)).toEqual(["朝は、夜明け前と比べて、体感はほぼ同じだったはず", "朝（6〜8時）と夜明け前（0〜6時）の体感の差（℃）", "朝6〜8時"]);
    expect(draw(press("predawn"), read, s)).toEqual(["夜明け前は、昨日の夜遅くより寒く感じられたはず", "夜明け前（0〜6時）と夜遅く（20〜24時）の体感の差（℃）", "夜明け前0〜6時"]);
    expect(draw(press("forenoon"), read, s)).toEqual(["昼前は、朝より暖かく感じられたはず", "昼前（8〜11時）と朝（6〜8時）の体感の差（℃）", "昼前8〜11時"]);
  });
  it("1 つ前の時間と比べられない日は、昨日との比べに黙って戻らず、比べられないと言う。切り替えは残る", () => {
    const only = (d: string) => hours(d, (n) => (n > 11 && n < 16 ? {} : { temp: null }));
    const s = store(only(TODAY), only("2026-11-25"));
    const read = (b: HTMLElement) => [b.textContent!.includes("そろっていないので、比べられません"), b.querySelectorAll("[data-step]").length, [...b.querySelectorAll("[role=tab]")].map((t) => t.textContent).slice(-2)];
    expect(draw(() => {}, read, s)).toEqual([false, 4, ["昨日の同じ時間と", "1つ前の時間と"]]);
    expect(draw(tab("1つ前の時間と"), read, s)).toEqual([true, 0, ["昨日の同じ時間と", "1つ前の時間と"]]);
  });
  it("予報が入る・一部の時刻だけ・日が差さないは、当たる物を全部出す", () => {
    const s = store(hours(TODAY, (n) => ({ sun: 0, ...(n > 13 ? { type: "forecast" } : {}), ...(n === 12 ? { wind: null } : {}) })), hours("2026-11-25", () => ({ sun: 0 })));
    expect(draw(() => {}, (b) => [...row(b, "noon").querySelectorAll("small")].slice(1).map((e) => e.textContent), s)).toEqual(["直射なし", "見込み", "3時間分"]);
  });
  it("実際の値と、体感を上げ下げした分の間に見出しを置く", () => {
    const got = draw(() => {}, (b) => [...b.querySelectorAll(".fwhy-table > *")].slice(0, 5).map((r) => r.getAttribute("data-value") ?? r.getAttribute("data-band") ?? r.textContent));
    expect(got.slice(1)).toEqual(["before", "after", "体感を上げ下げした分（℃）体感の差", "predawn"]);
  });
  it("図の棒の色は表のますと同じ向き（上げた・下げた）で決まり、選んだ行だけを囲む", () => {
    const read = (b: HTMLElement) => [[...b.querySelectorAll("[data-step]")].map((e) => e.getAttribute("data-way")), [...b.querySelectorAll("[data-band][data-on]")].map((r) => [...r.querySelectorAll(".fwhy-cell")].map((c) => c.getAttribute("data-way")))];
    for (const id of ["predawn", "noon", "night"]) {
      const [bars, rows] = draw((b) => row(b, id).querySelector("button")!.click(), read);
      expect(rows).toEqual([bars]);
    }
    expect(draw((b) => row(b, "night").querySelector("button")!.click(), read)[0]).toContain("colder");
  });
  it("図の 1 の高さは、時間帯を替えても、日なたと日かげを替えても同じ", () => {
    const s = store(hours(TODAY, (n) => (n < 9 ? { temp: 8 } : n > 11 && n < 16 ? { temp: 1, sun: 0 } : {})));
    const unit = (b: HTMLElement) => Number(b.querySelector('[data-step="temp"] rect')!.getAttribute("height")) / Math.abs(Number(b.querySelector('[data-step="temp"] text')!.textContent!.replace("−", "-")));
    const [noon, morning] = ["noon", "morning"].map((id) => draw((b) => row(b, id).querySelector("button")!.click(), unit, s));
    const shade = draw((b) => [...b.querySelectorAll<HTMLElement>("[role=tab]")].find((t) => t.textContent === "日かげ")!.click(), unit, s);
    expect(morning / noon).toBeCloseTo(1, 1);
    expect(shade / noon).toBeCloseTo(1, 1);
  });
  it("どの時間帯の名前にも時間を添える。値がそろわない時間帯も", () => {
    const got = draw(() => {}, (b) => [...b.querySelectorAll("[data-band]")].map((r) => r.querySelector("[role=rowheader]")?.textContent));
    expect(got).toEqual(["夜明け前0〜6時", "朝6〜8時", "昼前8〜11時", "昼過ぎ11〜15時", "夕方15〜17時", "夜17〜20時", "夜遅く20〜24時"]);
    expect(draw(() => {}, (b) => row(b, "evening").textContent)).toContain("値がそろわないので、比べられません");
  });
  it("昨日も今日も日が差さない時間帯は「直射なし」。日かげの面では付けない", () => {
    const mark = (b: HTMLElement) => row(b, "morning").querySelector(".fwhy-cell small")?.textContent;
    expect(draw(() => {}, mark)).toBe("直射なし");
    // わけは畳んだ説明の中。印の無い面では言わない
    const why = (b: HTMLElement) => b.querySelector(".fwhy-how")!.textContent!.includes("空からの明るさの分は入っています");
    expect(draw(() => {}, why)).toBe(true);
    const shade = (b: HTMLElement) => [...b.querySelectorAll<HTMLElement>("[role=tab]")].find((t) => t.textContent === "日かげ")!.click();
    expect(draw(shade, (b) => [mark(b) ?? null, say(b)?.startsWith("日かげの"), why(b)])).toEqual([null, true, false]);
  });
  it("押すと出うる文を全部、見えない形で重ねておく（行の数が変わって、下の表が動かないように）", () => {
    const read = (b: HTMLElement) => [say(b), span(b), [...b.querySelectorAll(".unseen.fwhy-say")].map((e) => e.textContent), [...b.querySelectorAll(".unseen.fwhy-span")].map((e) => e.textContent), [...b.querySelectorAll(".unseen")].every((e) => e.getAttribute("aria-hidden") === "true")];
    const press = [() => {}, ...["predawn", "morning", "forenoon", "noon", "night", "late"].flatMap((id) => [false, true].map((step) => (b: HTMLElement) => {
      row(b, id).querySelector("button")!.click();
      if (step) [...b.querySelectorAll<HTMLElement>("[role=tab]")].find((t) => t.textContent === "1つ前の時間と")!.click();
    }))];
    // はじめが対比になる日も
    for (const s of [store(mixed, cloudyMorning), store(hours(TODAY, (n) => (n < 9 ? { temp: 19, sun: 0 } : n > 11 && n < 16 ? { temp: 6 } : {})), cloudyMorning)])
      for (const p of press) {
        const [said, span, says, spans, hidden] = draw(p, read, s);
        expect(says).toContain(said);
        expect(spans).toContain(span);
        expect(hidden).toBe(true);
      }
  });
  it("一日の流れの図は、7 つの時間帯の差を向きと数で描き、予報に「見込み」、そろわない所は線だけ", () => {
    const got = draw(() => {}, (b) => [...b.querySelectorAll("[data-flow]")].map((g) => [g.getAttribute("data-flow"), g.getAttribute("data-way"), g.querySelectorAll("rect.fwhy-bar").length, g.querySelectorAll("[data-hatch]").length]).concat([[b.querySelectorAll("[data-ahead]").length]]));
    expect(got.map((g: unknown[]) => g[0])).toEqual(["predawn", "morning", "forenoon", "noon", "evening", "night", "late", 1]);
    expect(got[3]).toEqual(["noon", "colder", 1, 0]);
    expect(got[4]).toEqual(["evening", null, 0, 0]);
    expect(got[5]).toEqual(["night", "colder", 1, 1]);
    expect(draw(() => {}, flow)).toBe("値のそろわない時間があるので、一日の流れは言えません");
  });
  it("日なた・日かげは、どちらの札で替えても 2 枚とも替わる", () => {
    for (const i of [0, 1])
      expect(draw((b) => [...b.querySelectorAll<HTMLElement>("[role=tab]")].filter((t) => t.textContent === "日かげ")[i]!.click(), (b) => [...b.querySelectorAll("[role=tab][aria-selected=true]")].filter((t) => t.textContent === "日かげ").length)).toBe(2);
  });
  it("流れの向きが変わる日は、過ぎた区間と見込みの区間を、2 つの文で言う", () => {
    const s = store(hours(TODAY, (n) => ({ temp: n < 18 ? 18 : 8, ...(n > 17 ? { type: "forecast" } : {}) })), hours("2026-11-25"));
    expect(draw(() => {}, flow, s)).toBe("夕方までは昨日より気温が上がって暖かく感じられたはず。夜にかけては寒く感じられそう");
    expect(draw(tab("日かげ"), flow, s)).toBe("日かげなら、夕方までは昨日より気温が上がって暖かく感じられたはず。夜にかけては寒く感じられそう");
  });
  it("風をよけられる日なたの一言は、日なたの面だけで見せる。日かげの面では場所だけ残す", () => {
    const s = store(hours(TODAY, (n) => ({ temp: 14, wind: 6, sun: n > 6 && n < 17 ? 1 : 0, ...(n > 9 ? { type: "forecast", wind: 4 } : {}) })));
    const read = (b: HTMLElement) => { const c = b.querySelector("[data-cozy]")!; return [c.querySelector("b")!.textContent, c.querySelector("small")!.textContent, c.classList.contains("unseen")]; };
    expect(draw(() => {}, read, s)).toEqual(["風をよけられる日なたなら、ポカポカするかも", "昼過ぎ（11〜15時）の見込み", false]);
    expect(draw(tab("日かげ"), read, s)[2]).toBe(true);
    expect(draw(() => {}, (b) => b.querySelectorAll("[data-cozy]").length, store(mixed, cloudyMorning))).toBe(0);
  });
  it("空気がよく乾く日だけ、一日の流れの文の下に別の文で添える。わけの札で時間帯を押しても、1 つ前の時間と比べても残る", () => {
    const air = (b: HTMLElement) => b.querySelector(":not(.unseen) > .fwhy-air")?.textContent ?? null;
    const dry = store(mixed, cloudyMorning, 50);
    expect(draw(() => {}, air, dry)).toBe("空気はよく乾く見込み最小湿度30%・実効湿度50%");
    expect(draw(() => {}, air, store(mixed, cloudyMorning, 70))).toBeNull();
    for (const press of [(b: HTMLElement) => row(b, "noon").querySelector("button")!.click(), tab("1つ前の時間と")]) expect(draw(press, air, dry)).toContain("空気はよく乾く見込み");
  });
  it("取れない・値がそろわない日は、わけを書く。高知のほかの地点では出さない", () => {
    expect(draw(() => {}, (b) => b.textContent, store(null))).toContain("いまは読み込めないので、比べられません");
    expect(draw(() => {}, (b) => b.textContent, store(hours(TODAY, () => ({ humidity: null }))))).toContain("そろっていない");
    expect(draw(() => {}, (b) => b.textContent, store(mixed), "47891")).toBe("");
  });
  it("取り直せないまま古くなった答えには、取れた時刻を添える。新しい答えには添えない。きのうの答えは使わない", () => {
    const note = (b: HTMLElement) => b.querySelector("[data-kept]")?.textContent ?? null;
    const s = store(mixed, cloudyMorning);
    expect(draw(() => {}, note, s)).toBeNull();
    vi.useFakeTimers({ now: Date.parse(`${TODAY}T10:00:00+09:00`), toFake: ["Date"] });
    expect(draw(() => {}, note, s, "47893", Date.parse(`${TODAY}T08:12:00+09:00`))).toBe("8:12に読み込んだ内容です。いまは新しくできません");
    // 比べられない答えでも同じ
    expect(draw(() => {}, note, store(hours(TODAY, () => ({ humidity: null }))), "47893", Date.parse(`${TODAY}T08:12:00+09:00`))).toBe("8:12に読み込んだ内容です。いまは新しくできません");
    vi.useRealTimers();
    expect(draw(() => {}, (b) => b.textContent, Object.assign(store(mixed), { answer: { ...answerOf(cloudyMorning, mixed), today: "2026-11-25" } }))).toContain("いまは読み込めない");
  });
  // 札の高さの検査（e2e/card_height.py、上限は 1 画面）の材料。重なりにくい物を重ねて、高くなる形を描いておく（値の抜けた時間帯は 1 つ）。
  it("一日の流れの文・空気の乾き・古い答えの時刻（2 枚とも）・印の重なりが、同じ日に全部出る", () => {
    const after = hours(TODAY, (n) => ({ ...(n < 9 ? { temp: 19, sun: 0 } : n > 11 && n < 16 ? { temp: 6 } : {}), ...(n > 15 ? { type: "forecast" } : {}), ...(n === 22 ? { wind: null } : {}) }));
    const s = store(after, cloudyMorning, 50);
    const read = (b: HTMLElement) => [b.querySelectorAll(".fwhy-say.both:not(.unseen)").length, b.querySelectorAll(".fwhy-air").length, b.querySelectorAll("[data-kept]").length, ["evening", "night", "late"].map((id) => row(b, id).querySelectorAll("b small").length)];
    vi.useFakeTimers({ now: Date.parse(`${TODAY}T15:30:00+09:00`), toFake: ["Date"] });
    const old = Date.parse(`${TODAY}T08:12:00+09:00`);
    expect(draw(() => {}, read, s, "47893", old)).toEqual([1, 1, 2, [1, 1, 2]]);
    const previous = (id: string) => (b: HTMLElement) => {
      [...b.querySelectorAll<HTMLElement>("[role=tab]")].find((t) => t.textContent === "1つ前の時間と")!.click();
      row(b, id).querySelector("button")!.click();
    };
    for (const id of ["predawn", "noon", "late"]) expect(draw(previous(id), read, s, "47893", old).slice(1, 3)).toEqual([1, 2]);
    vi.useRealTimers();
  });
  it("版の違う残した答えは使わない。形が変わっていても、画面は落ちない", () => {
    const answer = answerOf(cloudyMorning, mixed);
    for (const other of [{ ...answer, version: 0 }, { ...answer, version: FEEL_COMPARE_VERSION + 1, yesterday: { rows: [] } }, { ...answer, version: undefined }])
      expect(draw(() => {}, (b) => b.textContent, Object.assign(store(mixed), { answer: other as never }))).toContain("いまは読み込めない");
  });
});
