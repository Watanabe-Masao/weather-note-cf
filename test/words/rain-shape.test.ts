// 雨の降り方（主張 shared/claims/rainShape.ts、言葉 shared/words/rainShape.ts、12/23 渡辺さん）。
// 例の表（EXAMPLES）は、入力（1 時間ごとの量）と期待する言葉を手で書いたもの。docs/rain-shape.md はこの表と定義から、この試験が作る（npm run wpe-map）。
// 期待する答えの根拠：つながり・合計・いちばん強い時間は、並びを手で数えたもの。線の値は RAIN_SHAPE の注（研究・気象庁の用語・仮）。
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { RAIN_LEANS, RAIN_SHAPE, RAIN_STATES, type RainShape, type RainShapeInput, rainShapeOf } from "../../shared/claims/rainShape";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { TH } from "../../shared/weatherThresholds";
import { fallbackErrors } from "../../shared/words/fallback";
import { RAIN_LEAN_BY_ID, RAIN_LEAN_ORDER, RAIN_LEAN_WORDS, RAIN_SHAPE_BY_ID, RAIN_SHAPE_WORDS, rainShapeWords } from "../../shared/words/rainShape";
import { readSaid } from "../../shared/said";
import { judgeWord } from "../../shared/words/rule";
import { hoursOf, sunDaytime } from "../../shared/timeBands";
import { PATTERNS, patternsOf } from "../../shared/wpe/patterns";
import { seriesOfHours } from "../../shared/wpe/series";

const DAY = "2026-12-23";
const ST = "47893";
type V = number | null;
type Over = Partial<WeatherRow>;
/** h は DAY の 0 時から数えた、区間の終わりの時。 */
const row = (h: number, v: V, type: "actual" | "forecast", o: Over = {}): WeatherRow => {
  const d = Math.floor((h - 1) / 24);
  return { date: addDays(DAY, d), n: h - d * 24, type, provider: type === "actual" ? "JMA" : "Open-Meteo", raw: {}, quality: {}, rain: v, ...o };
};
interface Case {
  /** 対象の時間。at は「s〜s+1 時」の s → 量。書かない時間は 0。null は欠け。 */
  s?: number;
  e?: number;
  /** 今の時。書かなければ、過ぎた日（観測）は 24、fc なら s。 */
  nowH?: number;
  fc?: boolean;
  at: Record<number, V>;
  /** 端の外の 1 時間（書かなければ 0、null は分からない）。 */
  before?: V;
  after?: V;
  over?: (h: number) => Over;
  daytime?: readonly number[];
}
const inputOf = (c: Case): RainShapeInput => {
  const s = c.s ?? 0;
  const e = c.e ?? 24;
  const nowH = c.nowH ?? (c.fc ? s : 48);
  const rows: WeatherRow[] = [];
  for (let h = s; h <= e + 1; h++) {
    const v = h === s ? (c.before === undefined ? 0 : c.before) : h === e + 1 ? (c.after === undefined ? 0 : c.after) : h - 1 in c.at ? c.at[h - 1]! : 0;
    if (v !== null) rows.push(row(h, v, h > nowH ? "forecast" : "actual", c.over?.(h)));
  }
  return { station: ST, date: DAY, frame: { s, e }, nowH, rows, ...(c.daytime ? { daytime: c.daytime } : {}) };
};
const shape = (c: Case): RainShape => {
  const r = rainShapeOf(inputOf(c));
  if (r.kind !== "ok") throw new Error(r.why);
  return r;
};
const say = (c: Case) => rainShapeWords(shape(c), { baseDate: DAY }).map(readSaid).join("。");
/** s 時から順に並べた量。 */
const seq = (s: number, ...vs: V[]): Record<number, V> => Object.fromEntries(vs.map((v, i) => [s + i, v]));
const DAYTIME = hoursOf(sunDaytime(DAY, ST));

// ── 例の表：名前・並び・言葉（手で書いた答え）
interface Example {
  name: string;
  c: Case;
  want: string;
}
const EX = (name: string, c: Case, want: string): Example => ({ name, c, want });
const EXAMPLES: Record<string, Example[]> = {
  "時間の形（予報）": [
    EX("雨なし", { fc: true, s: 9, at: {} }, "0.5mm 以上の雨の見込みはなし"),
    EX("ごく弱い雨だけ", { fc: true, s: 9, at: seq(10, 0.3, 0.4, 0.4, 0.3, 0.3) }, "雨は合計 1.7mm の見込み。どの1時間も 0.5mm に届かない"),
    EX("短い雨（1時間）", { fc: true, s: 9, at: { 15: 2 } }, "15時台に、短い雨の見込み"),
    EX("短い雨", { fc: true, s: 9, at: seq(15, 1, 2) }, "15時ごろから17時ごろまで、短い雨の見込み"),
    EX("ひと続きの雨", { fc: true, s: 9, at: seq(13, 1, 2, 1, 2.5) }, "13時ごろから17時ごろまで、雨の見込み"),
    EX("降り続く雨", { fc: true, s: 6, at: seq(9, 1, 2.6, 1, 2.5, 1, 2.8, 1) }, "9時ごろから16時ごろまで、降り続く見込み"),
    EX("途中でやむ雨", { fc: true, s: 6, at: seq(9, 1, 2, 1, 0, 1, 2) }, "9時ごろから15時ごろまで雨で、12時台にいったんやむ見込み"),
    EX("途中で弱まる雨", { fc: true, s: 6, at: seq(9, 1, 2, 1, 0.3, 0.2, 1, 2) }, "9時ごろから16時ごろまで雨で、12時から14時ごろにいったん弱まる見込み"),
    EX("2回に分かれる雨", { fc: true, s: 5, at: { ...seq(6, 1, 2, 1), ...seq(15, 2, 1, 1) } }, "6時から9時ごろと、15時から18時ごろの2回、雨の見込み"),
    EX("降ったりやんだり", { fc: true, s: 6, at: seq(9, 1, 0, 2, 0, 0, 1, 1, 0, 1) }, "9時ごろから18時ごろまで、降ったりやんだりの見込み"),
    EX("降ったり弱まったり", { fc: true, s: 6, at: seq(9, 1, 0.2, 2, 0, 0, 1, 1, 0, 1) }, "9時ごろから18時ごろまで、降ったり弱まったりの見込み"),
    EX("分からない時間がある", { fc: true, s: 12, at: seq(13, 1, 2, null, 1) }, "分かっている 11時間のうち、0.5mm 以上の雨の見込みは 3時間"),
  ],
  "量の寄り方（予報）": [
    EX("同じ強さで続く", { fc: true, s: 6, at: seq(9, 5, 5, 5.2, 4.8, 5, 5) }, "9時ごろから15時ごろまで、降り続く見込み。1時間に 5.0mm 前後の雨が続く見込み"),
    EX("日中に同じ強さで続く", { fc: true, s: 5, at: seq(8, 5, 5, 4, 5, 6, 5, 5, 5, 5), daytime: DAYTIME }, "日中は、降り続く見込み。1時間に 5.0mm 前後の雨が続く見込み"),
    EX("だんだん強まる", { fc: true, s: 6, at: seq(12, 1, 2, 4, 6, 8) }, "12時ごろから17時ごろまで、雨の見込み。だんだん強まり、16時台がいちばん強い見込み（1時間に 8.0mm）"),
    EX("だんだん弱まる", { fc: true, s: 6, at: seq(9, 8, 6, 4, 2, 1) }, "9時ごろから14時ごろまで、雨の見込み。9時台がいちばん強く（1時間に 8.0mm）、だんだん弱まる見込み"),
    EX("1時間に集中", { fc: true, s: 6, at: seq(13, 1, 2, 12, 3, 1) }, "13時ごろから18時ごろまで、雨の見込み。15時台に集中して降る見込み（12.0mm）"),
    EX("3時間に集中", { fc: true, s: 6, at: seq(12, 1, 1, 7, 9, 8, 1) }, "12時ごろから18時ごろまで、降り続く見込み。14時から17時ごろに集中して降る見込み（全体の7割以上）"),
    EX("ピークがある", { fc: true, s: 6, at: seq(10, 2, 3, 5, 5, 8, 7, 4, 2) }, "10時ごろから18時ごろまで、降り続く見込み。ピークは14時から16時ごろの見込み（1時間に最大 8.0mm）"),
    EX("山が2つ", { fc: true, s: 5, at: seq(7, 2, 3, 8, 3, 2, 2, 3, 8, 3, 2) }, "7時ごろから17時ごろまで、降り続く見込み。強まるのは、9時台と14時台の2回の見込み"),
  ],
  "端（対象の時間の外へ続く）": [
    EX("いま降っている", { fc: true, s: 15, before: 2, at: seq(15, 2, 1) }, "いま降っている雨は、17時ごろまで続く見込み"),
    EX("日付が変わっても続く", { fc: true, s: 15, after: 2, at: seq(20, 1, 2, 1, 2.5) }, "20時ごろから日付が変わっても、雨が続く見込み"),
    EX("24時の先が分からない", { fc: true, s: 15, after: null, at: seq(20, 1, 2, 1, 2.5) }, "20時ごろから少なくとも24時まで、雨が続く見込み"),
    EX("翌日にかかる時間を見る", { fc: true, s: 18, e: 32, at: seq(22, 1, 2, 1, 2.5) }, "22時ごろから翌日の2時ごろまで、雨の見込み"),
  ],
  "観測（過ぎた日）": [
    EX("雨なし", { at: {} }, "0.5mm 以上の雨は無し"),
    EX("短い雨", { at: seq(15, 1, 2) }, "15時から17時まで、短い雨が降った"),
    EX("降り続く雨とピーク", { at: seq(10, 2, 3, 5, 5, 8, 7, 4, 2) }, "10時から18時まで、降り続いた。ピークは14時から16時だった（1時間に最大 8.0mm）"),
    EX("途中で弱まる雨（0.0 は「やんだ」と言えない）", { at: seq(9, 1, 2, 1, 0, 1, 2) }, "9時から15時まで雨で、12時台にいったん弱まった"),
    EX("途中でやんだ雨（気象庁の表が「--」）", { at: seq(9, 1, 2, 1, 0, 1, 2), over: (h) => (h === 13 ? { quality: { rain: "none" } } : {}) }, "9時から15時まで雨で、12時台にいったんやんだ"),
    EX("前の日から降っている", { before: 3, at: seq(0, 1, 2) }, "前の日から2時まで、雨が続いた"),
    EX("速報値を含む", { at: seq(15, 1, 2), over: () => ({ provisional: true }) }, "15時から17時まで、短い雨が降った（速報値を含む）"),
  ],
  "今日 1 日（観測と予報の両方）": [
    EX("降り続く雨の途中", { nowH: 12, at: seq(9, 1, 2.6, 1, 2.5, 1, 2.8, 1) }, "9時から16時ごろまで、降り続く雨（12時からは見込み）"),
    EX("ピークはこのあと", { nowH: 12, at: seq(10, 2, 3, 5, 5, 8, 7, 4, 2) }, "10時から18時ごろまで、降り続く雨（12時からは見込み）。ピークは14時から16時ごろ（1時間に最大 8.0mm）（見込みを含む）"),
  ],
};

/** 台帳の文の {line} には、いつも同じ線の値が入る。 */
const shown = (form?: string) => form?.replace("{line}", String(TH.hourRainLikely.value)) ?? "—";
function doc(): string {
  const bars = (c: Case) => {
    const x = inputOf(c);
    const m = new Map(x.rows.map((r) => [(r.date === DAY ? 0 : 24) + r.n, r.rain]));
    return Array.from({ length: x.frame.e - x.frame.s }, (_, i) => m.get(x.frame.s + i + 1) ?? "?").join(" ");
  };
  return [
    "# 雨の降り方の型",
    "",
    "試験（`test/words/rain-shape.test.ts`）が作る表（`npm run wpe-map`）。手で直さない。決まりの本体は `shared/claims/rainShape.ts`、言い方は `shared/words/rainShape.ts`。画面では、昨日の雨の札（`shared/claims/rainShapeCard.ts`）が使う。",
    "",
    "1 時間ごとの雨の並びを、**時間の形（必ずちょうど 1 つ）**と**量の寄り方（言うのは多くて 1 つ）**で言う。雨の時間は 1 時間 0.5mm 以上。",
    "",
    "## 言葉の台帳",
    "",
    "上から順に、最初に成り立ったものを言う。",
    "",
    "| 言葉 | 条件 | 予報 | 観測 |",
    "|---|---|---|---|",
    ...[...RAIN_SHAPE_WORDS, ...RAIN_LEAN_WORDS].map((r) => `| \`${r.id}\` | ${r.conditions.slice(1).map((c) => c.says).join("。")} | ${shown(r.forms.forecast)} | ${shown(r.forms.observed)} |`),
    "",
    "## 線",
    "",
    "| 名前 | 値 |",
    "|---|---|",
    ...Object.entries(RAIN_SHAPE).map(([k, v]) => `| \`${k}\` | ${v} |`),
    "",
    "## 例",
    ...Object.entries(EXAMPLES).flatMap(([title, xs]) => ["", `### ${title}`, "", "| 降り方 | 始まり | 1 時間ごとの量（mm、? は分からない） | 言葉 |", "|---|---|---|---|", ...xs.map((x) => `| ${x.name} | ${x.c.s ?? 0}時 | ${bars(x.c)} | ${x.want} |`)]),
    "",
  ].join("\n");
}

describe("雨の降り方：例の表", () => {
  for (const [title, xs] of Object.entries(EXAMPLES)) for (const x of xs) it(`RS1 ${title}：${x.name}`, () => expect(say(x.c)).toBe(x.want));

  it("RS2 docs/rain-shape.md が表と同じ（違えば npm run wpe-map）", () => {
    const f = resolve(__dirname, "../../docs/rain-shape.md");
    if (process.env.WPE_MAP_WRITE) writeFileSync(f, doc());
    expect(readFileSync(f, "utf8")).toBe(doc());
  });

  it("RS3 どの形・どの寄り方にも例がある", () => {
    const all = Object.values(EXAMPLES).flat().map((x) => shape(x.c));
    expect(RAIN_STATES.filter((s) => !all.some((a) => a.state === s))).toEqual([]);
    expect(RAIN_LEANS.filter((k) => !all.some((a) => a.leans[k]))).toEqual([]);
  });
});

describe("雨の降り方：何が壊れるか", () => {
  const leans = (c: Case) => Object.keys(shape(c).leans);
  it("RS4 平らな雨に、ピークとも集中とも言わない（4 時間同じ量は、3 時間に 75% 入る）", () => {
    expect(leans({ fc: true, s: 6, at: seq(9, 5, 5, 5, 5) })).toEqual(["even"]);
    expect(leans({ fc: true, s: 6, at: seq(9, 4, 5, 5, 5) })).toEqual(["even"]);
    // 13 時台も 3mm 降っているのに「14〜17 時に集中」とは言わない
    expect(leans({ fc: true, s: 6, at: seq(13, 3, 5, 5, 5) })).toEqual([]);
    // 強い時間が雨の時間の半分を超えたら、ピークではない
    expect(leans({ fc: true, s: 6, at: seq(9, 2, 8, 8, 7, 8, 2) })).toEqual([]);
  });
  it("RS4b 弱い雨が同じ強さで続くとき、量を 1mm に丸めて倍に言わない（0.5mm は 0.5mm）", () => {
    expect(say({ fc: true, s: 6, at: seq(9, 0.5, 0.5, 0.5, 0.5) })).toBe("9時ごろから13時ごろまで、雨の見込み。1時間に 0.5mm 前後の雨が続く見込み");
  });
  it("RS5 弱い雨（いちばん強い時間が 3mm 未満）に、集中・ピーク・強まると言わない", () => {
    expect(leans({ fc: true, s: 6, at: seq(9, 0.5, 2.9, 0.5) })).toEqual([]);
    expect(leans({ fc: true, s: 6, at: seq(9, 0.5, 3, 0.5) })).toContain("hour");
    expect(leans({ fc: true, s: 6, at: seq(9, 0.5, 1, 1.5, 2, 2.9) })).toEqual([]);
  });
  it("RS6 1 時間で跳ねる雨を「だんだん」と言わない。途中で戻る雨も", () => {
    expect(leans({ fc: true, s: 6, at: seq(9, 1, 1, 1, 8) })).not.toContain("rise");
    expect(leans({ fc: true, s: 6, at: seq(9, 1, 3, 2.9, 5, 8) })).not.toContain("rise");
    expect(leans({ fc: true, s: 6, at: seq(9, 8, 1, 1, 1) })).not.toContain("fall");
  });
  it("RS7 いちばん多い 3 時間が 2 通りなら、どこに集中とも言わない", () => {
    expect(leans({ fc: true, s: 6, at: seq(9, 1, 5, 5, 1) })).not.toContain("burst");
  });
  it("RS7b 7 割は、言う区間の量で数える（区間から外した弱い雨を入れない。5.0 ÷ 7.5 は 7 割に足りない）", () => {
    expect(leans({ fc: true, s: 6, at: seq(9, 1, 1, 0.1, 0.4, 4, 1) })).not.toContain("burst");
  });
  it("RS8 いちばん強い時間が端にあって、外が分からない・まだ強いなら、寄り方を言わない", () => {
    const at = seq(20, 1, 2, 3, 12);
    expect(leans({ fc: true, s: 15, at, after: 1 })).toContain("hour");
    expect(leans({ fc: true, s: 15, at, after: null })).toEqual([]);
    expect(leans({ fc: true, s: 15, at, after: 9 })).toEqual([]);
    expect(leans({ fc: true, s: 15, at: seq(15, 12, 2, 1), before: 9 })).toEqual([]);
  });
  it("RS9 端の外へ続く雨を「短い」と言わない（22 時から翌 4 時までの雨の、今日の分は 2 時間）", () => {
    expect(shape({ fc: true, s: 15, at: seq(22, 1, 1), after: 1 }).state).toBe("run");
    expect(shape({ fc: true, s: 15, at: seq(22, 1, 1), after: null }).state).toBe("run");
    expect(shape({ fc: true, s: 15, at: seq(22, 1, 1), after: 0.4 }).state).toBe("short");
  });
  it("RS10 1 時間でも欠けたら part：形も寄り方も言わない。雨の時間が 0 でも「雨なし」と言わない", () => {
    expect(shape({ fc: true, s: 12, at: { 15: null } })).toMatchObject({ state: "part", known: 11, wet: 0, runs: [], leans: {} });
    expect(say({ fc: true, s: 12, at: { 15: null } })).toBe("分かっている 11時間のうち、0.5mm 以上の雨の見込みは 0時間");
    for (const o of [{ quality: { rain: "insufficient" } }, { quality: { rain: "missing" } }, { raw: { rain: "1.0 #" } }, { rain: Number.NaN }, { rain: -1 }] as Over[])
      expect(shape({ at: seq(9, 1, 1, 1), over: (h) => (h === 11 ? o : {}) }).state).toBe("part");
  });
  it("RS11 過ぎた時間に残った予報と、まだ来ていない時間の観測は使わない", () => {
    const x = inputOf({ nowH: 12, at: seq(9, 1, 1, 1, 1, 1) });
    const swap = (h: number, type: "actual" | "forecast") => ({ ...x, rows: x.rows.map((r) => (r.n === h && r.date === DAY ? { ...r, type } : r)) });
    expect(rainShapeOf(x)).toMatchObject({ state: "run", by: "both" });
    expect(rainShapeOf(swap(12, "forecast"))).toMatchObject({ state: "part", known: 23 });
    expect(rainShapeOf(swap(13, "actual"))).toMatchObject({ state: "part", known: 23 });
  });
  it("RS12 予報の出どころが 2 つなら断る。雪・みぞれが降る時間があれば断る。1 時間も分からなければ断る", () => {
    const of = (c: Case) => rainShapeOf(inputOf(c));
    expect(of({ fc: true, s: 12, at: seq(13, 1, 1), over: (h) => (h === 14 ? { provider: "JMA" } : {}) })).toEqual({ kind: "none", why: "mixedForecast" });
    expect(of({ fc: true, s: 12, at: seq(13, 1, 1), over: (h) => (h === 14 ? { snow: 0.7 } : {}) })).toEqual({ kind: "none", why: "snow" });
    expect(of({ at: seq(13, 1, 1), over: (h) => (h === 14 ? { weather: "みぞれ" } : {}) })).toEqual({ kind: "none", why: "snow" });
    expect(of({ at: seq(13, 1, 1), over: (h) => (h === 14 ? { weather: "雨" } : {}) })).toMatchObject({ state: "short" });
    expect(rainShapeOf({ ...inputOf({ at: {} }), rows: [] })).toEqual({ kind: "none", why: "noValue" });
  });
  it("RS13 時刻は区間：n＝15 の行は 14〜15 時の雨。同じ時刻の行が 2 つ・日の行は投げる", () => {
    const x = inputOf({ at: {} });
    const rows = x.rows.map((r) => (r.n === 15 && r.date === DAY ? { ...r, rain: 2 } : r));
    expect(rainShapeOf({ ...x, rows })).toMatchObject({ runs: [{ s: 14, e: 15 }] });
    expect(() => rainShapeOf({ ...x, rows: [...x.rows, x.rows[3]!] })).toThrow("2 つある");
    expect(() => rainShapeOf({ ...x, rows: [{ ...x.rows[3]!, n: 0 }] })).toThrow("時別の行ではない");
  });
  it("RS14 0.1mm 刻みの足し算の誤差で、線をまたがない（7.0 ÷ 10.0 は 7 割以上）", () => {
    // 2.1 + 2.9 + 2.0 = 7.0、全体 10.0（ほかは 1.0 が 3 時間）
    expect(leans({ fc: true, s: 6, at: seq(9, 1, 1, 2.1, 3.0, 1.9, 1) })).toContain("burst");
    expect(shape({ fc: true, s: 6, at: seq(9, 0.1, 0.2, 0.2) }).state).toBe("weak");
  });
  it("RS15 「時々」「一時」とは言わない。予報を含む言葉は必ず「見込み」、観測の言葉には入れない", () => {
    for (const r of [...RAIN_SHAPE_WORDS, ...RAIN_LEAN_WORDS])
      for (const [k, t] of Object.entries(r.forms)) {
        expect(t).not.toMatch(/時々|一時雨/);
        if (k === "forecast" || k.startsWith("outlook")) expect(`${r.id} ${k} ${t}`).toContain("見込み");
        else expect(t).not.toContain("見込み");
      }
  });
});

describe("雨の降り方：どの並びでも", () => {
  // 0（なし）・0.3（基準未満）・1（弱い雨）・4・8 の 6 時間の並び全部（5^6 = 15625）× 予報
  const LEVELS = [0, 0.3, 1, 4, 8];
  const every = (f: (vs: number[]) => void) => {
    for (let k = 0; k < LEVELS.length ** 6; k++) f(Array.from({ length: 6 }, (_, i) => LEVELS[Math.floor(k / LEVELS.length ** i) % LEVELS.length]!));
  };
  const of = (vs: readonly V[], before: V = 0, after: V = 0) => shape({ fc: true, s: 10, e: 10 + vs.length, at: seq(10, ...vs), before, after });

  it("RS16 形の言葉はちょうど 1 つ成り立つ。寄り方の区間は、並びを直に数えた条件と合う", () => {
    const bad: string[] = [];
    const seen = new Set<string>();
    every((vs) => {
      const r = of(vs);
      const hit = RAIN_SHAPE_WORDS.filter((w) => judgeWord(w, r, { baseDate: DAY }).verdict === "satisfied");
      if (hit.length !== 1) bad.push(`${vs}：${hit.map((w) => w.id)}`);
      hit.forEach((w) => seen.add(w.id));
      const top = Math.max(...vs);
      const inside = (k: keyof typeof r.leans) => vs.map((_, i) => r.leans[k]!.spans.some((s) => i + 10 >= s.s && i + 10 < s.e));
      const out = (k: keyof typeof r.leans) => vs.filter((_, i) => !inside(k)[i]);
      const ins = (k: keyof typeof r.leans) => vs.filter((_, i) => inside(k)[i]);
      if (Object.keys(r.leans).length && top < 3 && !r.leans.even) bad.push(`${vs}：弱い雨`);
      if (r.leans.even && Object.keys(r.leans).length > 1) bad.push(`${vs}：同じ強さと両立`);
      if (r.leans.hour && !(ins("hour")[0] === top && ins("hour").length === 1 && out("hour").every((v) => v * 2 <= top))) bad.push(`${vs}：1時間`);
      if (r.leans.burst && !(ins("burst").length <= 3 && ins("burst").reduce((a, v) => a + v, 0) >= vs.reduce((a, v) => a + v, 0) * 0.7 - 1e-9 && out("burst").every((v) => v * 2 <= top))) bad.push(`${vs}：3時間`);
      for (const k of ["peak", "twoPeaks"] as const) if (r.leans[k] && !(ins(k).includes(top) && out(k).every((v) => v < top * 0.7))) bad.push(`${vs}：${k}`);
      for (const k of ["rise", "fall"] as const) if (r.leans[k] && !ins(k).every((v) => v === top)) bad.push(`${vs}：${k}`);
    });
    expect(bad.slice(0, 5)).toEqual([]);
    expect(seen.size).toBeGreaterThan(5);
  });

  it("RS17 並びを逆にすると、形は同じで、強まると弱まるが入れ替わる", () => {
    const bad: string[] = [];
    every((vs) => {
      const a = of(vs);
      const b = of([...vs].reverse());
      const flip = (k: string) => (k === "rise" ? "fall" : k === "fall" ? "rise" : k);
      if (a.state !== b.state || Object.keys(a.leans).map(flip).sort().join() !== Object.keys(b.leans).sort().join()) bad.push(vs.join());
    });
    expect(bad.slice(0, 5)).toEqual([]);
  });

  const vals = fc.array(fc.integer({ min: 0, max: 60 }).map((x) => (x < 25 ? 0 : (x - 24) / 2)), { minLength: 24, maxLength: 24 });
  it("RS18 研究の型（patterns.ts）と食い違わない：線の値が同じで、答えも合う", () => {
    const def = (id: string) => PATTERNS.find((p) => p.id === id)!;
    const cond = (id: string, f: string) => def(id).all.find((c) => c.feature === f)!.value;
    expect(def("rain.intermittent").features).toMatchObject({ at: 0.5, gap: RAIN_SHAPE.gapH });
    expect(cond("rain.steady", "longest")).toBe(RAIN_SHAPE.longH);
    expect(def("rain.burst").features.win).toBe(RAIN_SHAPE.burstH);
    expect([cond("rain.burst", "hitH"), cond("rain.burst", "concentration")]).toEqual([RAIN_SHAPE.burstWetH, RAIN_SHAPE.burstShare]);
    fc.assert(
      fc.property(vals, (vs) => {
        const x = inputOf({ at: seq(0, ...vs) });
        const r = rainShapeOf(x) as RainShape;
        const s = seriesOfHours("hour.rain", [{ date: DAY, rows: x.rows.filter((q) => q.date === DAY) }], { from: `${DAY}T00:00`, to: `${addDays(DAY, 1)}T00:00` });
        const st = Object.fromEntries(patternsOf(s).map((p) => [p.pattern.split("@")[0], p.state === "match"]));
        expect(r.runs.some((q) => q.e - q.s >= 6)).toBe(st["rain.steady"]);
        expect(r.runs.slice(1).some((q, i) => q.s - r.runs[i]!.e >= 3)).toBe(st["rain.intermittent"]);
        if (r.leans.burst) expect(st["rain.burst"]).toBe(true);
      }),
      { numRuns: 500 },
    );
  });
  it("RS19 どの 1 時間を欠けさせても、形も寄り方も言わない", () => {
    fc.assert(
      fc.property(vals, fc.integer({ min: 0, max: 23 }), (vs, i) => {
        const r = shape({ at: seq(0, ...vs.map((v, k) => (k === i ? null : v))) });
        expect([r.state, r.runs.length, Object.keys(r.leans).length]).toEqual(["part", 0, 0]);
      }),
      { numRuns: 200 },
    );
  });
});

describe("雨の降り方：言葉の台帳", () => {
  it("RS20 id は 1 つずつ・縮退の並びが正しい・寄り方の順が台帳と同じ・基準日が違えば言わない", () => {
    expect(RAIN_SHAPE_BY_ID.size).toBe(RAIN_SHAPE_WORDS.length);
    expect(fallbackErrors(RAIN_SHAPE_WORDS)).toEqual([]);
    expect(fallbackErrors(RAIN_LEAN_WORDS)).toEqual([]);
    expect(RAIN_LEAN_BY_ID.size).toBe(RAIN_LEAN_WORDS.length);
    expect(RAIN_LEAN_ORDER).toEqual(RAIN_LEANS.map((k) => `rain.lean.${k}`));
    expect(rainShapeWords(shape({ at: seq(15, 1, 2) }), { baseDate: addDays(DAY, 1) })).toEqual([]);
  });
});
