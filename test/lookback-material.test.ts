// 振り返りの材料を 1 回で作る道具（scripts/lookback-material.mjs、docs/lookback.md 2-2章）：
// 後の日を混ぜないこと、「降っていない」と「0.5mm 未満の雨」を分けること、取れない物を欠けと書くこと、アプリの URL を残さないこと。
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { type Fact, factsOf } from "../scripts/lookback-facts";
// @ts-expect-error 型の無い .mjs
import { checkArticle } from "../scripts/lookback-check-lib.mjs";
// @ts-expect-error 型の無い .mjs
import { laterOf } from "../scripts/lookback-check-values.mjs";
// @ts-expect-error 型の無い .mjs
import { chartOf, forecastOf, main, materialOf, modelOf, rainMark, textOf } from "../scripts/lookback-material.mjs";
import { dateIn, seasonGrid } from "../shared/seasonCalendar";
import type { WeatherRow } from "../shared/types";

const DATE = "2026-12-06";
const NOW = Date.parse("2026-12-20T00:00:00Z");
const APP = "https://himitsu.example.test";
const cell = (tag: string, xs: (string | number)[]) => xs.map((x) => `<${tag}>${x}</${tag}>`).join("");
const table = (head: string[], rows: (string | number)[][]) => `<table id="tablefix1"><tr>${cell("th", head)}</tr>${rows.map((r) => `<tr>${cell("td", r)}</tr>`).join("")}</table>`;
const HOUR = ["時", "気圧(hPa)海面", "降水量(mm)", "気温(℃)", "露点温度(℃)", "蒸気圧(hPa)", "湿度(％)", "風向・風速(m/s) 風速", "風向・風速(m/s) 風向", "日照時間(h)", "全天日射量(MJ/㎡)", "天気"];
/** 1〜3 時は降っていない、4 時は 0.0、5〜7 時は 2.0mm、あとは降っていない。 */
const rainAt = (h: number) => (h === 4 ? "0.0" : h >= 5 && h <= 7 ? "2.0" : "--");
const hourPage = (y: number, m: number, d: number, temp = (h: number) => String(10 + h / 10)) =>
  `${y}年${m}月${d}日` + table(HOUR, Array.from({ length: 24 }, (_, i) => i + 1).map((h) => [h, "1010.5", rainAt(h), temp(h), "5.0", "8.7", 70, "2.5", "北西", h > 7 && h < 18 ? "0.5" : "", h > 7 && h < 18 ? "0.36" : "", '<img alt="曇">']));
const DAY = ["日", "気圧 海面(hPa)", "降水量 合計(mm)", "気温 平均(℃)", "気温 最高(℃)", "気温 最低(℃)", "風向・風速(m/s) 最大風速 風速", "風向・風速(m/s) 最大風速 風向", "風向・風速(m/s) 最大瞬間風速 風速", "風向・風速(m/s) 最大瞬間風速 風向", "日照時間(h)", "天気概況 昼", "天気概況 夜"];
/** 月の全部の日（後の日の最高は 99.9：混ざれば分かる）。 */
const dayPage = (y: number, m: number) =>
  `${y}年${m}月` + table(DAY, Array.from({ length: 30 }, (_, i) => i + 1).map((d) => [d, "1010.0", d === 6 ? "6.0" : "--", "12.0", y === 2026 && m === 12 && d > 6 ? "99.9" : (15 + d / 10).toFixed(1), "5.0", "6.0", "東", "10.9", "西", "5.0", "雨時々曇", "曇"]));
/** 観測史上1〜10位の値（12月）。後の日（12/7 の 99.9）が入っている。 */
const rankPage = () => {
  const names = ["日最高気温の高い方から(℃)", "日最高気温の低い方から(℃)", "日最低気温の高い方から(℃)", "日最低気温の低い方から(℃)", "日降水量(mm)", "日最大風速・風向(m/s)", "日最大瞬間風速・風向(m/s)"];
  const low = (n: string) => n.includes("低い方");
  return `<table>${names.map((n, r) => `<tr>${cell("th", [n])}${cell("td", Array.from({ length: 10 }, (_, i) => (r === 0 && i === 0 ? "99.9(2026/12/7)" : r === 0 && i === 1 ? "15.6(2026/12/6)" : `${low(n) ? -9 + i / 10 : (r === 0 ? 15 : 60) - i / 10}${n.includes("風向") ? "西北西" : ""}(${1900 + i}/12/3)`)))}<td>1886/12 2026/12</td></tr>`).join("")}</table>`;
};
const IDS = ["shiromatz:x", "20261205073228_0_VPFD51_390000"];
const entry = (issue_id: string, element: string, hour: number, value: string, period = "PT3H", place = "390010") => ({ issue_id, element, place, period, value, valid_from: `${DATE}T${String(hour).padStart(2, "0")}:00:00+09:00` });
const eight = [0, 3, 6, 9, 12, 15, 18, 21];
const HISTORY = {
  issues: [...IDS.map((issue_id) => ({ issue_id, kind: "VPFD51", issued_at: "2026-12-05T17:00:00+09:00" })), { issue_id: "asa", kind: "VPFD51", issued_at: "2026-12-06T05:00:00+09:00" }],
  entries: [
    ...["asa", ...IDS].flatMap((id, i) => [
      entry(id, "weather_text", 0, ["朝の発表", "写し", "くもり　時々　雨"][i], "P1D"),
      entry(id, "wind_text", 0, "南西の風", "P1D"),
      entry(id, "temp_max", 9, "20", "PT9H", "74182"),
      entry(id, "temp_min", 0, "15", "PT9H", "74182"),
      ...[0, 6, 12, 18].map((h) => entry(id, "pop", h, String(h + 10), "PT6H")),
      ...eight.flatMap((h) => [entry(id, "weather_3h", h, "雨"), entry(id, "wind_dir_3h", h, "南西"), entry(id, "wind_speed_3h", h, "3"), entry(id, "temp", h, "17", "", "74182")]),
    ]),
    { ...entry(IDS[1], "weather_text", 0, "次の日", "P1D"), valid_from: "2026-12-07T00:00:00+09:00" },
  ],
};
const MODEL_JSON = (url: URL) => {
  const time = [DATE, "2026-12-07"].flatMap((d) => Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, "0")}:00`));
  return { hourly: { time, ...Object.fromEntries(url.searchParams.get("hourly")!.split(",").map((k) => [k, time.map((_, i) => (url.searchParams.get("models") === "jma_gsm" && k.startsWith("shortwave") ? null : i))])) } };
};
/** 1978 年からの表：最高は 10℃・最低は 4℃。2010/12/13 だけ最高 16℃、2011/12/13 の最高は資料不足、後の日（2026/12/7）は 99.9。 */
const SEASON = (start: 12 | 3 | 6 | 9) => ({
  v: 1, station: "47893", start, supported: true,
  years: Array.from({ length: 49 }, (_, i) => 1978 + i).map((year) => ({
    year,
    days: seasonGrid(start).filter((md) => dateIn(year, start, md)).map((md) => { const d = dateIn(year, start, md); return [md, d === "2010-12-13" ? 16 : d === "2026-12-07" ? 99.9 : 10, 4, 7, d === "2011-12-13" ? 1 : 0]; }),
  })),
});
/** 出どころの代わり。asked は聞いた相手。 */
function web(change: (u: URL) => Response | null = () => null) {
  const asked: URL[] = [];
  const get = async (s: string) => {
    const u = new URL(s);
    asked.push(u);
    const other = change(u);
    if (other) return other;
    if (u.host.endsWith("jma.go.jp")) {
      if (u.pathname.endsWith("rank_s.php")) return new Response(rankPage());
      const [y, m, d] = ["year", "month", "day"].map((k) => +u.searchParams.get(k)!);
      return new Response(d ? hourPage(y, m, d) : dayPage(y, m));
    }
    if (u.pathname === "/api/forecast-history") return new Response(JSON.stringify(HISTORY));
    if (u.pathname === "/api/season-history") return new Response(JSON.stringify(SEASON(+u.searchParams.get("start")! as 12)));
    if (u.pathname === "/api/normals") return new Response(JSON.stringify({ v: 1, station: "47893", supported: true, days: [] }));
    return new Response(JSON.stringify(MODEL_JSON(u)));
  };
  return { asked, get };
}
const go = (w = web(), o: object = {}) => materialOf(DATE, { appUrl: APP, now: NOW, get: w.get, wait: async () => {}, ...o });

let m: any;
let text = "";
beforeAll(async () => {
  m = await go();
  text = textOf(m);
}, 60_000);
const fact = (type: string): Fact => m.facts.find((f: Fact) => f.type === type);

describe("観測", () => {
  it("その日より後の値は、JSON にも .txt にも型の事実にも入らない", () => {
    expect(m.days.at(-1).date).toBe(DATE);
    expect(m.days.length).toBe(30 + 6);
    const { after: _, ...body } = m;
    expect(JSON.stringify(body)).not.toContain("99.9");
    expect(text.split("\n").filter((l) => l.includes("99.9"))).toEqual(["あとから足す一行（end）のための値。本文には使わない：次の日（12/7） 最高99.9 最低5.0 雨-- 日照5.0 昼の概況「雨時々曇」"]);
    const row = { date: "2026-12-07", n: 7, type: "actual", provider: "JMA", raw: {}, quality: {} } as WeatherRow;
    expect(() => factsOf({ station: "47893", date: DATE, days: [row], hours: [], fetchedAt: NOW, normals: null })).toThrow("後の日");
  });
  it("次の日の値は、終わった日だけ。月の終わりの日は次の月の頁から", async () => {
    const early = await go(web(), { now: Date.parse("2026-12-07T01:00:00Z") });
    expect(early.after).toBeNull();
    expect(textOf(early)).toContain("次の日（12/7） まだ無い");
    const w = web();
    const last = await materialOf("2026-11-30", { appUrl: APP, now: NOW, get: w.get, wait: async () => {} });
    expect(last.after).toMatchObject({ date: "2026-12-01", max: 15.1 });
    expect(last.days.at(-1).date).toBe("2026-11-30");
  });
  it("「--」（降っていない）と「0.0」（0.5mm 未満の雨）と、分からないを分ける", () => {
    expect(m.hours.rain.slice(2, 5)).toEqual([0, 0, 2]);
    expect(m.hours.rainMark.slice(2, 5)).toEqual(["none", "trace", "wet"]);
    expect(rainMark("×", null)).toBe("unknown");
    expect(text).toContain("\n3 曇 10.3 -- ");
    expect(text).toContain("\n4 曇 10.4 0.0 ");
  });
  it("風向・蒸気圧・前の日の同じ時刻の値が入り、日射は W/㎡、夜の空欄は 0 にしない", () => {
    expect(m.day).toMatchObject({ windMax: 6, windMaxDir: "東", gust: 10.9, gustDir: "西", dayWeather: "雨時々曇", nightWeather: "曇" });
    expect(m.hours.vapor[0]).toBe(8.7);
    expect(m.hours.radiation[11]).toBe(100);
    expect(m.hours.radiation[0]).toBeNull();
    expect(m.prevHours.temp.length).toBe(24);
    expect(text).toContain("\n- 気温：10.1 10.2 10.3 ");
    expect(m.sameSpan).toEqual({ max9to18: 11.8, min0to9: 10.1 });
  });
  it("その月としての観測史上の順位は、後の日を外した順位。頁が取れなければ欠け（材料は作る）", async () => {
    expect(m.records).toMatchObject({ month: 12, unread: [], items: [{ key: "max", dir: "high", rank: 1, v: 15.6 }] });
    expect(text).toContain("12月としての観測史上の順位");
    const none = await go(web((u) => (u.pathname.endsWith("rank_s.php") ? new Response("", { status: 404 }) : null)));
    expect(none.records).toBeNull();
    expect(none.missing).toContainEqual({ what: "その月としての観測史上の順位", why: expect.stringContaining("404") });
  });
  it("概況がまだ載っていなければ、欠けに書く", async () => {
    const x = await go(web((u) => (u.host.endsWith("jma.go.jp") && u.searchParams.get("month") === "12" && !u.searchParams.get("day") ? new Response(dayPage(2026, 12).replaceAll("雨時々曇", "")) : null)));
    expect(x.missing).toContainEqual({ what: "昼の概況", why: "気象庁の頁にまだ無い" });
  });
  it("数でないマスは、欠けに元の字を書く。まだ終わっていない日・別の日の頁では作らない", async () => {
    const bad = await go(web((u) => (u.searchParams.get("day") === "6" && u.host.endsWith("jma.go.jp") ? new Response(hourPage(2026, 12, 6, (h) => (h === 9 ? "×" : "10.0"))) : null)));
    expect(bad.missing).toContainEqual({ what: "1時間ごとの観測の印", why: "9時のtemp「×」" });
    expect(bad.sameSpan.max9to18, "欠けた時間があれば、極値を言わない").toBeNull();
    await expect(go(web((u) => (u.searchParams.get("day") === "6" ? new Response(hourPage(2026, 12, 5)) : null)))).rejects.toThrow("頁ではない");
    await expect(materialOf("2026-12-20", { now: NOW })).rejects.toThrow("まだ終わっていない");
    await expect(materialOf("2026-02-30", { now: NOW })).rejects.toThrow("YYYY-MM-DD");
  });
});

describe("型の事実", () => {
  it("雨の降り方・前の日との差・雨のない日の続き・順位を、アプリの型から", () => {
    expect(fact("rainShapeOf")).toMatchObject({ ok: true, claim: { state: "short", total: 6, runs: [{ s: 4, e: 7 }] }, said: [expect.stringContaining("4時から7時まで")] });
    expect(fact("delta.max")).toMatchObject({ ok: true, claim: { d: 0.1, dir: "up" } });
    expect(fact("run.maxUp")).toMatchObject({ ok: true, claim: { n: 5 } });
    expect(fact("streak.dryDays")).toMatchObject({ ok: true, claim: { n: 0 } });
    expect(fact("standing.rank@3")).toMatchObject({ ok: true, from: "2026-12-01", claim: { n: 6, high: 1 } });
    expect(fact("flowStateOf")).toMatchObject({ ok: true, claim: { state: { state: "flat" } } });
  });
  it("1978年からの同じ時季の順位：季節の境目では前の季節の表も使い、10番目までの側だけを、年の数と一緒に", async () => {
    // 12/6 の最高 15.6。上は 今年の 11/29（17.9）・11/30（18.0）と 2010/12/13（16）
    const [max, min] = m.facts.filter((f: Fact) => f.type === "sameSeasonOf");
    expect(max).toMatchObject({ ok: true, claim: { n: 727, missing: 1, years: 48, high: { rank: 4, years: 1 }, 順位: ["高い方から4番目。もっと高い日があった年は、これまでの48年のうち1年（値の無い日が1日あり、順位はその分下がるかもしれない）"] } });
    expect(min).toMatchObject({ claim: { same: 7, 順位: ["高い方から1番目に並ぶ（同じ値の日がほかに7日）。もっと高い日があった年は、これまでの48年に無い"] } });
    expect(text).toContain('の中の順位（sameSeasonOf）：{"順位":["高い方から4番目');
    const none = await go(web((u) => (u.pathname === "/api/season-history" ? new Response("", { status: 404 }) : null)));
    expect(none.missing).toContainEqual({ what: "1978年からの日ごとの値", why: expect.stringContaining("HTTP 404") });
    expect(textOf(none)).toContain("の中の順位（sameSeasonOf）：分からない（1978年からの表が取れていない）");
  });
  it("記事の検査：1978年からの同じ時季の順位を材料の値で確かめ、いつからかを略した文は落とす", () => {
    const state = (s: string) => laterOf(s, m).state;
    expect(state("最高は、1978年からの同じ時季で高い方から4番目でした")).toBe("ok");
    expect(state("最高は、1978年からの同じ時季で高い方から3番目でした")).toBe("bad");
    expect(state("最高は、1978年からの同じ時季で高い方から4番目で、もっと高い日があったのは48年のうち2年です")).toBe("bad");
    expect(state("最高は、同じ時季で高い方から4番目でした")).toBe("bad");
    expect(state("最低は、1978年からの同じ時季でいちばん高い値です"), "同じ値の日があるのに、並ぶと書いていない").toBe("bad");
    expect(state("最低は、1978年からの同じ時季でいちばん高い値に並びました")).toBe("ok");
  });
  it("雨の、最近5年のこの時季の中の位置：割合と量を分けて出し、記事の文を材料で確かめる", () => {
    const fact = m.facts.find((f: Fact) => f.type === "rainRangeOf");
    // 作り物の 12/6 の雨は 6mm。表は 305 日のうち 42 日、真ん中の半分は 2〜20.25mm、上の 1 割は 39.75mm から
    expect(fact).toMatchObject({ ok: true, claim: { v: 6, 位置: ["最近5年のこの時季の、1mm以上の雨の日はおよそ7日に1日（305日のうち42日）", "最近5年のこの時季の雨の日の中では、真ん中あたりの量。雨の日の真ん中の半分は2〜20.3mm、多い方の1割は39.8mmより多い日"] } });
    expect(text).toContain('（rainRangeOf）：{"位置":["最近5年のこの時季の、1mm以上の雨の日はおよそ7日に1日');
    const state = (s: string) => laterOf(s, m).state;
    expect(state("最近5年のこの時季の雨の日の中では、真ん中あたりの量です")).toBe("ok");
    expect(state("最近5年のこの時季の雨の日の中では、とくに多い方の量です")).toBe("bad");
    expect(state("最近5年のこの時季の雨の日の中で、どの日よりも多い量です")).toBe("bad");
    expect(state("この時季の雨の日の中では、真ん中あたりの量です"), "いつの物かを略した").toBe("bad");
    expect(state("最近5年のこの時季の、1mm以上の雨の日は、およそ7日に1日です")).toBe("ok");
    expect(state("最近5年のこの時季の、1mm以上の雨の日は、およそ5日に1日です")).toBe("bad");
    expect(state("最近5年のこの時季の雨の日としては、ふつうの量です")).toBe("bad");
  });
  it("寒暖差・日照・湿りの、最近5年のこの時季の中の位置を材料に入れる（湿りは 24 時間の露点から）", async () => {
    const spread = m.facts.filter((f: Fact) => f.type === "seasonSpreadOf");
    expect(spread.map((f: { claim: { item: string; v: number; 位置: string } }) => [f.claim.item, f.claim.v, f.claim.位置])).toEqual([
      ["range", 10.6, "最近5年のこの時季の中では、真ん中あたり。この日 10.6℃、真ん中の半分は9.4〜12.3℃"],
      ["sun", 5, "最近5年のこの時季の中では、真ん中あたり。この日 5.0時間、真ん中の半分は4.9〜9.0時間"],
      ["dew", 5, "最近5年のこの時季の中では、真ん中あたり。この日 5.0℃、真ん中の半分は0.9〜6.6℃"],
    ]);
    expect(text).toContain("空気の湿り（露点の一日の平均）の、最近5年のこの時季（同じ月日の前後15日）の中の位置（seasonSpreadOf）：");
  });
  it("記事の検査：寒暖差・日照・湿りの位置を材料の値で確かめる", () => {
    const claim = (item: string, v: number, place: unknown, zero: unknown = null) => ({ type: "seasonSpreadOf", ok: true, claim: { item, v, days: 155, place, zero } });
    const data = { ...m, facts: [claim("range", 3.2, { step: "lowest", middle: [9.2, 12.3], beyond: true }), claim("sun", 0, null, { n: 7, every: 22 }), claim("dew", 7.5, { step: "high", middle: [1.5, 7.4], beyond: false })] };
    const state = (s: string) => laterOf(s, data).state;
    expect(state("寒暖差は、最近5年のこの時季の中では、とくに小さい方です")).toBe("ok");
    expect(state("寒暖差は、最近5年のこの時季の中で、どの日よりも小さい値でした")).toBe("ok");
    expect(state("寒暖差は、最近5年のこの時季の中では、大きい方です")).toBe("bad");
    expect(state("寒暖差は、この時季の中では小さい方です"), "いつの物かを略した").toBe("bad");
    expect(state("寒暖差は、最近5年のこの時季の中では、ふつうです")).toBe("bad");
    expect(state("空気は、最近5年のこの時季の中では、湿った方です")).toBe("ok");
    expect(state("空気は、最近5年のこの時季の中では、とくに湿った方です")).toBe("bad");
    expect(state("空気は、最近5年のこの時季の中では、乾いた方です")).toBe("bad");
    expect(state("最近5年のこの時季の、日照が0時間の日は、およそ22日に1日です")).toBe("ok");
    expect(state("最近5年のこの時季の、日照が0時間の日は、およそ10日に1日です")).toBe("bad");
    expect(state("日照は、最近5年のこの時季の中では、短い方です"), "0 時間の日は割合で言う").toBe("bad");
    expect(state("寒暖差も日照も、最近5年のこの時季の中では小さい方です"), "1 文に 2 つは読めないので印").toBe("unread");
  });
  it("季節の始まり：この日に言えることだけを材料に出し、無い日は無いと書く", async () => {
    expect(fact("seasonFirstOf")).toMatchObject({ ok: true, claim: { 言えること: "この日に当たる物は無い" } });
    const none = await go(web((u) => (u.pathname === "/api/season-history" ? new Response("", { status: 404 }) : null)));
    expect(textOf(none)).toContain("（seasonFirstOf）：分からない（1978年からの表が取れていない）");
  });
  it("季節の始まり：材料の文（今年はじめて・今季（この冬）はじめて・はじめて3日続いた・何日ぶり）", () => {
    // 1978 年から、ふだんの日は最高 20・最低 10。書いた日だけ別の値
    const said = (date: string, over: Record<string, { max?: number; min?: number }>) => {
      const day = (year: number, start: 12 | 3 | 6 | 9, md: string) => { const o = over[dateIn(year, start, md)!]; return [md, o?.max ?? 20, o?.min ?? 10, 15, 0]; };
      const history = ([12, 3, 6, 9] as const).map((start) => ({ start, years: Array.from({ length: 50 }, (_, i) => 1977 + i).map((year) => ({ year, days: seasonGrid(start).filter((md) => dateIn(year, start, md)).map((md) => day(year, start, md)) })) }));
      const f = factsOf({ station: "47893", date, days: [], hours: [], fetchedAt: NOW, normals: null, history } as unknown as Parameters<typeof factsOf>[0]).find((x) => x.type === "seasonFirstOf")!;
      return (f as unknown as { claim: { 言えること: unknown } }).claim.言えること;
    };
    expect(said("2026-04-11", { "2026-04-11": { max: 27 } })).toEqual(["夏日（最高25℃以上）は、今年はじめて（1月1日から数えて）。1978年からの49年の中で、早い方から1番目"]);
    expect(said("2026-12-12", { "2026-12-10": { min: 4 }, "2026-12-11": { min: 4 }, "2026-12-12": { min: -1 } })).toEqual([
      "冬日（最低0℃未満）は、今季（この冬）はじめて（8月1日から数えて）。1978年からの49年の中で、早い方から1番目",
      "最低5℃未満の日が、今季（この冬）はじめて3日続いた",
    ]);
    expect(said("2026-12-08", { "2026-10-27": { max: 25 }, "2026-12-08": { max: 26.7 } })).toEqual(["夏日（最高25℃以上）は、42日ぶり（前は10月27日）"]);
    expect(said("2026-12-08", { "2026-11-25": { max: 25 }, "2026-12-08": { max: 26.7 } }), "13日ぶりは言わない").toBe("この日に当たる物は無い");
  });
  it("記事の検査：季節の始まりを材料の値で確かめる", () => {
    const line = (id: string, side: string, o: object) => ({ id, side, from: side === "cold" ? "2026-08-01" : "2026-01-01", hit: true, first: false, firstRun: false, ago: null, order: null, ...o });
    const at = (date: string, ...lines: object[]) => (s: string) => laterOf(s, { ...m, date, facts: [{ type: "seasonFirstOf", ok: true, claim: { lines } }] }).state;
    const winter = at("2026-12-20", line("winterDay", "cold", { first: true, order: { early: 7, late: 41, years: 49, same: 2, left: 0 } }), line("min5", "cold", { firstRun: true, ago: { days: 1, last: "2026-12-19" } }), line("summerDay", "warm", { hit: false, first: null, firstRun: null }));
    expect(winter("この冬はじめての冬日になりました")).toBe("ok");
    expect(winter("今年はじめての冬日になりました"), "寒い側は今季").toBe("bad");
    expect(winter("この冬はじめての冬日で、1978年からの49年の中で早い方から7番目です")).toBe("ok");
    expect(winter("この冬はじめての冬日で、1978年からの49年の中で早い方から3番目です")).toBe("bad");
    expect(winter("この冬はじめての冬日で、早い方から7番目です"), "いつからかを略した").toBe("bad");
    expect(winter("最低気温5℃未満の日が、今季はじめて3日続きました")).toBe("ok");
    expect(winter("最低気温が5℃を下回ったのは、今季はじめてです")).toBe("bad");
    expect(winter("今年はじめての夏日です"), "当てはまらない日").toBe("bad");
    const autumn = at("2026-11-21", line("min5", "cold", { first: true, order: { early: 22, late: 25, years: 49, same: 3, left: 0 } }), line("winterDay", "cold", { first: null }));
    expect(autumn("最低気温が5℃を下回ったのは、今季はじめてです")).toBe("ok");
    expect(autumn("最低気温が5℃を下回ったのは、この冬はじめてです"), "11 月").toBe("bad");
    expect(autumn("今季はじめての冬日です"), "期間に値の無い日がある").toBe("gap");
    const warm = at("2026-12-08", line("summerDay", "warm", { ago: { days: 42, last: "2026-10-27" } }));
    expect(warm("42日ぶりの夏日です")).toBe("ok");
    expect(warm("30日ぶりの夏日です")).toBe("bad");
  });
  describe("一日の中の天気の移り変わり", () => {
    /** 1 字が 1 時間：晴・曇・雨（0.0mm）・大（雨 8.0mm）・雷（雷雨 8.0mm）・？（記録なし）。前の日の行も渡す。 */
    const skyFor = (pat: string) => {
      const row = (date: string, n: number, c: string) => ({ date, n, type: "actual", provider: "JMA", raw: {}, quality: {}, weather: { 晴: "晴れ", 曇: "曇", 雨: "雨", 大: "雨", 雷: "雷電" }[c], rain: c === "大" || c === "雷" ? 8 : 0 }) as unknown as WeatherRow;
      const hours = [...Array.from({ length: 24 }, (_, i) => row("2026-12-05", i + 1, "雨")), ...[...pat].map((c, i) => row(DATE, i + 1, c))];
      return factsOf({ station: "47893", date: DATE, days: [], hours, fetchedAt: NOW, normals: null }).find((f) => f.type === "skyFlowOf")!;
    };
    it("その日の 24 時間だけを、時刻の順に並べる。塊の中の短い雨・雷・弱い雨の印・変わり目を落とさない", () => {
      expect(skyFor(`${"晴".repeat(10)}曇${"曇".repeat(3)}雷大${"曇".repeat(4)}晴${"雨".repeat(3)}`)).toMatchObject({
        ok: true,
        claim: { form: "order", 形: "順に変わる", 並び: ["晴れ1〜10時", "くもり11〜20時（間に雨15〜16時、雷の記録15時）", "変わり目の晴れ21時", "雨22〜24時（0.5mm以上の1時間は無い）"] },
      });
    });
    it("記録の無い時刻があれば、形は分からないと書き、その時刻を並びに出す", () => {
      expect(skyFor(`${"晴".repeat(10)}？${"晴".repeat(13)}`)).toMatchObject({ claim: { 形: "分からない（記録の無い時刻がある）", 並び: ["晴れ1〜10時", "記録なし11時", "晴れ12〜24時"] } });
      expect(skyFor("？".repeat(24))).toMatchObject({ ok: false, why: "天気の記録が無い" });
    });
    it(".txt には形と並びだけを出す", () => {
      const line = text.split("\n").find((l) => l.includes("（skyFlowOf）"))!;
      expect(line).toContain('{"形":"一日同じ","並び":["くもり1〜24時"]}');
    });
  });
  describe("この月のここまでの割合と、いちばん多かった天気", () => {
    /** 12/1 からの並び。1 字が 1 日：晴＝晴れ・雨＝雨 10.0mm・小＝雨 9.9mm・無＝行が無い・概＝概況がまだ。11/30 は大雨（前の月は数えない）。 */
    const factsFor = (pat: string) => {
      const row = (date: string, rain: number, dayWeather?: string) => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, unpublished: [], max: 15, min: 5, rain, sun: 5, dayWeather }) as unknown as WeatherRow;
      const days = [...pat].flatMap((c, i) => (c === "無" ? [] : [row(`2026-12-${String(i + 1).padStart(2, "0")}`, c === "雨" ? 10 : c === "小" ? 9.9 : 0, c === "概" ? undefined : c === "晴" ? "晴後雨" : "雨")]));
      const facts = factsOf({ station: "47893", date: `2026-12-${String(pat.length).padStart(2, "0")}`, days: [row("2026-11-30", 80, "雨"), ...days], hours: [], fetchedAt: NOW, normals: null });
      return Object.fromEntries(["shareOf", "tallyKinds"].map((k) => [k, facts.find((f) => f.type === k)]));
    };
    it("月の初めの日から数える（前の月の日は入れない）。10.0mm は数え、9.9mm は数えない", () => {
      const f = factsFor("晴晴晴晴小雨雨晴");
      expect(f.shareOf).toMatchObject({ ok: true, from: "2026-12-01", claim: { n: 2, expected: 8, unknownDays: 0, among: 0.25, whole: { lo: 0.25, hi: 0.25 } }, said: ["10mm以上の雨の日は、この8日間では2日"] });
      expect(f.tallyKinds).toMatchObject({ ok: true, claim: { 晴れ: 5, くもり: 0, 雨: 3, 雪: 0, unknownDays: 0, expected: 8 }, said: ["この8日間でいちばん多かったのは、晴れの日（5日）"] });
    });
    it("欠けた日は「少なくとも」。いちばんが欠けた日で変わりうるときは、日数だけで文は無い", () => {
      const f = factsFor("晴晴晴晴無雨雨概");
      expect(f.shareOf).toMatchObject({ claim: { n: 2, expected: 8, unknownDays: 1 }, said: ["10mm以上の雨の日は、8日のうち少なくとも2日（1日は記録なし）（速報値を含む）"] }); // 概況がまだの日は確定前
      expect(f.tallyKinds).toMatchObject({ claim: { 晴れ: 4, 雨: 2, unknownDays: 2 } });
      expect(f.tallyKinds).not.toHaveProperty("said");
    });
    it("確定前の日があれば、速報値を含むと添える", () => {
      const days = ["2026-12-01", "2026-12-02"].map((date) => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, unpublished: [], max: 15, min: 5, rain: 12, sun: 5, dayWeather: "雨" }) as unknown as WeatherRow);
      const facts = factsOf({ station: "47893", date: "2026-12-02", days, hours: [], fetchedAt: Date.parse("2026-12-03T00:00:00Z"), normals: null });
      expect(facts.find((f) => f.type === "shareOf")).toMatchObject({ said: ["10mm以上の雨の日は、この2日間では2日（速報値を含む）"] });
    });
    it("月の初めの日は、割合の文を出さない。7 日より短ければ、いちばんを言わない", () => {
      expect(factsFor("雨").shareOf).toMatchObject({ claim: { n: 1, expected: 1 } });
      expect(factsFor("雨").shareOf).not.toHaveProperty("said");
      expect(factsFor("晴晴晴晴晴晴").tallyKinds).not.toHaveProperty("said");
    });
    it(".txt には言葉と日数だけを出し、割合の小数は出さない（数の照らしが何でも通さないように）", () => {
      const line = text.split("\n").find((l) => l.includes("（shareOf、12/1から）"))!;
      expect(line).toContain('言葉：10mm以上の雨の日は、この6日間では一度もありませんでした ／ {"n":0,"expected":6,"unknownDays":0}');
    });
  });
  it("分からない物は、わけを付けてそのまま出す", () => {
    expect(fact("seasonTempClaimOf")).toEqual({ type: "seasonTempClaimOf", of: "最高気温の、季節の中の位置", ok: false, why: "normalGap" });
    expect(text).toContain("（seasonTempClaimOf）：分からない（normalGap）");
  });
});

describe("予報とモデル", () => {
  it("前の日 17 時の気象庁の電文から、その日の分だけ。17 時の発表が無ければ、ほかの時刻で代えない", () => {
    expect(m.forecast).toMatchObject({ issuedAt: "2026-12-05T17:00+09:00", weather: "くもり　時々　雨", max: 20, min: 15, pop: [{ hour: 0, v: 10 }, { hour: 6, v: 16 }, { hour: 12, v: 22 }, { hour: 18, v: 28 }] });
    expect(m.forecast.threeHourly.temp.length).toBe(8);
    const place = { area: "390010", point: "74182" };
    expect(forecastOf({ ...HISTORY, issues: HISTORY.issues.filter((i) => i.issue_id === "asa") }, DATE, place)).toBeNull();
  });
  it("モデルは 1〜24 時（24 時は次の日の 0 時）。値の無い欄は欠け", () => {
    expect(m.models.icon_global.temp).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    expect(m.models.jma_gsm.radiation).toBeNull();
    expect(m.missing).toEqual([{ what: "モデルの計算 jma_gsm の radiation", why: "値が無い" }]);
    expect(modelOf({ hourly: { time: [] } }, DATE).temp).toBeNull();
  });
  it("モデルの取れる回数の上限に当たったら、続けて聞かず、欠けにして材料は作る", async () => {
    const w = web((u) => (u.host.includes("open-meteo") ? new Response("", { status: 429 }) : null));
    const x = await go(w);
    expect(w.asked.filter((u) => u.host.includes("open-meteo")).length).toBe(1);
    expect(x.models.icon_global).toBeNull();
    expect(x.missing.filter((y: { why: string }) => y.why.includes("429")).length).toBe(4);
    expect(textOf(x)).toContain("気温℃ icon_global 1〜24時: 取れていない");
  });
  it("アプリの場所を渡さなければ、予報は欠け（材料は作る）", async () => {
    const x = await go(web(), { appUrl: "" });
    expect(x.forecast).toBeNull();
    expect(textOf(x)).toContain("予報(前日17時,気象庁)：取れていない");
  });
});

describe("書き出す", () => {
  const files = (dir: string): string[] => readdirSync(dir, { recursive: true, withFileTypes: true }).flatMap((f) => (f.isFile() ? [readFileSync(join(f.parentPath, f.name), "utf8")] : []));
  it("アプリの URL は、材料にも、残した物にも、ログにも出ない。もうある材料は上書きせず、作り直しでも天気図の行を残す", async () => {
    const out = mkdtempSync(join(tmpdir(), "material-"));
    const cache = mkdtempSync(join(tmpdir(), "material-cache-"));
    const logs: string[] = [];
    const w = web((u) => (u.pathname === "/api/normals" ? new Response("", { status: 404 }) : null));
    const args = [DATE, "--out", out, "--cache", cache];
    const o = { env: { WN_APP_URL: APP }, log: (s: string) => logs.push(s), now: NOW, get: w.get, wait: async () => {} };
    await main(args, o);
    expect(logs.join()).toContain("日ごとの平年値：取れない（HTTP 404）");
    for (const s of [...files(out), ...files(cache), ...logs]) expect(s).not.toContain("himitsu");
    await expect(main(args, o)).rejects.toThrow("もうある");
    const txt = join(out, "2026/12", `${DATE}.txt`);
    writeFileSync(txt, `${readFileSync(txt, "utf8")}天気図（09時）：前線が南岸にのびる。\n`);
    const before = w.asked.length;
    await main([...args, "--again"], o);
    expect(w.asked.slice(before).map((u) => u.pathname), "残した物は取り直さない").toEqual(["/api/normals"]);
    expect(chartOf(readFileSync(txt, "utf8"))).toBe("天気図（09時）：前線が南岸にのびる。");
  });
  it("記事の検査が、毎時の列と予報の言葉を読める", () => {
    const a = { date: DATE, view: "時間：x", title: ["a", "b"], hero: ["", "", "", ""], lead: "湿度と気圧と露点と風の雨", s: [], yo: { lead: "予報は「くもり時々雨」" }, end: "", calc: [], rows: ["hum", "pres", "dew", "wind"] };
    const fails = checkArticle(a, text).fail.map((f: { rule: string }) => f.rule);
    expect(fails).not.toContain("図");
    expect(fails).not.toContain("引用");
  });
});
