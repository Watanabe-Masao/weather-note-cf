// 「朝と夕方の折り返し」の図（src/ui/todayAnswer/sunCards.tsx、12/19 渡辺さん「いいですね」）：谷底から今日までの坂だけが太い線と面、
// 先の日は点線、谷底と今日の時刻は主張の見せる分のまま、分けの 3 つは向きと数を取り違えない。値は呼ぶ側が主張から渡す。
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { shiftsOf, solsticeClaimOf } from "../../shared/claims/solstice";
import { type Said, say } from "../../shared/said";
import { shiftCells, sunFigureSaid } from "../../shared/words/solstice";
import { clockOf } from "../../shared/dayParts";
import { FIGURE } from "../../src/design/figure";
import { SunSplit, SunTurn } from "../../src/ui/todayAnswer/sunCards";

const html = (el: ReactElement) => renderToStaticMarkup(el);
const count = (s: string, part: string) => s.split(part).length - 1;
const lane = (s: string, l: "set" | "rise") => s.slice(s.indexOf(`data-lane="${l}"`), l === "set" ? s.indexOf('data-lane="rise"') : undefined);

function turnOf(today: string) {
  const c = solsticeClaimOf(today, "47893");
  if (c.kind !== "ok") throw new Error(c.kind);
  const days = c.series.filter((d) => d.date >= c.marks.figureFrom && d.date <= c.marks.figureTo);
  return html(
    createElement(SunTurn, {
      days,
      today,
      solstice: c.solstice.date,
      setTurn: c.setTurn.date,
      riseTurn: c.riseTurn.date,
      riseFlat: c.turns.riseFlat,
      said: sunFigureSaid(c),
      color: "#f5c865",
      label: "x",
    }),
  );
}

describe("谷の曲線 2 本", () => {
  it("冬至の前（12/19）：夕方だけ上った坂が太い線と面、朝はまだ谷底の前なので面も太い線も無い", () => {
    const s = turnOf("2026-12-19");
    expect(count(lane(s, "set"), 'data-line="climbed"')).toBe(1);
    expect(count(lane(s, "set"), "data-area")).toBe(1);
    expect(count(lane(s, "rise"), 'data-line="climbed"')).toBe(0);
    expect(count(lane(s, "rise"), "data-area")).toBe(0);
  });
  it("朝の谷底の後（1/18）：朝も上った坂が太い線と面になる", () => {
    const s = turnOf("2027-01-18");
    expect(count(lane(s, "rise"), 'data-line="climbed"')).toBe(1);
    expect(count(lane(s, "rise"), "data-area")).toBe(1);
  });
  it("先の日は点線、今日は 2 本とも白抜きの点", () => {
    const s = turnOf("2026-12-22");
    expect(s).toMatch(new RegExp(`data-line="ahead"[^>]*stroke-dasharray="${FIGURE.dash.none}"`));
    expect(count(s, "data-now")).toBe(2);
    expect(count(s, "fig-hollow")).toBe(2);
    expect(s).toContain('data-mark="today"');
    expect(s).toContain("今日");
  });
  it("今日の時刻が右上に来る日（1/18）は、線の向きの字を 1 行上げて重ねない。離れている日（12/22）は動かさない", () => {
    const hintY = (d: string, l: "set" | "rise") => Number(/<text x="[^"]+" y="([^"]+)"[^>]*data-dir-hint/.exec(lane(turnOf(d), l))![1]);
    expect(hintY("2026-12-22", "set") - hintY("2027-01-18", "set")).toBe(FIGURE.sunTurn.hintUp);
    expect(hintY("2027-01-18", "rise")).toBe(hintY("2026-12-22", "rise"));
  });
  it("谷底の時刻は主張の見せる分（高知 2026：夕方 16:57、朝 7:11）、朝の底の平らな間に線", () => {
    const s = turnOf("2026-12-30").replace(/<!-- -->/g, "");
    expect(lane(s, "set")).toContain(`12/5 ${clockOf(16 * 60 + 57)}`);
    expect(lane(s, "rise")).toContain("1/8 7:11");
    expect(count(lane(s, "rise"), "data-flat")).toBe(1);
    expect(count(lane(s, "set"), "data-flat")).toBe(0);
  });
  it("図の期間はどの日も同じ（日を追うと今日が右へ進む）", () => {
    const ends = (s: string) => [...s.matchAll(/class="chart-tick">([0-9/]+)</g)].map((m) => m[1]);
    expect(ends(turnOf("2026-12-10"))).toEqual(ends(turnOf("2027-01-20")));
  });
});

const splitHtml = (lead: Said, morning: number, evening: number, day: number) =>
  html(createElement(SunSplit, { lead, cells: shiftCells(shiftsOf("setTurn", { from: "2026-12-05", morning, evening, day })) })).replace(/<!-- -->/g, "");
describe("分けの 3 つ", () => {
  it("時刻の向きで言う（日の出 10 分遅く・日の入り 4 分遅く・昼の長さ 6 分短く、読み物と同じ言い方）。見出しは渡したまま", () => {
    const s = splitHtml(say`12/5 ごろから今日まで`, -10, 4, -6);
    expect(s).toContain("12/5 ごろから今日まで");
    expect(count(s, 'data-dir="down"')).toBe(2);
    expect(count(s, 'data-dir="up"')).toBe(1);
    const cells = [...s.matchAll(/ta-day-name">([^<]+)<\/span><span class="ta-day-v">(?:<b>(\d+)<\/b>)?<i class="nw-min">([^<]+)</g)].map((m) => `${m[1]} ${m[2] ?? ""}${m[3]}`);
    expect(cells).toEqual(["日の出 10分遅く", "日の入り 4分遅く", "昼の長さ 6分短く"]);
    expect(s).not.toMatch(/[↑↓+−]/);
  });
  it("日の出が早くなる・日の入りが早くなる向きも言い分ける", () => {
    const s = splitHtml(say`x`, 2, -1, 1);
    expect(s).toContain("分早く");
    expect(s.split("分早く").length - 1).toBe(2);
    expect(s).toContain("分長く");
  });
  it("0 は向き無しで「変わらず」", () => {
    const s = splitHtml(say`x`, 0, 0, 0);
    expect(count(s, 'data-dir="none"')).toBe(3);
    expect(count(s, "変わらず")).toBe(3);
  });
});
