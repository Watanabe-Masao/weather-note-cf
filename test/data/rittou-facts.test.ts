// 空の読みもの「立冬」（第 8 話、下書き）の文の事実を、計算と平年値で照らす（shubun-facts ほかと同じ考え）。
// 文の言葉（「八割ほど」「三十分ほど」「一月の半ば」など）が指す範囲をここに置き、全地点・2025〜2027 年の立冬から先で成り立つことを見る。
import { describe, expect, it } from "vitest";
import { SOLAR_TERMS } from "../../shared/solarTerms";
import stationList from "../../shared/stations.json";
import { solarNoon, solarTimes, stationLatLon } from "../../shared/sunTimes";
import { termsOfYear } from "../../src/koyomi/koyomiNow";
import { addDays } from "../../src/reading/playFigs";
import { RITTOU, RITTOU_DAYS as D } from "../../src/reading/rittou";
import { edgeSeries, RETURNS, rittouTables, TERM_MARKS, warmBack } from "../../src/reading/rittouFigs";
import { RITTOU_READING } from "../../src/reading/RittouSheet";
import { refsOf, sentencesOf } from "../../src/reading/toji";
import { YEAR_NORMALS } from "../../src/reading/yearNormals";

type At = { lat: number; lon: number };
const YEARS = [2025, 2026, 2027];
/** 2028 年の暦要項はまだ無いので、日付を仮に置く（計算の値）。暦要項が入ったら、ここは使われなくなる。 */
const TEMP: Record<string, string> = { "2028大寒": "2028-01-20", "2028立春": D.risshun, "2028春分": D.shunbun };
const termDay = (y: number, ja: string) => termsOfYear(y)?.find((t) => t.ja === ja)?.date ?? TEMP[`${y}${ja}`]!;
const all = (stationList as { blockNo: string }[]).map((s) => stationLatLon(s.blockNo)!);
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const text = (id: string) => sentencesOf(RITTOU).find((x) => x.id === id)!.text.replace(/[\s\u200b]/g, "");
const within = (x: number, a: number, b: number) => x >= a && x <= b;
const first = <X,>(xs: readonly X[], f: (x: X) => number) => xs.reduce((a, b) => (f(b) < f(a) ? b : a));

/** 1 つの地点の、ある年の 7 月 1 日から次の年の 6 月 30 日まで。図の部品を通さずに数える。 */
function winter(y: number, at: At) {
  const from = `${y}-07-01`;
  const list = Array.from({ length: days(from, `${y + 1}-06-30`) + 1 }, (_, k) => {
    const date = addDays(from, k), { rise, set } = solarTimes(date, at.lat, at.lon);
    return { date, rise, set, len: set - rise, mid: (rise + set) / 2, noon: solarNoon(date, at.lon) };
  });
  const on = (date: string) => list[days(from, date)]!;
  const [f, r, t, k, s, e] = [termDay(y, "秋分"), termDay(y, "立冬"), termDay(y, "冬至"), termDay(y + 1, "大寒"), termDay(y + 1, "立春"), termDay(y + 1, "春分")].map(on) as [Day, Day, Day, Day, Day, Day];
  const after = list.slice(list.indexOf(r));
  const setTurn = first(list, (d) => d.set), riseTurn = first(list.slice(0, days(from, `${y + 1}-03-01`)), (d) => -d.rise);
  return {
    list, on, f, r, t, k, s, e, setTurn, riseTurn,
    setBack: after.find((d) => d.date > setTurn.date && d.set >= r.set)!,
    riseBack: after.find((d) => d.date > riseTurn.date && d.rise <= r.rise)!,
    /** 2 つの日のあいだの毎日（おわりの日の手前まで）、次の日との差（秒）。 */
    steps: (a: string, b: string, key: "mid" | "noon" | "len" | "set") => list.filter((d) => d.date >= a && d.date < b).map((d) => (on(addDays(d.date, 1))[key] - d[key]) * 60),
  };
}
type Day = { date: string; rise: number; set: number; len: number; mid: number; noon: number };
type Winter = ReturnType<typeof winter>;
const winters = YEARS.flatMap((y) => all.map((at) => winter(y, at)));
const span = (f: (w: Winter) => number) => { const v = winters.map(f); return [Math.min(...v), Math.max(...v)] as const; };
const inside = (f: (w: Winter) => number, a: number, b: number) => { const [x, y] = span(f); return x >= a && y <= b; };
const md = (date: string) => date.slice(5);
/** 冬をまたぐ月日の並べ方：1〜6 月をあとに。 */
const order = (w: readonly string[]) => [...w].sort((a, b) => (a < "07" ? 1 : 0) - (b < "07" ? 1 : 0) || a.localeCompare(b));
const sun = {
  /** 秋分からの道のりのうち、立冬までに済んだ割合。 */
  evening: (w: Winter) => (w.f.set - w.r.set) / (w.f.set - w.setTurn.set),
  morning: (w: Winter) => (w.r.rise - w.f.rise) / (w.riseTurn.rise - w.f.rise),
  midLow: (w: Winter) => first(w.list, (d) => d.mid),
  midHigh: (w: Winter) => first(w.list, (d) => -d.mid),
  noonLow: (w: Winter) => first(w.list, (d) => d.noon),
  noonHigh: (w: Winter) => first(w.list, (d) => -d.noon),
};
/** 昼の長さの合計がいちばん小さい、続いた 90 日の始まり。 */
const ninety = (w: Winter) => {
  const sum = (k: number) => w.list.slice(k, k + 90).reduce((a, d) => a + d.len, 0);
  return w.list[first(Array.from({ length: w.list.length - 90 }, (_, k) => k).filter((k) => w.list[k]!.date >= `${w.r.date.slice(0, 4)}-09-01` && w.list[k]!.date.slice(5) > "09"), sum)]!.date;
};

/** 計算の文の判定。名前は文の支えの id と同じ。 */
const SKY: Record<string, () => boolean> = {
  set_moves_more: () => inside((w) => w.f.set - w.r.set - (w.r.rise - w.f.rise), 15, 20),
  // 縮みながら、まん中は早い方へ（折り返しの手前まで、毎日）
  shrink_and_shift: () => winters.every((w) => w.steps(w.f.date, w.r.date, "len").every((x) => x < 0) && w.steps(w.f.date, addDays(w.r.date, -6), "mid").every((x) => x < 0)),
  mid_earliest: () => inside((w) => days(sun.midLow(w).date, w.r.date), 0, 5) && inside((w) => w.r.mid - sun.midLow(w).mid, 0, 0.2),
  eighty_and_half: () => inside(sun.evening, 0.75, 0.9) && inside(sun.morning, 0.36, 0.55),
  mid_later: () => winters.every((w) => w.steps(w.r.date, w.s.date, "mid").every((x) => x > 0) && w.steps(w.r.date, w.t.date, "len").filter((x) => x >= 0).length <= 1),
  // 冬至を待たずに折り返す。折り返しまで、早まる歩みはだんだん小さくなる
  set_turn_first: () => inside((w) => days(w.setTurn.date, w.t.date), 10, 25) && winters.every((w) => { const v = w.steps(w.r.date, w.setTurn.date, "set"); return v.every((x, k) => x < 0 && (k === 0 || x > v[k - 1]!)); }),
  rise_turn_late: () => inside((w) => days(w.t.date, w.riseTurn.date), 10, 25),
  over_double: () => inside((w) => (w.riseTurn.rise - w.r.rise) / (w.r.set - w.setTurn.set), 2.01, 7),
  noon_turn: () => inside((w) => days(sun.noonLow(w).date, w.r.date), 4, 5),
  thirty_later: () => inside((w) => days(w.s.date, sun.noonHigh(w).date), 5, 10) && inside((w) => sun.noonHigh(w).noon - sun.noonLow(w).noon, 29, 32) && winters.every((w) => w.steps(sun.noonLow(w).date, sun.noonHigh(w).date, "noon").every((x) => x > 0)),
  // 南の島（那覇・石垣島ほか、北緯 27 度より南）は冬至の前の日から 5 日あとまで。いちばん遅い北の町でも 1 月 13 日
  set_back: () => winters.every((w) => within(days(`${w.t.date.slice(0, 4)}-12-20`, w.setBack.date), 1, 24)) && YEARS.every((y) => ["47936", "47918"].every((no) => { const w = winter(y, stationLatLon(no)!); return within(days(w.t.date, w.setBack.date), -1, 3); })),
  length_back: () => inside((w) => Math.abs(w.s.len - w.r.len) * 60, 0, 60),
  both_thirty: () => inside((w) => w.s.set - w.r.set, 29, 32) && inside((w) => w.s.rise - w.r.rise, 29, 32),
  rise_back: () => winters.every((w) => within(Number(md(w.riseBack.date).replace("-", "")), 224, 316)),
  short_ninety: () => inside((w) => days(w.r.date, ninety(w)), -2, 1) && inside((w) => days(w.s.date, addDays(ninety(w), 89)), -1, 1) && inside((w) => days(w.r.date, w.s.date), 88, 89),
  daikan_evening: () => inside((w) => w.k.set - w.r.set, 9, 20),
  daikan_morning: () => inside((w) => w.k.rise - w.r.rise, 30, 47),
};
const dayNo = (m: string) => days("2027-01-01", `2027-${m}`);
/** 立冬の日が 11 月 7 日の年（2025・2026）と、8 日の年（2027）。 */
const DATES = ["11-07", "11-08"];
/** 気象庁の平年値（日最低気温、1991〜2020 年）が、秋にはじめて 10℃ を下回る日の前の日とその日。アプリは日最低の平年値を持たないので、日だけをここに置く（koyomi-head/ask-8/rittou/平年値の数え方_立冬_冷えこみ_結果.txt）。 */
const COLD = { 東京: "11-10", 高知: "11-15", 大阪: "11-17" };
const warm = DATES.flatMap((d) => YEAR_NORMALS.map(({ town, t }) => ({ town, t, from: dayNo(d), back: warmBack(t, dayNo(d)) })));
const HEAT: Record<string, () => boolean> = {
  // 初めて届いたあと、次の立冬の手前まで下回らない
  warm_back: () => warm.every(({ t, from, back }) => within(back, dayNo("04-13"), dayNo("05-06")) && t.slice(back, from + 1).every((v) => v >= t[from]!)),
  half_down: () => warm.every(({ t, from }) => within((Math.max(...t) - t[from]!) / (Math.max(...t) - Math.min(...t)), 0.45, 0.61)),
  cold_mornings: () => Object.values(COLD).every((d) => within(Number(d.slice(3)), 10, 20)),
};

describe("立冬の読みもの：空の計算と平年値", () => {
  it("くらべる日と本文の日時は、アプリの暦要項の写しと同じ。2028 年は、暦要項が入ったらそれと同じ", () => {
    expect(["秋分", "立冬", "冬至"].map((ja) => termsOfYear(2027)!.find((t) => t.ja === ja)!.date)).toEqual([D.shubun, D.rittou, D.toji]);
    expect(["立春", "春分"].map((ja) => termDay(2028, ja))).toEqual([D.risshun, D.shunbun]);
    const t = termsOfYear(2027)!.find((x) => x.ja === "立冬")!;
    const n = [t.date.slice(5, 7), t.date.slice(8, 10), t.at.slice(0, 2), t.at.slice(3, 5)].map(Number);
    expect(text("ko-2")).toBe(`2027年の立冬は、${n[0]}月${n[1]}日の${n[2]}時${n[3]}分（日本時間）です。`);
    const lon = (ja: string) => SOLAR_TERMS.find((x) => x.ja === ja)!.lon;
    expect([lon("立冬") - lon("秋分"), lon("冬至") - lon("立冬")]).toEqual([45, 45]);
    expect(text("ko-1b")).toContain("秋分と冬至のちょうど間");
    const list = termsOfYear(2027)!.map((x) => x.ja);
    expect(text("ku-x2")).toBe(`次の節気は、${list[list.indexOf("立冬") + 1]}です。`);
  });
  it("計算と平年値の文の判定", () => {
    expect(text("no-01")).toContain(`${all.length}地点の2025〜2027年`);
    expect(Object.entries({ ...SKY, ...HEAT }).flatMap(([id, ok]) => (ok() ? [] : [id]))).toEqual([]);
  }, 60_000);
  it("文の判定は、どれも試験にある。試験の判定は、どれも本文で使う", () => {
    const used = new Set(sentencesOf(RITTOU).flatMap((x) => (x.support ?? []).flatMap((u) => (u.type === "計算" ? [u.id] : []))));
    expect([...used].sort()).toEqual([...Object.keys(SKY), ...Object.keys(HEAT)].sort());
  });
  it("数と向きの言葉は、判定の数と同じ", () => {
    const has: [string, string][] = [
      ["in-1", "日の入りは、日の出よりも大きく"], ["sc-x3", "帯は縮んで"], ["sc-1", "縮みながら、時計の早い方へ"], ["sc-2", "一年でいちばん早い方に"], ["sc-3", "もう八割ほど来ました。朝は、いちばん遅い日の出まで、まだ四割から半分ほど"],
      ["sc-4", "縮みながら、今度は遅い方へ"], ["sc-5", "早まる歩みがゆるみ、冬至を待たずに"], ["sc-8", "冬至を過ぎても、しばらく遅れつづけます"], ["sc-6", "朝が遅れる幅は、夕方が早まる幅の倍を超えます"], ["sc-9", "立冬の四、五日前"], ["sc-10", "立春を少し過ぎるまでに、三十分ほど遅く"],
      ["ki-1", "南の島では冬至のころ、北の町でも一月の半ば"], ["ki-2", "立春のころ"], ["ki-3", "三十分ほど遅い方へ移っています。夕方はもう立冬より遅く、朝はまだ立冬より遅い"], ["ki-4", "二月の終わりから三月の半ば"], ["ki-5", "七つの町の平年の気温をたどると、立冬のころの暖かさに戻るのは、四月の半ばから五月の初め"], ["ki-6", "まだ半分ほど"],
      ["ko-3", "いちばん昼の短い九十日は、立冬のころに始まり、立春のころに終わります"], ["ko-4", "ほとんど重なって"], ["ko-4b", "ほとんど重なる"], ["bu-10", "東京や大阪、高知で、一日のいちばん低い気温が、十一月の半ばに十度を下回り"], ["ku-1", "大寒のころ、同じ時刻の窓に、外の明るさが少し長く"], ["ku-2", "朝の窓は、まだ暗いまま"],
      // 資料の言葉（計算では出ない物）
      ["re-1", "二千二百年あまり前、秦の時代"], ["bu-3", "昔の暦の十月の亥の日"], ["bu-9", "同じ月の十日の夜"], ["bu-11", "二月十日に来て、十月十日に帰る"], ["bu-1", "今のおよそ十一月から、十二月の初め"],
    ];
    expect(has.filter(([id, w]) => !text(id).includes(w)).map(([id]) => `${id} ${text(id)}`)).toEqual([]);
    expect(RITTOU.title).toBe("先に暮れて、先に戻る");
    expect(RITTOU.questions.map((q) => q.a)).toEqual([/^南の島では冬至のころ、北の町でも一月の半ば/, /^いいえ。二月の終わりから三月の半ば/, /いちばん早い方に寄っていて、そこから遅い方へ/, /^いいえ。.*三十分ほど遅く/].map((r) => expect.stringMatching(r)));
  });
  it("補足の数：まん中の両端、早まる幅と遅れる幅、分に丸めた表とのずれ、最低気温の日", () => {
    const only = (f: (w: Winter) => string) => order([...new Set(winters.map(f))]);
    expect([only((w) => md(sun.midLow(w).date)), only((w) => md(sun.midHigh(w).date))]).toEqual([["11-03"], ["02-11", "02-12"]]);
    expect(text("no-04")).toContain("いちばん早いのは11月3日ごろ、いちばん遅いのは2月11日ごろで、差は31分ほど");
    expect(span((w) => sun.midHigh(w).mid - sun.midLow(w).mid).map(Math.round)).toEqual([31, 31]);
    const whole = (f: (w: Winter) => number) => span(f).map(Math.round).join("〜");
    expect(text("no-05")).toBe(`立冬のあと、日の入りが早まる幅は${whole((w) => w.r.set - w.setTurn.set)}分、日の出が遅れる幅は${whole((w) => w.riseTurn.rise - w.r.rise)}分です。`);
    const early = winters.flatMap((w) => [
      days(w.list.find((d) => d.date > w.setTurn.date && Math.round(d.set) >= Math.round(w.r.set))!.date, w.setBack.date),
      days(w.list.find((d) => d.date > w.riseTurn.date && Math.round(d.rise) <= Math.round(w.r.rise))!.date, w.riseBack.date),
    ]);
    expect([Math.min(...early), Math.max(...early)]).toEqual([0, 2]);
    expect(text("no-02")).toContain("1〜2日早く同じ時刻が並ぶ");
    const n = (w: keyof typeof COLD) => Number(COLD[w].slice(3));
    expect(text("no-07")).toContain(`東京11月${n("東京")}日、高知${n("高知")}日、大阪${n("大阪")}日。`);
  }, 60_000);
});

describe("立冬の読みもの：図と表", () => {
  it("図 1 の数は、図を通さない数えと同じ（7 つの町、2027 年）", () => {
    expect(TERM_MARKS.map(([w, k]) => [w, addDays(D.shubun, k)])).toEqual([["秋分", D.shubun], ["立冬", D.rittou], ["冬至", D.toji], ["立春", D.risshun], ["春分", D.shunbun]]);
    for (const { town, blockNo } of YEAR_NORMALS) {
      const s = edgeSeries(stationLatLon(blockNo)!), w = winter(2027, stationLatLon(blockNo)!);
      expect([s.setTurn, s.riseTurn, s.setBack, s.riseBack].map((k) => s.days[k]!.date), town).toEqual([w.setTurn, w.riseTurn, w.setBack, w.riseBack].map((d) => d.date));
      expect([s.days[0]!.date, s.days.at(-1)!.date, s.days.length]).toEqual([D.shubun, D.shunbun, 180]);
    }
  });
  it("図 2 の幅の両端は、全地点・3 年の計算と、7 つの町の平年値の両端と同じ。言葉も合う", () => {
    const ends = (f: (w: Winter) => string) => { const v = order(winters.map(f)); return [v[0], v.at(-1)]; };
    expect(RETURNS.map((r) => [r.name, r.from, r.to])).toEqual([
      ["夕方", ...ends((w) => md(w.setBack.date))],
      ["昼の長さ", ...ends((w) => md(w.s.date))], // 立春の日（2026 年の冬は 2 月 4 日、2025 年と 2027 年も同じ）
      ["朝", ...ends((w) => md(w.riseBack.date))],
      ["暖かさ", ...[Math.min(...warm.map((x) => x.back)), Math.max(...warm.map((x) => x.back))].map((k) => md(addDays("2027-01-01", k)))],
    ]);
    expect(RETURNS.map((r) => r.words)).toEqual(["冬至のころ〜1月半ば", "立春のころ", "2月の終わり〜3月半ば", "4月半ば〜5月初め（7つの町）"]);
  });
  it("補足の表は、原稿の表と同じ。立春の表とのちがい（11 月 7 日の値）も、注の言葉どおり", () => {
    expect(rittouTables()).toEqual({
      sun: [["網走", "1/12", "2/26"], ["札幌", "1/11", "2/26"], ["東京", "1/4", "3/3"], ["大阪", "1/3", "3/4"], ["高知", "1/2", "3/5"], ["那覇", "12/24", "3/12"], ["石垣島", "12/21", "3/14"]],
      warm: [["網走", "6.0℃", "4/24"], ["札幌", "7.2℃", "4/16"], ["東京", "13.9℃", "4/13"], ["大阪", "15.4℃", "4/16"], ["高知", "15.8℃", "4/15"], ["那覇", "23.4℃", "5/5"], ["石垣島", "24.3℃", "4/25"]],
    });
    const [a, b] = [warm.slice(0, 7), warm.slice(7)] as const;
    const heat = a.map((x, k) => x.t[x.from]! - b[k]!.t[b[k]!.from]!), late = a.map((x, k) => x.back - b[k]!.back);
    expect([Math.min(...heat), Math.max(...heat), Math.min(...late), Math.max(...late)]).toEqual([1, 3, 1, 2]);
  });
});

describe("立冬の読みもの：台帳と画面", () => {
  it("文の番号は重ならず、資料は全部どこかで使い、問いの答えは本文にある", () => {
    const ids = sentencesOf(RITTOU).map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...new Set(sentencesOf(RITTOU).flatMap((s) => refsOf(s)))].sort()).toEqual(RITTOU.sources.map((s) => s.id).sort());
    expect(RITTOU.questions.flatMap((q) => q.answers).filter((x) => !ids.includes(x))).toEqual([]);
  });
  it("記事が指す図と絵は、どれもシートにある", () => {
    const blocks = RITTOU.sections.flatMap((x) => x.blocks);
    expect(blocks.flatMap((x) => (x.k === "fig" ? [x.fig] : [])).sort()).toEqual(Object.keys(RITTOU_READING.figs).sort());
    expect(blocks.flatMap((x) => (x.k === "art" ? [x.art] : [])).sort()).toEqual(Object.keys(RITTOU_READING.art).sort());
  });
  it("一年のいつでも開けるので「今日・明日・昨日」を言わない。補足は 800 字まで", () => {
    const words = [...sentencesOf(RITTOU).map((s) => s.text), ...RITTOU.questions.flatMap((q) => [q.q, q.a])];
    expect(words.filter((t) => /今日|明日|昨日|きょう|あした|きのう/.test(t))).toEqual([]);
    expect(RITTOU.notes.reduce((n, x) => n + x.text.length, 0)).toBeLessThanOrEqual(800);
  });
});
