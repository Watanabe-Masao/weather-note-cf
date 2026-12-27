// 「前後の日と比べて」の図（src/ui/todayAnswer/nearCards.tsx、12/19 渡辺さん「伝えたいことが主役」）：観測と見込み・予報、記録までの残り、
// 雨の粒を形で取り違えない。値と言葉は呼ぶ側が渡す（ここで作らない）ので、渡したものが形になるかだけを見る。
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { say, sayNumber } from "../../shared/said";
import { FIGURE } from "../../src/design/figure";
import { tickWidth } from "../../src/ui/figures/figures";
import { underLineAt } from "../../src/ui/figures/scale";
import { RainBeads, Say, WarmthFlow, WinterLow } from "../../src/ui/todayAnswer/nearCards";

const html = (el: ReactElement) => renderToStaticMarkup(el);
const count = (s: string, part: string) => s.split(part).length - 1;
const C = "#ea7742";

describe("一言", () => {
  it("数だけ太字（文は渡したまま）", () => {
    const s = html(createElement(Say, { text: "今冬いちばんの冷え込みまで、あと 1.2℃" }));
    expect(s).toContain("<b>1.2</b>");
    expect(s.replace(/<[^>]+>/g, "")).toBe("今冬いちばんの冷え込みまで、あと 1.2℃");
  });
});

describe("雨の数珠", () => {
  it("左端は雨の絵、乾いた日は枠の粒、右端だけ data-last、分からない日は点線", () => {
    const s = html(createElement(RainBeads, { color: C, label: "x", beads: [{ role: "edge", label: "12/12" }, { role: "counted" }, { role: "unknown" }, { role: "counted", label: "昨日" }] }));
    expect(count(s, 'data-bead="rain"')).toBe(1);
    expect(count(s, 'data-bead="counted"')).toBe(2);
    expect(count(s, "data-last")).toBe(1);
    expect(s).toMatch(new RegExp(`data-bead="unknown"[^>]*stroke-dasharray="${FIGURE.dash.none}"`));
    expect(s).toContain("12/12");
    expect(s).toContain("昨日");
  });
});

describe("最高の 3 点の線", () => {
  const pts = (today: number | null) => [
    { name: "昨日", v: 8.1, known: true },
    { name: "今日 見込み", v: today, known: false },
    { name: "明日 予報", v: 8.8, known: false },
  ];
  it("観測は塗りの点、見込み・予報は白抜きの点と点線", () => {
    const s = html(createElement(WarmthFlow, { color: C, label: "x", points: pts(12.8) }));
    expect(count(s, 'data-point="observed"')).toBe(1);
    expect(count(s, 'data-point="forecast"')).toBe(2);
    expect(count(s, 'data-line="forecast"')).toBe(2);
    expect(s).toContain("12.8");
  });
  it("値の無い日は点も線も描かない（ほかの日を結ばない）", () => {
    const s = html(createElement(WarmthFlow, { color: C, label: "x", points: pts(null) }));
    expect(count(s, "data-point=")).toBe(2);
    expect(count(s, "data-line=")).toBe(0);
  });
});

describe("最低の今冬の線", () => {
  const base = { color: C, label: "x", values: [3, 1, -1.8, 0.5, null, -0.6], record: { i: 2, v: -1.8, said: say`今冬いちばん ${sayNumber(-1.8, 1, "℃")}（12/12）` }, target: { i: 5, name: "今朝" }, startLabel: "12/1" };
  it("記録の横線と対象の点、残りがあれば括弧と数", () => {
    const s = html(createElement(WinterLow, { ...base, gap: sayNumber(1.2, 1, "℃") }));
    expect(count(s, "data-record")).toBe(1);
    expect(count(s, "data-target")).toBe(1);
    expect(count(s, "data-gap")).toBe(1);
    expect(s).toContain("1.2℃");
    expect(s).toContain("今冬いちばん -1.8℃（12/12）");
  });
  it("並んだ・下回ったときは括弧を書かない", () => {
    expect(html(createElement(WinterLow, { ...base, gap: null }))).not.toContain("data-gap");
  });
  it("名前と値は別の行（「今日ここまで」と値が、右の場所からはみ出して切れない）", () => {
    const s = html(createElement(WinterLow, { ...base, target: { i: 5, name: "今日ここまで" }, gap: null }));
    const at = (t: string) => s.match(new RegExp(`<text x="([\\d.]+)" y="([\\d.]+)"[^>]*>${t}</text>`))!.slice(1).map(Number);
    const w = Number(s.match(/<svg width="([\d.]+)"/)![1]);
    const [name, value] = [at("今日ここまで"), at("-0.6")];
    expect(value[0]).toBe(name[0]);
    expect(value[1]! - name[1]!).toBeGreaterThanOrEqual(14);
    expect(name[0]! + tickWidth("今日ここまで")).toBeLessThanOrEqual(w);
  });
});

describe("「今冬いちばん」の字の場所（12/27 渡辺さんの実機：下回った日に今日の点が字に重なった）", () => {
  const g = { width: 150, x0: 4, right: 240, y: 80, under: 18 };
  it("ふだんは記録の点の真下、端では図の中に止める", () => {
    expect(underLineAt({ ...g, at: 120, fall: null })).toEqual({ x: 120, y: 98 });
    expect(underLineAt({ ...g, at: 4, fall: null }).x - 75).toBe(4);
    expect(underLineAt({ ...g, at: 235, fall: null }).x + 75).toBe(240);
  });
  it("下回った日は、線が下がり始める所より左（今日の点と線に重ねない）", () => {
    const p = underLineAt({ ...g, at: 231, fall: { x: 231, y: 95 } });
    expect(p.x + 75).toBeLessThanOrEqual(231);
    expect(p.y).toBe(98);
  });
  it("左に入りきらない冬の始めは、今日の点の下", () => {
    const p = underLineAt({ ...g, at: 122, fall: { x: 122, y: 100 } });
    expect(p.y).toBeGreaterThan(100 + FIGURE.dayCurve.now + 10);
    expect(p.x - 75).toBeGreaterThanOrEqual(4);
  });
});
