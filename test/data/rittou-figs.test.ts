// @vitest-environment jsdom
// 立冬の図の、字・向き・町（shubun-figs と同じ形：はじめの状態だけでなく、動かした途中も見る）。
// 期待値は、shared/sunTimes の計算を、図の部品を通さずに数えた物。
import { act, createElement, type FunctionComponent } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";
import { solarTimes, stationLatLon } from "../../shared/sunTimes";
import { addDays } from "../../src/reading/playFigs";
import { RITTOU_DAYS as D } from "../../src/reading/rittou";
import { ReturnOrderFig, TwoEndsFig, warmBack } from "../../src/reading/rittouFigs";
import { RITTOU_READING } from "../../src/reading/RittouSheet";
import { YEAR_NORMALS } from "../../src/reading/yearNormals";

beforeEach(() => { vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); });
function open(Fig: FunctionComponent) {
  const host = document.createElement("div");
  document.body.replaceChildren(host);
  act(() => createRoot(host).render(createElement(Fig)));
  const all = (q: string) => [...host.querySelectorAll(q)];
  return {
    all,
    svg: () => host.querySelector("svg")!,
    words: () => all("svg text").map((t) => t.textContent!),
    text: (w: string) => all("svg text").find((t) => t.textContent === w)!,
    cells: () => all(".rd-scrub-says > span").map((c) => [c.children[0]!.textContent, c.children[1]!.textContent]),
    says: () => host.querySelector(".sr-only")!.textContent!,
    pick: (w: string) => act(() => (all("button").find((b) => b.textContent === w) as HTMLButtonElement).click()),
    to: (i: number) => act(() => {
      const e = host.querySelector<HTMLInputElement>("input[type=range]")!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(e, String(i));
      e.dispatchEvent(new Event("input", { bubbles: true }));
    }),
  };
}
const num = (e: Element, k: string) => Number(e.getAttribute(k));
const clock = (m: number) => `${Math.floor(Math.round(m) / 60)}:${String(Math.round(m) % 60).padStart(2, "0")}`;
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const at = (date: string) => days(D.shubun, date);
const sun = (date: string, no = "47893") => { const p = stationLatLon(no)!, { rise, set } = solarTimes(date, p.lat, p.lon); return { rise, set, mid: (rise + set) / 2, len: Math.round(set - rise) }; };
const long = (m: number) => `${Math.floor(m / 60)}時間${m % 60}分`;

it("図 1：はじめは高知の立冬の日。冬至・秋分へ動かすと、時刻・向き・何日あとか・昼の長さがそろう", () => {
  const f = open(TwoEndsFig);
  const base = sun(D.rittou);
  expect(f.cells()).toEqual([["日の出", `${clock(base.rise)}\n立冬の日`], ["昼のまん中", `${clock(base.mid)}\n立冬の日`], ["日の入り", `${clock(base.set)}\n立冬の日`]]);
  expect(f.says()).toMatch(/^高知、11月8日、立冬の日。/);
  f.to(at(D.toji));
  const t = sun(D.toji);
  // 冬至：朝もまん中も遅く、夕方だけ早い（2027 年の高知）
  expect(f.cells().map((c) => c[1])).toEqual([`${clock(t.rise)}\n${Math.round(t.rise - base.rise)}分遅い`, `${clock(t.mid)}\n${Math.round(t.mid - base.mid)}分遅い`, `${clock(t.set)}\n${Math.round(base.set - t.set)}分早い`]);
  expect(base.set - t.set).toBeGreaterThan(1);
  expect(f.words()).toContain(`立冬の${days(D.rittou, D.toji)}日あと　昼の長さ ${long(t.len)}`);
  expect(f.says()).toContain(`12月22日、冬至、立冬の44日あと。`);
  f.to(0);
  const a = sun(D.shubun);
  expect(f.cells().map((c) => c[1]!.slice(-3))).toEqual(["分早い", "分遅い", "分遅い"]);
  expect(f.words()).toContain(`立冬の46日前　昼の長さ ${long(a.len)}`);
  f.to(at(addDays(D.rittou, -3)));
  expect(f.cells()[1]![1]).toMatch(/差は1分未満$/);
});
it("図 1：線の点は、目盛りの時刻と日付の所にある。左が早い、下があとの日。1 分の幅は左右で同じ", () => {
  const f = open(TwoEndsFig);
  for (const date of [D.shubun, D.toji, D.risshun]) {
    f.to(at(date));
    const c = sun(date), [am, pm] = f.all(".rd-dr-sun");
    const x = (w: string) => num(f.text(w), "x");
    const k = (x("7:00") - x("6:00")) / 60;
    expect((x("18:00") - x("17:30")) / 30).toBeCloseTo(k, 3);
    expect((num(am!, "cx") - x("6:00")) / k + 360, date).toBeCloseTo(c.rise, 1);
    expect((num(pm!, "cx") - x("17:30")) / k + 1050, date).toBeCloseTo(c.set, 1);
    const name = { [D.shubun]: "秋分", [D.toji]: "冬至", [D.risshun]: "立春" }[date]!;
    expect(num(am!, "cy")).toBeCloseTo(num(f.text(name), "y") - 4, 3);
    expect(num(pm!, "cy")).toBe(num(am!, "cy"));
  }
  const y = ["秋分", "立冬", "冬至", "立春", "春分"].map((w) => num(f.text(w), "y"));
  expect([...y].sort((a, b) => a - b)).toEqual(y);
});
it("図 1：点線は立冬の時刻。戻るころの輪は点線のすぐ先、いちばん早い・遅いの輪は折り返しの所。見出しと昼の色の側も合う", () => {
  const f = open(TwoEndsFig);
  const [dawn, dusk] = f.all(".rd-rt-base").map((l) => num(l, "x1")) as [number, number];
  const [am0, pm0] = f.all(".rd-dr-sun").map((c) => num(c, "cx"));
  expect([dawn, dusk]).toEqual([am0, pm0]);
  const keys = f.all(".rd-dr-ring-key").map((c) => num(c, "cx")), turns = f.all("circle.rd-dr-ring:not(.rd-dr-ring-key)").map((c) => num(c, "cx"));
  // 朝は点線の左（早い方）へ、夕方は右（遅い方）へ、越えたところ。1 日の動きより近い
  expect([dawn - keys[0]! >= 0 && dawn - keys[0]! < 3, keys[1]! - dusk >= 0 && keys[1]! - dusk < 3]).toEqual([true, true]);
  expect([turns[0]! > dawn + 30, turns[1]! < dusk - 8]).toEqual([true, true]);
  expect([num(f.text("朝（日の出）"), "x") < num(f.text("夕方（日の入り）"), "x"), f.words().includes("いちばん早い"), f.words().filter((w) => w === "昼").length]).toEqual([true, true, 2]);
  // 昼の色は、朝は線の右（省いた所まで）、夕方は線の左（省いた所まで）
  const [am, pm] = f.all(".rd-dr-wash").map((p) => { const v = [...p.getAttribute("d")!.matchAll(/[ML]([\d.]+) /g)].map((m) => Number(m[1])); return { line: v.slice(0, -2), side: v.at(-1)! }; });
  expect([Math.max(...am!.line) < am!.side, Math.min(...pm!.line) > pm!.side, am!.side < pm!.side]).toEqual([true, true, true]);
});
it("図 1：町を選ぶと、その町の時刻と戻るころになる。戻る日に合わせると、読み上げがそう言う", () => {
  const f = open(TwoEndsFig);
  for (const [town, no, set, rise] of [["札幌", "47412", "2028-01-11", "2028-02-26"], ["石垣島", "47918", "2027-12-21", "2028-03-14"]] as const) {
    f.pick(town);
    const s = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
    expect(f.words().filter((w) => w.includes("戻るころ") || w === s(rise))).toEqual(["戻るころ", s(rise), `戻るころ ${s(set)}`]);
    f.to(at(set));
    expect([f.cells()[2]![1]!.split("\n")[0], f.says().endsWith("。夕方が、立冬の日の時刻へ戻るころ。")]).toEqual([clock(sun(set, no).set), true]);
    f.to(at(rise));
    expect([f.cells()[0]![1]!.split("\n")[0], f.says().endsWith("。朝が、立冬の日の時刻へ戻るころ。")]).toEqual([clock(sun(rise, no).rise), true]);
    f.to(at(rise) + 1);
    expect(f.says()).not.toContain("戻るころ");
  }
});
it("図 2：上から、夕方・昼の長さ・朝・暖かさ。帯の左右の端は、月の目盛りの所にある", () => {
  const f = open(ReturnOrderFig);
  const rows = f.all("rect.rd-dr-pill-key"), names = f.all("tspan.rd-dt-strong");
  expect(names.map((t) => t.textContent)).toEqual(["夕方", "昼の長さ", "朝", "暖かさ"]);
  const said = ["夕方　冬至のころ〜1月半ば", "昼の長さ　立春のころ", "朝　2月の終わり〜3月半ば", "暖かさ　4月半ば〜5月初め（7つの町）"];
  expect(names.map((t) => t.parentElement!.textContent)).toEqual(said);
  expect(f.svg().getAttribute("aria-label")).toBe(`立冬のころと同じ所へ戻ってくる時期。${said.map((w) => w.replace("　", "は")).join("、")}`);
  // 点線は、立冬の線から帯の左の端まで
  f.all(".rd-dr-before").forEach((l, k) => expect([num(l, "x1"), num(l, "x2"), num(l, "y1")]).toEqual([num(f.all(".rd-dr-tick")[0]!, "x1"), expect.closeTo(num(rows[k]!, "x") + 2, 3), num(rows[k]!, "y") + 5]));
  rows.forEach((r, k) => expect(num(names[k]!.parentElement!, "y")).toBeCloseTo(num(r, "y") - 7, 3));
  const tick = Object.fromEntries(f.all("g").filter((g) => /^\d+月$/.test(g.textContent!)).map((g) => [g.textContent!, num(g.querySelector("line")!, "x1")]));
  const day = (tick["5月"]! - tick["11月"]!) / 181;
  const x = (m: string, d: number) => tick[m]! + (d - 1) * day;
  const ends = rows.map((r) => [num(r, "x") + 2, num(r, "x") + num(r, "width") - 2]);
  [[x("12月", 21), x("1月", 13)], [x("2月", 4), x("2月", 4)], [x("2月", 25), x("3月", 15)], [x("4月", 13), x("5月", 6)]].forEach((e, k) => e.forEach((v, j) => expect(ends[k]![j], `${k}`).toBeCloseTo(v, 1)));
  expect(f.all(".rd-dr-tick").map((l) => num(l, "x1"))[0]).toBeCloseTo(x("11月", 8), 1);
});
/** 線（SVG の d）の点。 */
const points = (e: Element) => [...e.getAttribute("d")!.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
it("図 1：線・輪・字が、計算した時刻と日付の所にある（高知・網走・石垣島）", () => {
  const f = open(TwoEndsFig);
  for (const [town, no] of [["高知", "47893"], ["網走", "47409"], ["石垣島", "47918"]] as const) {
    f.pick(town);
    f.to(at(D.risshun));
    const list = Array.from({ length: 180 }, (_, k) => sun(addDays(D.shubun, k), no));
    // 横は、両端の窓を「いちばん早い時刻・いちばん遅い時刻」の 2 点で合わせる。縦は 秋分 と 春分 の字で合わせる
    const top = num(f.text("秋分"), "y") - 4, foot = num(f.text("春分"), "y") - 4, y = (k: number) => top + ((foot - top) * k) / 179;
    const ticks = f.all("svg g").filter((g) => /^\d+:\d\d$/.test(g.textContent!)).map((g) => { const [h, m] = g.textContent!.split(":").map(Number) as [number, number]; return [h * 60 + m, num(g.querySelector("line")!, "x1")] as const; });
    const pm = ticks.filter(([m]) => m > 720), one = (pm.at(-1)![1] - pm[0]![1]) / (pm.at(-1)![0] - pm[0]![0]), am = ticks.find(([m]) => m < 720)!;
    const x = { rise: (k: number) => am[1] + (list[k]!.rise - am[0]) * one, set: (k: number) => pm[0]![1] + (list[k]!.set - pm[0]![0]) * one };
    const near = (got: readonly (readonly number[])[], key: "rise" | "set", from: number) => got.every(([a, b], k) => Math.abs(a! - x[key](from + k)) < 0.15 && Math.abs(b! - y(from + k)) < 0.15);
    const thin = f.all("path.rd-dr-tick").map(points), gold = f.all("path.rd-dr-main").map(points);
    expect([thin.map((p) => p.length), gold.map((p) => p.length)], town).toEqual([[180, 180], [89, 89]]);
    expect([near(thin[0]!, "rise", 0), near(thin[1]!, "set", 0), near(gold[0]!, "rise", 46), near(gold[1]!, "set", 46)], town).toEqual([true, true, true, true]);
    // 輪：いちばん遅い朝・いちばん早い夕方と、戻るころの 2 つ
    const pick = (ok: (k: number) => boolean) => list.findIndex((_, k) => ok(k));
    const late = pick((k) => list[k]!.rise === Math.max(...list.map((d) => d.rise))), early = pick((k) => list[k]!.set === Math.min(...list.map((d) => d.set)));
    const setBack = pick((k) => k > early && list[k]!.set >= list[46]!.set), riseBack = pick((k) => k > late && list[k]!.rise <= list[46]!.rise);
    const rings = f.all("circle.rd-dr-ring").map((c) => [num(c, "cx"), num(c, "cy")]);
    const want = [[x.rise(late), y(late)], [x.set(early), y(early)], [x.rise(riseBack), y(riseBack)], [x.set(setBack), y(setBack)]];
    expect(rings, town).toEqual(want.map((p) => p.map((v) => expect.closeTo(v, 0))));
    // 字：その輪のすぐ横。朝の字は輪の左、夕方の字は輪の右
    const side = (e: Element, r: readonly number[]) => [num(e, "x") - r[0]!, Math.abs(num(e, "y") - r[1]!)] as const;
    const back = f.words().filter((w) => w.startsWith("戻るころ"));
    for (const [w, r, left] of [["遅い", rings[0]!, true], ["いちばん", rings[0]!, true], ["いちばん早い", rings[1]!, false], [back[0]!, rings[2]!, true], [back[1]!, rings[3]!, false]] as const) {
      const [dx, dy] = side(f.text(w), r);
      expect([left ? dx < 0 && f.text(w).getAttribute("text-anchor") === "end" : dx > 0 && f.text(w).getAttribute("text-anchor") === "start", dy < 20], `${town} ${w}`).toEqual([true, true]);
    }
    const now = f.all(".rd-dr-now")[0]!, k = at(D.risshun);
    expect([num(now, "x1"), num(now, "x2"), num(now, "y1"), num(now, "y2")], town).toEqual([x.rise(k), x.set(k), y(k), y(k)].map((v) => expect.closeTo(v, 0)));
    const say = (i: number) => { const d = addDays(D.shubun, i); return `${Number(d.slice(5, 7))}月${Number(d.slice(8))}日`; };
    expect(f.svg().getAttribute("aria-label")).toBe(`${town}。秋分から春分までの、日の出と日の入りの時刻。点線は立冬の日の時刻。日の入りがいちばん早いのは${say(early)}、日の出がいちばん遅いのは${say(late)}。夕方がその時刻へ戻るころは${say(setBack)}、朝は${say(riseBack)}。いまは2月4日、日の出${clock(list[k]!.rise)}、日の入り${clock(list[k]!.set)}`);
  }
});
it("シートのつなぎ：図の置き場と中身、通り道の図の節気、扉の絵の名前が合う", () => {
  const show = (fig: unknown) => open(() => fig as never);
  const { figs, arcs } = RITTOU_READING;
  expect(show(figs.twoEnds!.fig).words()).toContain("朝（日の出）");
  expect(show(figs.returnOrder!.fig).words()).toContain("立冬のころ");
  expect(show(figs.sunPath!.fig).cells().slice(0, 2)).toEqual([["通り道の場所", "225度"], ["節気", "立冬"]]);
  expect([arcs.main.name, arcs.other.name]).toEqual(["立冬と立春の日の道", "冬至の日の道"]);
});
it("図の説明と表の見出し", () => {
  const { figs } = RITTOU_READING;
  expect(figs.twoEnds!.caption).toContain("縦が日付、横が時刻");
  expect(figs.returnOrder!.caption).toContain("7 つの町の日平均気温の平年値");
  const f = open(() => RITTOU_READING.tables as never);
  expect(f.all("th[scope=col]").map((t) => t.textContent)).toEqual(["町", "日の入りが\n戻るころ", "日の出が\n戻るころ", "町", "立冬のころ（11/8）の\n平年の気温", "その気温へ\n戻るころ"]);
  // 表の下の注：11/7 の値とのちがい（7 つの町、平年値の写しから）
  const k = days("2027-01-01", "2027-11-08");
  const range = (xs: number[]) => [Math.min(...xs), Math.max(...xs)];
  expect(range(YEAR_NORMALS.map(({ t }) => t[k - 1]! - t[k]!))).toEqual([1, 3]); // 0.1℃ を 1 とした整数
  expect(range(YEAR_NORMALS.map(({ t }) => warmBack(t, k - 1) - warmBack(t, k)))).toEqual([1, 2]);
  expect(document.body.textContent).toContain("この表より気温が 0.1〜0.3℃ 高く、戻るころが 1〜2 日あと");
});
