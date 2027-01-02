// 空の読みもの「立夏」（第 4 話）の文の事実を、計算と平年値で照らす（risshun-facts・shunbun-facts と同じ考え）。
// 文の言葉（「二、三日あと」「七度ほど」「ひと月半ほど」など）が指す範囲をここに置き、全部の地点・2025〜2027 年で成り立つことを見る。
import { solarTermOf } from "../../shared/solarTerms";
import { AstroTime, SearchMoonPhase } from "astronomy-engine";
import { describe, expect, it } from "vitest";
import stationList from "../../shared/stations.json";
import { solarTimes, stationLatLon } from "../../shared/sunTimes";
import { sekkiAskOf } from "../../src/koyomi/koyomiAsk";
import { termsOfYear } from "../../src/koyomi/koyomiNow";
import { addDays } from "../../src/reading/playFigs";
import { RIKKA, RIKKA_DAYS as D } from "../../src/reading/rikka";
import { noonHeight, sizeWords } from "../../src/reading/figWords";
import { AT, compareWords, heatYear, insideWords, lightYear, rikkaTables, SPAN, windowWords, WINDOW_COUNT, YEAR_DAYS } from "../../src/reading/rikkaFigs";
import { RIKKA_READING } from "../../src/reading/RikkaSheet";
import { RISSHUN_NORMALS } from "../../src/reading/risshunNormals";
import { refsOf, sentencesOf } from "../../src/reading/toji";
import { YEAR_NORMALS } from "../../src/reading/yearNormals";
import SUN from "./rikka-sun.json";

type At = { lat: number; lon: number };
const YEARS = [2025, 2026, 2027];
const termOf = (y: number, ja: string) => termsOfYear(y)!.find((t) => t.ja === ja)!;
const all = (stationList as { blockNo: string; name: string }[]).map((s) => ({ name: s.name, at: stationLatLon(s.blockNo)! }));
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const text = (id: string) => sentencesOf(RIKKA).find((x) => x.id === id)!.text.replace(/[\s\u200b]/g, "");
const KAN = "〇一二三四五六七八九十";

/** 1 地点 1 年ぶん。昼の長さは 1/1 から、次の年の 3/30 まで。 */
interface Case { name: string; at: At; y: number; len: number[]; i: (ja: string) => number; start: number; sums: number[] }
const cases: Case[] = all.flatMap(({ name, at }) => YEARS.map((y) => {
  const len = Array.from({ length: YEAR_DAYS + SPAN - 1 }, (_, k) => {
    const { rise, set } = solarTimes(addDays(`${y}-01-01`, k), at.lat, at.lon);
    return set - rise;
  });
  const pre = len.reduce((p, x) => [...p, p.at(-1)! + x], [0]);
  const sums = Array.from({ length: YEAR_DAYS }, (_, k) => pre[k + SPAN]! - pre[k]!);
  return { name, at, y, len, sums, start: sums.indexOf(Math.max(...sums)), i: (ja) => days(`${y}-01-01`, termOf(y, ja).date) };
}));
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const noon = (c: Case, ja: string) => noonHeight(termOf(c.y, ja).date, c.at);
const shadow = (deg: number) => 1 / Math.tan((deg * Math.PI) / 180);

const heat = YEAR_NORMALS.map((n) => ({ ...n, ...heatYear(n.t) }));
const day = (md: string) => days("2027-01-01", `2027-${md}`);

/** 空の計算の判定（全部の地点・3 年）。名前は文の支えの id と同じ */
const SKY: Record<string, (c: Case) => boolean> = {
  // 一年でいちばん長い昼は、夏至の日から 1 日以内。冬至から夏至まで延び、夏至から冬至まで縮む（折り返しの前後 2 日は除く）
  solstice_turn: (c) => {
    const [g, w] = [c.i("夏至"), c.i("冬至")];
    const up = c.len.slice(0, g - 1).every((x, k) => c.len[k + 1]! > x);
    const down = c.len.slice(g + 2, w - 2).every((x, k) => c.len[g + 3 + k]! < x);
    return Math.abs(c.len.indexOf(Math.max(...c.len)) - g) <= 1 && up && down;
  },
  two_thirds: (c) => {
    const [s, a, g] = ["春分", "立夏", "夏至"].map((t) => c.len[c.i(t)]!) as [number, number, number];
    return (a - s) / (g - s) >= 0.65 && (a - s) / (g - s) <= 0.68;
  },
  ninety_span: (c) => [2, 3].includes(c.start - c.i("立夏")) && [2, 3].includes(c.i("立秋") - (c.start + SPAN - 1)),
  ninety_middle: (c) => Math.abs(c.start + (SPAN - 1) / 2 - c.i("夏至")) <= 0.5,
  same_length: (c) => Math.abs(c.len[c.i("立夏")]! - c.len[c.i("立秋")]!) <= 2.1,
  noon_same: (c) => {
    const [a, g, q] = [noon(c, "立夏"), noon(c, "夏至"), noon(c, "立秋")];
    return Math.abs(a - q) <= 0.25 && [g - a, g - q].every((x) => x > 6.95 && x < 7.25);
  },
  // 高さ 1 の物の影の長さの差
  shadow_same: (c) => Math.abs(shadow(noon(c, "立夏")) - shadow(noon(c, "立秋"))) <= 0.0055,
  summer_holds: (c) => c.start >= c.i("立夏") && c.start + SPAN - 1 < c.i("立秋") && c.len.slice(c.start, c.start + SPAN).every((x) => x > c.len[c.i("立夏")]!),
  // 暦の四つの季節の昼の平均。次に長い季節より 79 分より長い
  summer_longest: (c) => {
    const at = (a: string, b: string, next = 0) => mean(c.len.slice(c.i(a), next ? next : c.i(b)));
    const winter = mean([...c.len.slice(c.i("立冬"), YEAR_DAYS), ...c.len.slice(0, c.i("立春"))]);
    return at("立夏", "立秋") - Math.max(at("立春", "立夏"), at("立秋", "立冬"), winter) > 79;
  },
  // 八十八夜（立春を 1 日目として 88 日目）は立夏の 3〜4 日前
  before_rikka: (c) => [3, 4].includes(c.i("立夏") - (c.i("立春") + 87)),
};
/** 平年値の判定（7 つの町）。同じ合計の九十日は、どれでも成り立つこと */
const HEAT: Record<string, (h: (typeof heat)[number]) => boolean> = {
  hot_ninety: (h) => h.best.every((b) => b >= day("06-16") && b <= day("06-30") && b + SPAN - 1 >= day("09-14") && b + SPAN - 1 <= day("09-30")),
  hot_later: (h) => h.best.every((b) => b - day("05-08") >= 40 && b - day("05-08") <= 51),
  warmer_risshu: (h) => [[0, 0], [1, 1]].every(([a, b]) => h.t[AT.risshu - b!]! > h.t[AT.rikka - a!]!) && (!["東京", "大阪"].includes(h.town) || Math.abs(h.t[AT.risshu]! - h.t[AT.rikka]! - 100) <= 6),
  hot_from_solstice: (h) => h.best.every((b) => b - AT.geshi >= -4 && b - AT.geshi <= 7),
  // 立秋は、暑い九十日の 41〜53 日目
  hot_half: (h) => h.best.every((b) => [0, 1].every((k) => AT.risshu - k - b + 1 >= 41 && AT.risshu - k - b + 1 <= 53)),
  tango_warmer: (h) => {
    const sun = (SUN.sun as Record<string, Record<string, number[]>>)[h.town];
    if (!sun) return true;
    const t = mean(h.t.slice(day("06-05"), day("06-15"))) - mean(h.t.slice(day("05-01"), day("05-11")));
    const s = mean(sun["05-01"]!) - mean(sun["06-05"]!);
    return Math.round(t / 10) === 4 && s / 10 > 1 && s / 10 <= 1.55;
  },
};

describe("立夏の読みもの：空の計算", () => {
  it("くらべる日と本文の日時は、アプリの暦要項の写しと同じ", () => {
    expect([termOf(2027, "立夏").date, termOf(2027, "夏至").date, termOf(2027, "立秋").date]).toEqual([D.rikka, D.geshi, D.risshu]);
    const t = termOf(2027, "立夏");
    const n = [t.date.slice(5, 7), t.date.slice(8, 10), t.at.slice(0, 2), t.at.slice(3, 5)].map(Number);
    expect(text("ko-2")).toContain(`2027年の立夏は、${n[0]}月${n[1]}日の${n[2]}時${n[3]}分`);
    const h88 = addDays(termOf(2027, "立春").date, 87);
    // 年を言わない文：暦要項のある年と、計算で先の年（2024〜2035 年）の全部で合う
    const span = Array.from({ length: 12 }, (_, i) => 2024 + i).map((y) => ({ h88: addDays(solarTermOf(y, "risshun")!.date!, 87), rikka: solarTermOf(y, "rikka")!.date! }));
    const before = [...new Set(span.map((x) => days(x.h88, x.rikka)))].sort();
    expect(text("bu-3")).toBe(`五月の初めで、立夏の${before.map((n) => `${KAN[n]}日`).join("か")}前にあたります。`);
    expect(span.every((x) => /-05-0[1-3]$/.test(x.h88))).toBe(true);
    expect([...new Set(span.map((x) => days(`${x.rikka.slice(0, 4)}-05-05`, x.rikka)))].sort()).toEqual([0, 1]);
    expect(text("no-04")).toContain(`2027年は${days(D.rikka, D.risshu)}日`);
    expect(text("ku-10")).toContain("五月五日は、立夏の日か、その前の日です");
  });
  it("昔の暦の日付：朔から数えた四月一日と五月五日（2027 年。夏至をふくむ月が五月）", () => {
    const newMoon = (from: string) => new Date(SearchMoonPhase(0, new AstroTime(new Date(`${from}T00:00:00+09:00`)), 40)!.date.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
    const [april, may] = [newMoon("2027-04-25"), newMoon("2027-05-20")];
    expect(may < D.geshi && newMoon(addDays(may, 5)) > D.geshi).toBe(true);
    const say = (d: string) => `${Number(d.slice(5, 7))}月${Number(d.slice(8))}日`;
    const tango = say(addDays(may, 4));
    expect(text("ku-7")).toContain(`2027年なら、${tango}にあたります`);
    expect(april).toBe(D.rikka);
    expect(text("no-07")).toContain(`昔の暦の四月一日が${say(april)}（立夏と同じ日）、五月五日が${tango}です`);
    expect(text("ku-9")).toContain("六月九日をはさむ十日ほど"); // 6/5〜14
  });
  it("全部の地点・2025〜2027 年：計算の文の判定", () => {
    expect(text("no-01")).toContain(`${all.length}地点の2025〜2027年`);
    expect(cases.flatMap((c) => Object.entries(SKY).flatMap(([id, ok]) => (ok(c) ? [] : [`${id} ${c.name} ${c.y}`])))).toEqual([]);
  });
  it("「二、三日」は、どちらの日も起きる。日の言葉と数は本文と問いで同じ", () => {
    const from = new Set(cases.map((c) => c.start - c.i("立夏")));
    const to = new Set(cases.map((c) => c.i("立秋") - (c.start + SPAN - 1)));
    expect([[...from].sort(), [...to].sort()]).toEqual([[2, 3], [2, 3]]);
    expect(text("sc-3")).toBe("始まりは、立夏の二、三日あと。終わりは、立秋の二、三日前です。");
    expect(RIKKA.questions[0]!.a).toContain("立夏の二、三日あとに始まり、立秋の二、三日前に終わります");
    expect(text("sc-2")).toContain("三分の二ほど");
    expect(text("sc-7")).toContain("七度ほど低い");
    expect(text("no-02")).toContain(`立夏と立秋の昼の差は、${Math.round(Math.max(...cases.map((c) => Math.abs(c.len[c.i("立夏")]! - c.len[c.i("立秋")]!))))}分ほどまで`);
  });
  it("計算の文の判定は、どれも試験にある。試験の判定は、どれも本文で使う", () => {
    const used = new Set(sentencesOf(RIKKA).flatMap((x) => (x.support ?? []).flatMap((u) => (u.type === "計算" ? [u.id] : []))));
    expect([...used].sort()).toEqual([...Object.keys(SKY), ...Object.keys(HEAT)].sort());
  });
});

describe("立夏の読みもの：平年値", () => {
  it("7 つの町の 365 日がそろい、立春の図の写しと同じ値", () => {
    expect(new Set(YEAR_NORMALS.map((x) => x.town)).size).toBe(7);
    for (const n of YEAR_NORMALS) {
      expect((stationList as { blockNo: string; name: string }[]).find((x) => x.blockNo === n.blockNo)!.name).toBe(n.town);
      expect([n.t.length, n.t.every(Number.isInteger)]).toEqual([YEAR_DAYS, true]);
      const winter = RISSHUN_NORMALS.find((x) => x.town === n.town)!.t;
      expect(winter, n.town).toEqual([...n.t.slice(day("11-01")), ...n.t.slice(0, day("06-01"))]);
    }
  });
  it("7 つの町：平年値の文の判定", () => {
    expect(heat.flatMap((h) => Object.entries(HEAT).flatMap(([id, ok]) => (ok(h) ? [] : [`${id} ${h.town}`])))).toEqual([]);
    expect(text("ki-3")).toContain("東京や大阪では、十度ほど");
    expect(text("ki-3")).toContain("七つの町のどこでも立秋のほうが高く");
    expect(text("ki-5")).toContain("昼の長い九十日がまん中まで来たころ、暑さの九十日が始まります");
    expect(text("ki-6")).toContain("暑さの九十日は、まだ半ばです");
    expect(text("no-05")).toContain(`${heat.filter((h) => h.best.length > 1).map((h) => h.town).join("と")}は、合計の同じ九十日が二つあり`);
    expect(text("ku-9")).toContain(`${Object.keys(SUN.sun).join("や").replace("や高知", "、高知")}では`);
    expect(text("ku-9")).toMatch(/四度ほど高く、日の照る時間は、一日に一時間から一時間半ほど短く/);
    const [q1, q2] = [text("ki-1"), RIKKA.questions[1]!.a];
    expect([q1.includes("六月の半ばすぎから下旬、終わりは九月の半ばから下旬"), q2.includes("六月の半ばすぎから下旬"), text("ki-2").includes("ひと月半ほどあと")]).toEqual([true, true, true]);
    expect(Object.keys(SUN.sun)).toEqual(["東京", "大阪", "高知"]);
  });
  it("補足の表は、原稿の表と同じ。同じ合計の期間がある町も同じ", () => {
    const t = rikkaTables();
    expect(t.heat).toEqual([
      ["網走", "8.1℃", "19.9℃", "6/27〜9/24", "10/31"],
      ["札幌", "11.3℃", "22.9℃", "6/22〜9/19", "10/20"],
      ["東京", "17.6℃", "27.3℃", "6/22〜9/19", "10/18"],
      ["大阪", "18.9℃", "29.4℃", "6/23〜9/20", "10/19"],
      ["高知", "19.0℃", "28.2℃", "6/24〜9/21", "10/21"],
      ["那覇", "23.5℃", "29.0℃", "6/21〜9/18", "11/6"],
      ["石垣島", "25.2℃", "29.5℃", "6/17〜9/14", "10/24"],
    ]);
    expect(t.ties).toEqual(["網走は 6/28〜9/25", "高知は 6/25〜9/22"]);
    expect(t.noon).toEqual([
      ["網走", "62.4度", "69.4度", "62.2度"],
      ["札幌", "63.4度", "70.4度", "63.2度"],
      ["東京", "70.8度", "77.7度", "70.5度"],
      ["大阪", "71.8度", "78.8度", "71.5度"],
      ["高知", "72.9度", "79.9度", "72.7度"],
      ["那覇", "80.2度", "87.2度", "80.0度"],
      ["石垣島", "82.1度", "89.1度", "81.9度"],
    ]);
  });
  it("戻る日のあと、次の年の立夏の日まで、立夏の値を上回らない（表の下の注）", () => {
    for (const h of heat) {
      const rest = [...h.t.slice(h.back), ...h.t.slice(0, AT.rikka + 1)];
      expect(Math.max(...rest), h.town).toBeLessThanOrEqual(h.t[AT.rikka]!);
      expect(h.t[AT.rikka + 1]!, h.town).toBeGreaterThan(h.t[AT.rikka]!);
    }
  });
});

describe("立夏の読みもの：図", () => {
  const kochi = lightYear(stationLatLon("47893")!);
  it("図の九十日は、7 つの町とも 5/8〜8/5 で 1 つだけ。アプリの「今日の問い」の九十日とも同じ", () => {
    for (const n of YEAR_NORMALS) {
      const at = stationLatLon(n.blockNo)!;
      const { len, best } = lightYear(at);
      expect([len.length, best]).toEqual([YEAR_DAYS + SPAN - 1, [day("05-08")]]);
      expect(sekkiAskOf(D.rikka, at)!.span).toEqual(["2027-05-08", "2027-08-05"]);
    }
  });
  it("図 1：答えの所だけ「ここが」と言い、前後 10 日は合計の差、ほかは何も言わない。はじめの窓は答えを言わない", () => {
    const w = Array.from({ length: WINDOW_COUNT }, (_, i) => windowWords(kochi, i));
    const b = day("05-08");
    expect(w.flatMap((x, i) => (x.startsWith("ここが") ? [i] : []))).toEqual([b]);
    expect(w.flatMap((x, i) => (x ? [i] : []))).toEqual(Array.from({ length: 21 }, (_, k) => b - 10 + k));
    expect(w[b - 1]).toBe("いちばん長い所より、合計で1分54秒短い");
    expect(w.filter((x) => x.includes("合計で0秒"))).toEqual([]);
    expect(sizeWords(0.001)).toBe("0秒"); // 0 秒に丸まる差が、上の言葉になること
    expect(addDays("2027-01-01", WINDOW_COUNT - 1)).toBe("2027-10-03");
  });
  it("図 2：立夏と立秋のちがいは、丸める前どうしの差。どちらの九十日の中かの言葉", () => {
    expect(compareWords(kochi.len, YEAR_NORMALS.find((x) => x.town === "高知")!.t)).toEqual([
      ["立夏（5/6）", "13時間39分", "19.0℃"],
      ["立秋（8/8）", "13時間37分", "28.2℃"],
      ["ちがい", "立夏が1分23秒長い", "立秋が9.2℃高い"],
    ]);
    const [l, h] = [day("05-08"), day("06-24")];
    expect(["05-07", "05-08", "06-23", "06-24", "08-05", "08-06", "09-21", "09-22"].map((d) => insideWords(day(d), l, h))).toEqual(["なし", "昼", "昼", "昼と暑さ", "昼と暑さ", "暑さ", "暑さ", "なし"]);
  });
});

describe("立夏の読みもの：台帳と画面", () => {
  it("文の番号は重ならず、資料は全部どこかで使い、問いの答えは本文にある", () => {
    const ids = sentencesOf(RIKKA).map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...new Set(sentencesOf(RIKKA).flatMap((s) => refsOf(s)))].sort()).toEqual(RIKKA.sources.map((s) => s.id).sort());
    expect(RIKKA.questions.flatMap((q) => q.answers).filter((x) => !ids.includes(x))).toEqual([]);
  });
  it("記事が指す図と絵は、どれもシートにある。補足が「表」と言うので、表もある", () => {
    const blocks = RIKKA.sections.flatMap((x) => x.blocks);
    expect(blocks.flatMap((x) => (x.k === "fig" ? [x.fig] : [])).sort()).toEqual(Object.keys(RIKKA_READING.figs).sort());
    expect(blocks.flatMap((x) => (x.k === "art" ? [x.art] : [])).filter((f) => !RIKKA_READING.art[f])).toEqual([]);
    expect([text("no-05").includes("表にのせました"), !!RIKKA_READING.tables]).toEqual([true, true]);
  });
  it("一年のいつでも開けるので「今日・明日・昨日」を言わない。補足は 800 字まで", () => {
    const words = [...sentencesOf(RIKKA).map((s) => s.text), ...RIKKA.questions.flatMap((q) => [q.q, q.a])];
    expect(words.filter((t) => /今日|明日|昨日|きょう|あした|きのう/.test(t))).toEqual([]);
    expect(RIKKA.notes.reduce((n, x) => n + x.text.length, 0)).toBeLessThanOrEqual(800);
  });
});
