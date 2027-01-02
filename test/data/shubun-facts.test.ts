// 空の読みもの「秋分」（第 7 話、下書き）の文の事実を、計算と平年値で照らす（risshu-facts ほかと同じ考え）。
// 文の言葉（「十五分ほど」「七分あまり」「六度から十六度ほど」など）が指す範囲をここに置き、全地点・2025〜2027 年で成り立つことを見る。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SOLAR_TERMS } from "../../shared/solarTerms";
import stationList from "../../shared/stations.json";
import { solarAzimuth, solarNoon, solarTimes, stationLatLon } from "../../shared/sunTimes";
import { termsOfYear } from "../../src/koyomi/koyomiNow";
import { clockWords, shiftWords } from "../../src/reading/figWords";
import { addDays } from "../../src/reading/playFigs";
import { SHUBUN, SHUBUN_DAYS as D } from "../../src/reading/shubun";
import { noonParts } from "../../src/reading/noonParts";
import { bandSeries, BandShiftFig, lengthWords, noonSeries, NOON_MARKS, NoonYearFig, offWords, shubunTable, WINDOW_MIN } from "../../src/reading/shubunFigs";
import { SHUBUN_READING } from "../../src/reading/ShubunSheet";
import { refsOf, sentencesOf } from "../../src/reading/toji";
import { YEAR_NORMALS } from "../../src/reading/yearNormals";

type At = { lat: number; lon: number };
const YEARS = [2025, 2026, 2027];
const termOf = (y: number, ja: string) => termsOfYear(y)!.find((t) => t.ja === ja)!;
const all = (stationList as { blockNo: string }[]).map((s) => stationLatLon(s.blockNo)!);
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const text = (id: string) => sentencesOf(SHUBUN).find((x) => x.id === id)!.text.replace(/[\s\u200b]/g, "");
const within = (x: number, a: number, b: number) => x >= a && x <= b;
const run = (from: string, to: string) => Array.from({ length: days(from, to) + 1 }, (_, k) => addDays(from, k));
const sun = (date: string, at: At) => { const { rise, set } = solarTimes(date, at.lat, at.lon); return { rise, set, noon: solarNoon(date, at.lon), len: set - rise }; };
const terms = (y: number) => ({ y, s: termOf(y, "春分").date, g: termOf(y, "夏至").date, f: termOf(y, "秋分").date });
type Terms = ReturnType<typeof terms>;
const everywhere = (f: (t: Terms, at: At) => boolean) => (y: number) => all.every((at) => f(terms(y), at));
/** 春分 − 秋分（分）。 */
const gap = (k: "rise" | "set" | "noon" | "len") => (t: Terms, at: At) => sun(t.s, at)[k] - sun(t.f, at)[k];
/** その日から次の日まで（秒）。 */
const step = (k: "set" | "noon" | "len", date: string, at: At) => (sun(addDays(date, 1), at)[k] - sun(date, at)[k]) * 60;
const westOff = (date: string, at: At) => solarAzimuth(date, sun(date, at).set, at.lat, at.lon);
/** 一年の毎日の真昼（東経 135 度、12 時からの分）。ほかの経度は、全体が同じだけずれる。 */
const noons = (y: number) => run(`${y}-01-01`, `${y}-12-31`).map((date) => ({ date, v: solarNoon(date, 135) - 720, ...noonParts(date) }));
const top = <X,>(xs: X[], f: (x: X) => number) => xs.reduce((a, b) => (f(b) > f(a) ? b : a));
const moment = (y: number, ja: string) => { const t = termOf(y, ja); return Date.parse(`${t.date}T${t.at}:00+09:00`) / 86400000; };
const speedStep = (date: string) => noonParts(addDays(date, 1)).speed - noonParts(date).speed;
/** 日の入りが一年でいちばん速く早まる日の、秋分との差（日）。1 月 1 日から 12 月 31 日までの全部から探す。 */
const fastest = (y: number, at: At) => {
  const list = run(`${y}-01-01`, `${y + 1}-01-01`), sets = list.map((d) => solarTimes(d, at.lat, at.lon).set);
  return days(terms(y).f, list[top(sets.slice(1).map((v, k) => [k, sets[k]! - v] as const), (x) => x[1])[0]]!);
};

/** 計算の文の判定（年ごと）。名前は文の支えの id と同じ。 */
const SKY: Record<string, (y: number) => boolean> = {
  due_west: everywhere((t, at) => [t.s, t.f].every((d) => within(westOff(d, at), 269, 271.5)) && Math.abs(westOff(t.s, at) - westOff(t.f, at)) <= 0.4),
  same_length: everywhere((t, at) => Math.abs(gap("len")(t, at)) < 1.5),
  set_fifteen: everywhere((t, at) => within(gap("set")(t, at), 15, 16)),
  rise_fifteen: everywhere((t, at) => within(gap("rise")(t, at), 14.5, 16.5)),
  noon_fifteen: everywhere((t, at) => within(gap("noon")(t, at), 14.5, 15.5)),
  band_fifteen: everywhere((t, at) => (["rise", "noon", "set"] as const).every((k) => within(gap(k)(t, at), 14.5, 16.5))),
  longer_shorter: everywhere((t, at) => run(t.s, addDays(t.g, -2)).every((d) => step("len", d, at) > 0) && run(addDays(t.g, 1), t.f).every((d) => step("len", d, at) < 0)),
  // 速さの分は、冬（近い所）では遅らせるほうへ、夏（遠い所）では早めるほうへ動く
  speed_push: (y) => run(`${y}-01-01`, `${y}-02-28`).every((d) => speedStep(d) > 0) && run(`${y}-06-01`, `${y}-08-31`).every((d) => speedStep(d) < 0),
  // 春分・秋分で 7 分あまり。積もる向きが変わるのは、4 月のはじめと 10 月のはじめ＝半年ずつ
  seven_late_early: (y) => {
    const t = terms(y), n = noons(y), late = top(n, (x) => x.speed).date, early = top(n, (x) => -x.speed).date;
    return within(noonParts(t.s).speed, 7.1, 7.7) && within(-noonParts(t.f).speed, 7.1, 7.7) && within(solarNoon(t.s, 135) - 720, 7.1, 7.7) && within(720 - solarNoon(t.f, 135), 7.1, 7.7) && within(days(late, early), 175, 192);
  },
  two_parts: (y) => noons(y).every((x) => Math.abs(x.v - x.speed - x.tilt) * 60 <= 3),
  tilt_gone: (y) => { const t = terms(y); return [t.s, t.f].every((d) => Math.abs(noonParts(d).tilt) < 0.3) && Math.max(...noons(y).map((x) => Math.abs(x.tilt))) > 9; },
  split_fifteen: (y) => { const t = terms(y); return within(noonParts(t.s).speed - noonParts(t.f).speed, 14.5, 15.5); },
  // 瞬間から瞬間まで：186.4 日と 178.8 日、差は 7 日あまり
  days_between: (y) => { const a = moment(y, "秋分") - moment(y, "春分"), b = moment(y, "春分") + 365.2422 - moment(y, "秋分"); return Math.round(a) === 186 && Math.round(b) === 179 && within(a - b, 7, 8); },
  set_step: everywhere((t, at) => within(-step("set", t.f, at), 60, 120)),
  fastest_before: everywhere((t, at) => within(-fastest(t.y, at), 3, 5)),
  shrink_and_early: everywhere((t, at) => step("len", t.f, at) < 0 && step("noon", t.f, at) < 0),
  spring_slower: everywhere((t, at) => step("set", t.s, at) > 0 && step("set", t.s, at) < -step("set", t.f, at)),
  until_november: (y) => { const t = terms(y), last = top(noons(y), (x) => -x.v).date; return within(days(`${y}-11-01`, last), 0, 5) && run(t.f, addDays(last, -1)).every((d) => solarNoon(addDays(d, 1), 135) < solarNoon(d, 135)); },
};
const day = (md: string) => days("2027-01-01", `2027-${md}`);
const at = (date: string) => day(date.slice(5));
const warm = YEAR_NORMALS.map(({ town, t }) => ({ town, spring: t[at(D.shunbun)]!, fall: t[at(D.shubun)]!, t }));
/** 平年値の判定。 */
const HEAT: Record<string, () => boolean> = {
  warmer_autumn: () => { const g = warm.map((x) => x.fall - x.spring); return Math.round(Math.min(...g) / 10) === 6 && Math.round(Math.max(...g) / 10) === 16; },
  // 秋分の日の値に、春からはじめて届く日は 6 月。春分の日の値まで、秋からはじめて下がる日は 11 月の末から 12 月の初め
  warm_like: () => warm.every(({ t, spring, fall }) => {
    const up = t.findIndex((v, k) => k > day("02-15") && v >= fall), down = t.findIndex((v, k) => k > day("09-23") && v <= spring);
    return within(up, day("06-01"), day("06-30")) && within(down, day("11-26"), day("12-10"));
  }),
};

const num = (s: string, k: string) => Number(new RegExp(` ${k}="([-0-9.]+)"`).exec(s)![1]);
const tags = (svg: string, cls: string, el: string) => [...svg.matchAll(new RegExp(`<${el} class="${cls}"[^>]*>`, "g"))].map((m) => m[0]);

describe("秋分の読みもの：空の計算", () => {
  it("くらべる日と本文の日時は、アプリの暦要項の写しと同じ", () => {
    expect(["春分", "夏至", "秋分", "冬至"].map((ja) => termOf(2027, ja).date)).toEqual([D.shunbun, D.geshi, D.shubun, D.toji]);
    const t = termOf(2027, "秋分");
    const n = [t.date.slice(5, 7), t.date.slice(8, 10), t.at.slice(0, 2), t.at.slice(3, 5)].map(Number);
    expect(text("ko-3")).toBe(`2027年の秋分は、${n[0]}月${n[1]}日の${n[2]}時${n[3]}分（日本時間）です。`);
    const lon = (ja: string) => SOLAR_TERMS.find((x) => x.ja === ja)!.lon;
    expect(lon("秋分") - lon("春分")).toBe(180); // ko-1「ちょうど反対側」
    expect(days("2027-09-15", D.shubun)).toBe(8); // ju-4
    expect(text("ju-4")).toBe("二〇二七年は九月十五日。秋分の八日前です。");
    expect(text("no-06")).toContain("3月21日と9月23日");
    const list = termsOfYear(2027)!.map((x) => x.ja);
    expect(text("ku-x4")).toBe(`次の節気は、${list[list.indexOf("秋分") + 1]}です。`);
  });
  it("2025〜2027 年：計算の文の判定", () => {
    expect(text("no-01")).toContain(`${all.length}地点の2025〜2027年`);
    expect(YEARS.flatMap((y) => Object.entries(SKY).flatMap(([id, ok]) => (ok(y) ? [] : [`${id} ${y}`])))).toEqual([]);
  }, 60_000);
  it("数の言葉は、判定の数と同じ。問いの答えとも同じ", () => {
    const has: [string, string][] = [
      ["in-1", "西へのびる道の、ちょうど先に"], ["in-2", "同じ道の先"], ["in-3", "同じくらい"], ["in-4", "秋分の日の入りは、春分より十五分ほど早い"], ["sc-x3", "春分から夏至へ、帯は長くなり、秋分へ向かって、また短く"], ["sc-1", "帯ごと十五分ほど、早い方へ"],
      ["sc-2", "夕方が早いぶん、朝も早い"], ["sc-3", "真昼も、十五分ほど早く"], ["sc-5", "近い冬に速く、遠い夏にゆっくり"], ["sk-x5", "遅らせるほうへ"], ["sc-6", "早めるほうへ"], ["sk-x6", "冬をはさむ半年"], ["sk-x6", "春分のころ、時計の太陽より七分あまりの遅れに"],
      ["sk-x7", "夏をはさむ半年は、早めるほうへ"], ["sc-7", "七分あまりの早まり"], ["sc-9", "春分と秋分のころには、傾きによるずれは、ほとんどなくなります"], ["sc-12", "七分あまりの遅れと、七分あまりの早まり。そのひらきが、十五分ほど"],
      ["ko-x2", "春分から秋分までは、およそ百八十六日"], ["ko-2", "およそ百七十九日"], ["ko-x3", "夏の側の半周を、七日あまり長く"], ["sc-3b", "十五分ほど早い時刻に"], ["hi-x4", "同じくらい"], ["hi-2", "秋分の日は春分の日より、七つの町で六度から十六度ほど高い"],
      ["hi-3", "秋分の日の暖かさは、六月と同じくらい。春分の日は、十一月の末から十二月の初めと同じくらい"], ["ku-2", "一日に一分から二分ほどずつ早まって"], ["ku-3", "いちばん速く早まるのは、秋分の少し前"], ["ku-4", "真昼も、早い方へ"], ["ku-5", "夕方が延びていく歩みは、これよりゆっくり"],
      ["ku-6", "十一月の初めまで、早い方へ"], ["in-4b", "十五分ほど遅れて"],
      // 資料の数（計算では出ない物）
      ["re-2", "京都は十六分、長崎は四十分ほど引く。函館は四分ほど足す"], ["sh-1", "昭和二十三年（一九四八年）"], ["no-07", "2027年の満月は9月16日の朝"],
    ];
    expect(has.filter(([id, w]) => !text(id).includes(w))).toEqual([]);
    expect(SHUBUN.title).toBe("同じ昼の、ちがう時刻");
    expect(SHUBUN.questions.map((q) => q.a)).toEqual([/^いいえ。昼の長さは同じくらいです。.*十五分ほど早い方へ/, /^朝も、十五分ほど早く/, /^春分から秋分までです。およそ百八十六日と、およそ百七十九日/, /^秋分です。.*七つの町で六度から十六度ほど高く/, /七分あまりの遅れ、秋分のころは七分あまりの早まり/].map((r) => expect.stringMatching(r)));
  });
  it("補足の数：差・向き・一日の早まり・真昼の両端", () => {
    const range = (f: (t: Terms, at: At) => number) => { const v = YEARS.map(terms).flatMap((t) => all.map((p) => f(t, p))); return [Math.min(...v), Math.max(...v)] as const; };
    const whole = (f: (t: Terms, at: At) => number) => range(f).map(Math.round);
    const ends = [...whole(gap("set")), ...whole(gap("rise"))];
    expect(text("no-01")).toContain(`日の入りと日の出が${Math.min(...ends)}〜${Math.max(...ends)}分、真昼が約${whole(gap("noon"))[0]}分、昼の長さが1分半以内です`);
    expect(whole(gap("noon"))).toEqual([15, 15]);
    expect(text("no-03")).toContain("0.4度以内");
    expect(text("no-04")).toBe(`秋分の日の入りは、翌日までに${whole((t, p) => -step("set", t.f, p)).join("〜")}秒早まり、いちばん速い日は秋分の${whole((t, p) => -fastest(t.y, p)).join("〜")}日前です。`);
    for (const y of YEARS) {
      const late = top(noons(y), (x) => x.v), early = top(noons(y), (x) => -x.v);
      expect([late.date.slice(5), Math.round(late.v), early.date.slice(5), Math.round(-early.v * 2) / 2], String(y)).toEqual(["02-11", 14, "11-03", 16.5]);
    }
    expect(text("no-02")).toContain("平均より約14分遅い2月11日ごろから、約16分半早い11月3日ごろまで");
  }, 60_000);
  it("十五夜のころの暑さ：最高気温の平年値が 30 度を下回る最初の日は、高知 9/14・大阪 9/15（2027 年の十五夜は 9/15）", () => {
    // 気象庁の平年値（日最高気温、1991〜2020 年）の写し。9 月 12〜16 日。アプリは日最高の平年値を持たないので、ここに置く
    const MAX = { 高知: [30.2, 30.0, 29.9, 29.7, 29.6], 大阪: [30.4, 30.2, 30.0, 29.8, 29.6] };
    expect(Object.values(MAX).map((v) => 12 + v.findIndex((x) => x < 30))).toEqual([14, 15]);
    expect(text("ju-10")).toBe("今の平年では、高知や大阪で、昼の暑さが三十度を下回りはじめるころです。");
  });
  it("計算の文の判定は、どれも試験にある。試験の判定は、どれも本文で使う", () => {
    const used = new Set(sentencesOf(SHUBUN).flatMap((x) => (x.support ?? []).flatMap((u) => (u.type === "計算" ? [u.id] : []))));
    expect([...used].sort()).toEqual([...Object.keys(SKY), ...Object.keys(HEAT)].sort());
  });
});

describe("秋分の読みもの：図と表", () => {
  const kochi = bandSeries(stationLatLon("47893")!);
  it("平年値の文の判定", () => {
    expect(warm).toHaveLength(7);
    expect(Object.entries(HEAT).flatMap(([id, ok]) => (ok() ? [] : [id]))).toEqual([]);
  });
  it("図 1 の数：春分から秋分まで 187 日。言葉の境は、丸める前の差で分ける", () => {
    expect([kochi.length, kochi[0]!.date, kochi.at(-1)!.date]).toEqual([187, D.shunbun, D.shubun]);
    expect([-0.99, 0.99, -1, 15.4, -15.4].map(shiftWords)).toEqual(["差は1分未満", "差は1分未満", "1分早い", "15分遅い", "15分早い"]);
    expect([-1.49, 1.49, 1.5, -30].map(lengthWords)).toEqual(["同じくらい", "同じくらい", "2分長い", "30分短い"]);
    expect([354.4, 719.6, 1082].map(clockWords)).toEqual(["5:54", "12:00", "18:02"]);
  });
  it("描いた図 1：秋分の帯は、春分の帯と同じくらいの長さで、左（早い方）にいる。3 つの窓でも、線は春分の点線の左に、15 分ぶんだけ離れる", () => {
    const svg = renderToStaticMarkup(createElement(BandShiftFig));
    const old = tags(svg, "rd-dr-before rd-band-before", "rect")[0]!, band = tags(svg, "rd-dr-main rd-band-now", "line")[0]!;
    const hour = tags(svg, "rd-dr-base", "line").slice(0, 3).map((x) => num(x, "x1"));
    const min = (px: number) => (px * 360) / (hour[1]! - hour[0]!);
    expect(Math.abs(min(num(band, "x2") - num(band, "x1") - num(old, "width")))).toBeLessThan(1.5);
    expect(min(num(old, "x") - num(band, "x1"))).toBeCloseTo(15.5, 0);
    const wins = tags(svg, "rd-dr-shade", "rect"), was = tags(svg, "rd-dr-before", "line"), now = tags(svg, "rd-dr-main", "line");
    expect([wins.length, was.length, now.length]).toEqual([3, 3, 3]);
    wins.forEach((w, k) => {
      expect(within(((num(was[k]!, "x1") - num(now[k]!, "x1")) * WINDOW_MIN) / num(w, "width"), 14.5, 16.5), String(k)).toBe(true);
      expect(num(now[k]!, "x1") > num(w, "x") && num(was[k]!, "x1") < num(w, "x") + num(w, "width"), String(k)).toBe(true);
    });
    expect(svg).toContain("昼の長さは12時間8分、春分とくらべた昼は同じくらい、くらべた夕方は15分早い");
  });
  it("描いた図 2：上が遅い、下が早い。春分は線の上の側、秋分は下の側で、傾きの線はどちらでも平均を横切る。金の線は春分から、動かした日まで", () => {
    const svg = renderToStaticMarkup(createElement(NoonYearFig));
    const pts = (cls: string) => [...svg.matchAll(new RegExp(`<path class="${cls}" d="([^"]+)"`, "g"))].map((m) => m[1]!.slice(1).split("L").map((q) => q.split(" ").map(Number) as [number, number]));
    const [year] = pts("rd-dr-year"), [speed] = pts("rd-dr-thin"), [tilt] = pts("rd-dr-thin rd-dr-dash"), [gold] = pts("rd-dr-main");
    const zero = tags(svg, "rd-dr-base", "line").map((x) => x).find((x) => num(x, "x2") - num(x, "x1") > 200)!, y0 = num(zero, "y1");
    const [[, SP], , [, AU]] = NOON_MARKS;
    expect([year!.length, speed!.length, tilt!.length]).toEqual([365, 365, 365]);
    expect([year![SP]![1] < y0 - 30, year![AU]![1] > y0 + 30, speed![SP]![1] < y0 - 30, speed![AU]![1] > y0 + 30]).toEqual([true, true, true, true]);
    expect([SP, AU].map((k) => Math.abs(tilt![k]![1] - y0) < 1)).toEqual([true, true]);
    expect([gold![0], gold!.at(-1), gold!.length]).toEqual([year![SP], year![AU], AU - SP + 1]);
    const rings = tags(svg, "rd-dr-ring rd-dr-ring-key rd-dr-ring-fill", "circle");
    expect(rings.map((c) => [num(c, "cx"), num(c, "cy")])).toEqual([SP, AU].map((k) => year![k]!.map((v) => expect.closeTo(v, 0))));
    expect(tags(svg, "rd-dr-before", "line").map((x) => num(x, "x1"))).toEqual(NOON_MARKS.map(([, k]) => expect.closeTo(year![k]![0], 0)));
    expect([">7.3分遅い<", ">7.4分早い<", ">春分より15分早い<"].filter((w) => !svg.includes(w))).toEqual([]);
    expect(NOON_MARKS.map(([w, k]) => [w, addDays("2027-01-01", k)])).toEqual([["春分", D.shunbun], ["夏至", D.geshi], ["秋分", D.shubun], ["冬至", D.toji]]);
  });
  it("図 2 の 0 は「一年の平均」：1 秒より近い。升の字は、丸めて 0 になる値を「0.1分未満」と言う", () => {
    const s = noonSeries();
    expect(Math.abs(s.reduce((a, x) => a + x.noon, 0) / s.length) * 60).toBeLessThan(2);
    expect([0.04, -0.05, 7.42, -16.46].map(offWords)).toEqual(["0.1分未満", "0.1分早い", "7.4分遅い", "16.5分早い"]);
  });
  it("補足の表は、原稿の表と同じ（高知）", () => {
    expect(shubunTable()).toEqual([["日の入り", "18:18", "18:02", "15分"], ["真昼", "12:13", "11:58", "15分"]]);
  });
});

describe("秋分の読みもの：台帳と画面", () => {
  it("文の番号は重ならず、資料は全部どこかで使い、問いの答えは本文にある", () => {
    const ids = sentencesOf(SHUBUN).map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...new Set(sentencesOf(SHUBUN).flatMap((s) => refsOf(s)))].sort()).toEqual(SHUBUN.sources.map((s) => s.id).sort());
    expect(SHUBUN.questions.flatMap((q) => q.answers).filter((x) => !ids.includes(x))).toEqual([]);
  });
  it("記事が指す図と絵は、どれもシートにある。太陽を見ない注意は、補足を閉じていても、図 1 のすぐ下に出る", () => {
    const blocks = SHUBUN.sections.flatMap((x) => x.blocks);
    expect(blocks.flatMap((x) => (x.k === "fig" ? [x.fig] : [])).sort()).toEqual(Object.keys(SHUBUN_READING.figs).sort());
    expect(blocks.flatMap((x) => (x.k === "art" ? [x.art] : [])).sort()).toEqual(Object.keys(SHUBUN_READING.art).sort());
    const i = blocks.findIndex((x) => x.k === "fig" && x.fig === "bandShift");
    expect(blocks[i + 1]).toEqual({ k: "caption", text: "太陽は、沈むときでも、直接見つめないでください。" });
  });
  it("一年のいつでも開けるので「今日・明日・昨日」を言わない。補足は 800 字まで", () => {
    const words = [...sentencesOf(SHUBUN).map((s) => s.text), ...SHUBUN.questions.flatMap((q) => [q.q, q.a])];
    expect(words.filter((t) => /今日|明日|昨日|きょう|あした|きのう/.test(t))).toEqual([]);
    expect(SHUBUN.notes.reduce((n, x) => n + x.text.length, 0)).toBeLessThanOrEqual(800);
  });
});
