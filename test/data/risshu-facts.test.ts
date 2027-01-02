// 空の読みもの「立秋」（第 6 話、下書き）の文の事実を、計算と平年値で照らす（geshi-facts ほかと同じ考え）。
// 文の言葉（「三分の一ほど」「八割ほど」「三秒も縮みません」など）が指す範囲をここに置き、全地点・2025〜2027 年で成り立つことを見る。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import stationList from "../../shared/stations.json";
import { solarTimes, stationLatLon } from "../../shared/sunTimes";
import { termsOfYear } from "../../src/koyomi/koyomiNow";
import { noonHeight } from "../../src/reading/figWords";
import { addDays } from "../../src/reading/playFigs";
import { RISSHU, RISSHU_DAYS as D } from "../../src/reading/risshu";
import { HalfWayFig, halfSeries, halfWords, heatGap, heatSeries, HeatTopFig, HEAT_COUNT, MARKS, risshuTables } from "../../src/reading/risshuFigs";
import { RISSHU_READING } from "../../src/reading/RisshuSheet";
import { refsOf, sentencesOf } from "../../src/reading/toji";
import { YEAR_NORMALS } from "../../src/reading/yearNormals";

type At = { lat: number; lon: number };
const YEARS = [2025, 2026, 2027];
const termOf = (y: number, ja: string) => termsOfYear(y)!.find((t) => t.ja === ja)!;
const all = (stationList as { blockNo: string }[]).map((s) => stationLatLon(s.blockNo)!);
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const day = (md: string) => days("2027-01-01", `2027-${md}`);
const text = (id: string) => sentencesOf(RISSHU).find((x) => x.id === id)!.text.replace(/[\s\u200b]/g, "");
const sun = (date: string, at: At) => solarTimes(date, at.lat, at.lon);
const len = (date: string, at: At) => sun(date, at).set - sun(date, at).rise;
/** その日から次の日までに縮む昼（秒）。 */
const cut = (date: string, at: At) => (len(date, at) - len(addDays(date, 1), at)) * 60;
const terms = (y: number) => ({ rikka: termOf(y, "立夏").date, g: termOf(y, "夏至").date, q: termOf(y, "立秋").date, f: termOf(y, "秋分").date });
type Terms = ReturnType<typeof terms>;
/** 立秋までに縮む割合（夏至から秋分までを 1 として）。 */
const part = (t: Terms, at: At) => (len(t.g, at) - len(t.q, at)) / (len(t.g, at) - len(t.f, at));
const everywhere = (f: (t: Terms, at: At) => boolean) => (y: number) => all.every((at) => f(terms(y), at));
const within = (x: number, a: number, b: number) => x >= a && x <= b;
const run = (from: string, to: string) => Array.from({ length: days(from, to) }, (_, k) => addDays(from, k));

/** 計算の文の判定（年ごと）。名前は文の支えの id と同じ。 */
const SKY: Record<string, (y: number) => boolean> = {
  half_days: (y) => { const t = terms(y); return Math.abs(days(t.g, t.q) / days(t.g, t.f) - 0.5) < 0.02; },
  noon_top: everywhere((t, at) => {
    const y = t.g.slice(0, 4), w = termOf(Number(y), "冬至").date;
    return [-60, -20, -3, 3, 20, 60].every((k) => noonHeight(addDays(t.g, k), at) < noonHeight(t.g, at) && noonHeight(addDays(w, k), at) > noonHeight(w, at));
  }),
  third: everywhere((t, at) => within(part(t, at), 0.32, 0.35)),
  // 夏至の次の日までは 3 秒に届かない。立秋は 1 分をこえる
  daily_cut: everywhere((t, at) => within(cut(t.g, at), 0, 3) && cut(t.q, at) > 60),
  two_thirds: everywhere((t, at) => within(1 - part(t, at), 0.65, 0.68) && Math.abs(days(t.g, t.q) - days(t.q, t.f)) <= 2),
  eighty: everywhere((t, at) => within(cut(t.q, at) / cut(t.f, at), 0.8, 0.85)),
  // 日の入りの早まり − 日の出の遅れ。正で、差は 20 秒より小さい（少しだけ）
  evening_more: everywhere((t, at) => { const a = sun(t.q, at), b = sun(addDays(t.q, 1), at); return within((a.set - b.set - (b.rise - a.rise)) * 60, 1, 20); }),
  // 緯度が 0.5 度より離れた組は、どれも北のほうが速い
  north_faster: (y) => { const q = terms(y).q; const c = all.map((at) => [at.lat, cut(q, at)] as const); return c.every(([a, x]) => c.every(([b, z]) => a - b < 0.5 || x > z)); },
  shrinking: everywhere((t, at) => run(addDays(t.g, 1), t.q).every((d) => cut(d, at) > 0)),
  same_as_rikka: everywhere((t, at) => Math.abs(len(t.rikka, at) - len(t.q, at)) <= 2.5),
  // 立秋の日の入りの 1 分前から 40 分前までの時刻には、秋分の日はもう沈んでいる
  sunset_before: everywhere((t, at) => sun(t.q, at).set - sun(t.f, at).set > 40 && run(t.q, t.f).every((d) => sun(d, at).set > sun(addDays(d, 1), at).set)),
};
const NORTH = ["網走", "札幌", "東京", "大阪", "高知"], ISLES = ["那覇", "石垣島"];
const normals = YEAR_NORMALS.map((x) => ({ ...x, s: heatSeries(x) }));
const near = (md: string) => day(md);
/** 平年値の判定。 */
const HEAT: Record<string, () => boolean> = {
  hot_as_top: () => normals.every(({ t, s }) => { const q = t[near("08-08")]!; return q > t[near("06-21")]! && s.max - q <= 3; }),
  top_days: () => normals.every(({ town, s }) => (NORTH.includes(town) ? s.top[0] >= near("08-02") && s.top[1] <= near("08-12") : ISLES.includes(town) && s.top[0] >= near("07-16") && s.top[1] <= near("07-31"))),
};

describe("立秋の読みもの：空の計算", () => {
  it("くらべる日と本文の日時は、アプリの暦要項の写しと同じ", () => {
    expect([...Object.values(terms(2027))]).toEqual([D.rikka, D.geshi, D.risshu, D.shubun]);
    const t = termOf(2027, "立秋");
    const n = [t.date.slice(5, 7), t.date.slice(8, 10), t.at.slice(0, 2), t.at.slice(3, 5)].map(Number);
    expect(text("ko-5")).toBe(`2027年の立秋は、${n[0]}月${n[1]}日の${n[2]}時${n[3]}分（日本時間）です。`);
    expect(text("ta-x5")).toBe(`2027年は、昔の七月七日にあたる日が、立秋と同じ${n[0]}月${n[1]}日になります。`);
    const list = termsOfYear(2027)!.map((x) => x.ja), i = list.indexOf("立秋");
    expect([list.slice(i - 2, i), list[i + 1]]).toEqual([["小暑", "大暑"], "処暑"]);
  });
  it("2025〜2027 年：計算の文の判定", () => {
    expect(text("no-01")).toContain(`${all.length}地点の2025〜2027年`);
    expect(YEARS.flatMap((y) => Object.entries(SKY).flatMap(([id, ok]) => (ok(y) ? [] : [`${id} ${y}`])))).toEqual([]);
  });
  it("数の言葉は、判定の数と同じ。問いの答えとも同じ", () => {
    const has: [string, string][] = [
      ["in-1", "半分ほどが過ぎました"], ["sc-3", "夏至にいちばん高く、冬至にいちばん低く"], ["sc-5", "道のりは半分まで来ました"], ["sc-5", "まだ三分の一ほどです"], ["sc-x6", "三秒も縮みません"], ["sc-6", "分で数えるほど"],
      ["sc-7", "残りの三分の二は"], ["sc-7", "同じくらいの日数"], ["sc-8", "秋分のころの八割ほど"], ["sc-9", "日の入りの早まるほうが、日の出の遅れるほうより、少しだけ大きく"], ["sc-x8", "夕暮れは、朝より少し速い足どりで"],
      ["sc-10", "北へ行くほど速く"], ["ki-x1", "夏至から縮みつづけています"], ["ko-3", "昼の長さも同じくらい"], ["ku-2", "もう日が沈んでいます"], ["ku-x7", "半分来て、まだ三分の一。"],
      ["ki-1", "七つの町"], ["ki-1", "夏至の日より暑く、一年でいちばん暑いころと、ほとんど変わりません"], ["ki-2", "北海道から四国までの五つの町では、暑さの頂が、立秋のころに来ます"], ["ki-2b", "那覇と石垣島では、七月の後半に"],
    ];
    expect(has.filter(([id, w]) => !text(id).includes(w))).toEqual([]);
    expect(RISSHU.title).toBe("半分来て、まだ三分の一");
    expect(RISSHU.questions.map((q) => q.a)).toEqual([expect.stringMatching(/^いいえ。.*三分の一ほどで、残りの三分の二/), expect.stringMatching(/立秋は夏至の日より暑く、一年でいちばん暑いころ/), expect.stringMatching(/^立夏のころです。/)]);
  });
  it("補足の数：割合と、一日に縮む秒の幅", () => {
    const ts = YEARS.map(terms);
    const range = (f: (t: Terms, at: At) => number) => { const v = ts.flatMap((t) => all.map((at) => f(t, at))); return [Math.min(...v), Math.max(...v)].map(Math.round); };
    const next = (k: "set" | "rise") => (t: Terms, at: At) => Math.abs(sun(addDays(t.q, 1), at)[k] - sun(t.q, at)[k]) * 60;
    const w = (a: number[], sep = "〜") => a.join(sep);
    expect(text("no-01")).toContain(`${w(range((t, at) => part(t, at) * 100))}％でした`);
    expect(text("no-02")).toBe(`一日に縮む長さは、夏至の翌日は3秒未満、立秋は${w(range((t, at) => cut(t.q, at)))}秒、秋分は${w(range((t, at) => cut(t.f, at)))}秒。立秋の次の日は、日の入りが${w(range(next("set")))}秒早まり、日の出が${w(range(next("rise")))}秒遅れます。夕方が速いわけは、秋分の読みものにあります。`);
    // 観覧車のたとえ：輪の 8 分の 1 で下がる割合 29％、真昼の高さ 30％、昼 33％
    expect(Math.round(100 * (1 - Math.cos(Math.PI / 4)))).toBe(29);
    // 真昼の高さはどの地点・どの年も 29.8〜30.9％（「30％ほど」）、昼は 32〜35％のまん中
    expect(range((t, at) => (100 * (noonHeight(t.g, at) - noonHeight(t.q, at))) / (noonHeight(t.g, at) - noonHeight(t.f, at)))).toEqual([30, 31]);
    expect(text("no-08")).toContain("（立秋までに29％・30％・33％ほど）");
  });
  it("計算の文の判定は、どれも試験にある。試験の判定は、どれも本文で使う", () => {
    const used = new Set(sentencesOf(RISSHU).flatMap((x) => (x.support ?? []).flatMap((u) => (u.type === "計算" ? [u.id] : []))));
    expect([...used].sort()).toEqual([...Object.keys(SKY), ...Object.keys(HEAT)].sort());
  });
});

describe("立秋の読みもの：図と表", () => {
  it("平年値の文の判定", () => {
    expect(normals.map((x) => x.town)).toEqual([...NORTH, ...ISLES]);
    expect(Object.entries(HEAT).flatMap(([id, ok]) => (ok() ? [] : [id]))).toEqual([]);
  });
  it("図 1 の升：夏至・立秋・秋分", () => {
    const s = halfSeries();
    const at = (i: number) => halfWords(s, i).map(([, w]) => w);
    expect([s.risshu, s.n]).toEqual([48, 94]);
    expect(at(0)).toEqual(["0%\n0／94日", "0%\n0／143分", "1秒未満\n次の日まで"]);
    expect(at(48)).toEqual(["51%\n48／94日", "34%\n48／143分", "1分47秒\n次の日まで"]);
    expect(at(94).slice(0, 2)).toEqual(["100%\n94／94日", "100%\n143／143分"]);
    // 動かすと、縮んだ割合はいつも増えていく
    expect(s.len.every((x, i) => i < 2 || x < s.len[i - 1]!)).toBe(true);
  });
  it("図 2：縦の線は夏至・立秋・秋分、昼の頂は夏至の日、気温の頂の線は表の日", () => {
    expect(MARKS.map(([w, k]) => [w, addDays("2027-05-01", k)])).toEqual([["夏至", D.geshi], ["立秋", D.risshu], ["秋分", D.shubun]]);
    for (const { town, s } of normals) {
      const lens = s.list.map((x) => x.len);
      expect([s.list.length, s.list.at(-1)!.date], town).toEqual([HEAT_COUNT, "2027-10-31"]);
      expect(Math.abs(lens.indexOf(Math.max(...lens)) - MARKS[0][1]), town).toBeLessThanOrEqual(1);
      expect(s.list[MARKS[1][1]]!.t, town).toBe(YEAR_NORMALS.find((x) => x.town === town)!.t[near("08-08")]);
    }
    expect([heatGap(45), heatGap(-4), heatGap(0)]).toEqual(["4.5℃高い", "0.4℃低い", "同じ"]);
  });
  it("描いた図：輪の丸は立秋でてっぺんと横のまん中、柱の線は「半分」より上。図 2 の昼の線は夏至、気温の線は立秋のころに、いちばん上", () => {
    const one = renderToStaticMarkup(createElement(HalfWayFig));
    const num = (tag: string, k: string) => Number(new RegExp(` ${k}="([-0-9.]+)"`).exec(tag)![1]);
    const wheel = num(one.match(/<circle class="rd-dr-base"[^>]*>/)![0], "r"), c = one.match(/<circle class="rd-dr-base"[^>]*>/)![0], dot = one.match(/<circle class="rd-dr-sun"[^>]*>/)![0];
    expect(num(dot, "cx") - num(c, "cx")).toBeCloseTo(wheel * Math.SQRT1_2, 3);
    expect(num(c, "cy") - num(dot, "cy")).toBeCloseTo(wheel * Math.SQRT1_2, 3);
    const bar = one.match(/<rect class="rd-ra-bar[^>]*>/)![0], box = one.match(/<rect class="rd-dr-shade"[^>]*>/)![0];
    const down = (num(bar, "y") - num(box, "y")) / num(box, "height");
    expect([down > 1 / 3, down < 0.345]).toEqual([true, true]);
    expect(num(bar, "y") + num(bar, "height")).toBeCloseTo(num(box, "y") + num(box, "height"), 6);
    const two = renderToStaticMarkup(createElement(HeatTopFig));
    const lines = [...two.matchAll(/<path class="rd-dr-base" d="([^"]+)"/g)].map((m) => m[1]!.slice(1).split("L").map((q) => Number(q.split(" ")[1])));
    const highest = lines.map((ys) => ys.indexOf(Math.min(...ys)));
    expect(lines.map((ys) => ys.length)).toEqual([HEAT_COUNT, HEAT_COUNT]);
    expect(Math.abs(highest[0]! - MARKS[0][1])).toBeLessThanOrEqual(6);
    expect(Math.abs(highest[1]! - MARKS[1][1])).toBeLessThanOrEqual(6);
  });
  it("補足の表は、原稿の表と同じ。夏至の値へ戻ったあと、次の年の夏至まで上回らない", () => {
    expect(risshuTables()).toEqual({
      days: [["網走", "14.0℃", "19.9℃", "15.3℃"], ["札幌", "17.7℃", "22.9℃", "16.9℃"], ["東京", "22.4℃", "27.3℃", "21.7℃"], ["大阪", "24.1℃", "29.4℃", "23.8℃"], ["高知", "23.7℃", "28.2℃", "23.8℃"], ["那覇", "27.9℃", "29.0℃", "27.4℃"], ["石垣島", "28.9℃", "29.5℃", "27.6℃"]],
      top: [["網走", "19.9℃", "8/4〜8/9", "10/1"], ["札幌", "23.0℃", "8/3〜8/4", "9/20"], ["東京", "27.3℃", "8/3〜8/10", "9/20"], ["大阪", "29.4℃", "8/2〜8/12", "9/22"], ["高知", "28.2℃", "8/2〜8/12", "9/24"], ["那覇", "29.2℃", "7/20〜7/29", "9/17"], ["石垣島", "29.7℃", "7/19〜7/22", "9/2"]],
    });
    for (const { town, t, s } of normals) {
      const g = near("06-21"), over = t.flatMap((x, k) => (x > t[g]! && (k > s.back || k <= g) ? [k] : []));
      expect(over, town).toEqual([]);
      expect(t[g + 1]! > t[g]!, town).toBe(true);
    }
  });
});

describe("立秋の読みもの：台帳と画面", () => {
  it("歌 2 首の字は、底本（金子元臣『古今和歌集評釈』）のまま", () => {
    const uta = RISSHU.sections.flatMap((x) => x.blocks.flatMap((b) => (b.k === "verse" ? [b.s.text] : [])));
    expect(uta).toEqual(["秋きぬと　目にはさやかに　見えねども\n風のおとにぞ　驚かれぬる", "夏と秋と　ゆきかふ空の　かよひ路は\nかたへ涼しき　風や吹くらむ"]);
  });
  it("文の番号は重ならず、資料は全部どこかで使い、問いの答えは本文にある", () => {
    const ids = sentencesOf(RISSHU).map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...new Set(sentencesOf(RISSHU).flatMap((s) => refsOf(s)))].sort()).toEqual(RISSHU.sources.map((s) => s.id).sort());
    expect(RISSHU.questions.flatMap((q) => q.answers).filter((x) => !ids.includes(x))).toEqual([]);
  });
  it("記事が指す図と絵は、どれもシートにある", () => {
    const blocks = RISSHU.sections.flatMap((x) => x.blocks);
    expect(blocks.flatMap((x) => (x.k === "fig" ? [x.fig] : [])).sort()).toEqual(Object.keys(RISSHU_READING.figs).sort());
    expect(blocks.flatMap((x) => (x.k === "art" ? [x.art] : [])).sort()).toEqual(Object.keys(RISSHU_READING.art).sort());
  });
  it("一年のいつでも開けるので「今日・明日・昨日」を言わない。補足は 800 字まで", () => {
    const words = [...sentencesOf(RISSHU).map((s) => s.text), ...RISSHU.questions.flatMap((q) => [q.q, q.a])];
    expect(words.filter((t) => /今日|明日|昨日|きょう|あした|きのう/.test(t))).toEqual([]);
    expect(RISSHU.notes.reduce((n, x) => n + x.text.length, 0)).toBeLessThanOrEqual(800);
  });
});
