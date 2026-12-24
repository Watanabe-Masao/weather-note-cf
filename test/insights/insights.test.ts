// まとめの文の「気づきの候補」（shared/insights、README 7.5）。
// 高知の実データ（realData.ts：2026年10〜11月・2025年11月の実績と、2026-11-29 時点の予報）で確かめる。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { weatherGroupOf, weatherOf } from "../../shared/ids/weather";
import { dayInsights } from "../../shared/insightText";
import { type DayInput, glance, type Insight, P, pairInsights, type PairInput, pick, whereOf } from "../../shared/insights";
import { fitLine } from "../../shared/insights/month";
import type { WeatherRow } from "../../shared/types";
import { ROWS, TODAY } from "./realData";
import { mayWrite } from "../support/golden";
import { roleOf } from "../../shared/insights/roles";
import { withX1 } from "../support/x1";

const g = (d: string) => ROWS[d] ?? null;
const have = (r: WeatherRow | null): r is WeatherRow => r != null;
// 前後の日との比べの材料（X1、12/17 PR 5b）を付ける。実データには時間の行が無いので、今日を含む比べ（1〜T 時どうし）は作れない。
const dayIn = (d: string, today = TODAY): DayInput => withX1({ rest: null,
  date: d, today, row: g(d), prev: g(addDays(d, -1)), next: g(addDays(d, 1)), prevWeek: g(addDays(d, -7)), nextWeek: g(addDays(d, 7)),
  before: Array.from({ length: 30 }, (_, i) => g(addDays(d, i - 30))).filter(have), after: Array.from({ length: 30 }, (_, i) => g(addDays(d, i + 1))).filter(have),
});
// 今日（11/29）の比べには時間の行が要る（1〜T 時どうし、T は時計の 12 時半で 12）。今日・昨日・先週の日曜の 1〜12 時（11 時に山）。
const hr = (date: string, n: number, temp: number) => ({ date, n, type: "actual", provider: "JMA-amedas", raw: {}, quality: {}, temp }) as unknown as WeatherRow;
const upTo12 = (date: string, peak: number) => Array.from({ length: 12 }, (_, i) => hr(date, i + 1, i === 10 ? peak : peak - 4));
const todayIn = () => withX1({ ...dayIn(TODAY), x1: null }, { hours: { "2026-11-29": upTo12("2026-11-29", 14.5), "2026-11-28": upTo12("2026-11-28", 20.0), "2026-11-22": upTo12("2026-11-22", 13.0) } });
const week = (d: string) => [-3, -2, -1, 0, 1, 2, 3].map((k) => g(addDays(d, k)));
const pairIn = (t: string, c: string): PairInput => ({ target: t, compare: c, targetWeek: week(t), compareWeek: week(c), targetSky: weatherGroupOf(weatherOf(g(t)?.dayWeather)), compareSky: weatherGroupOf(weatherOf(g(c)?.dayWeather)) });
const kinds = (xs: Insight[]) => xs.map((i) => i.kind);
const of = (xs: Insight[], kind: string) => xs.find((i) => i.kind === kind);

const DAYS = ["2026-11-07", "2026-11-10", "2026-11-15", "2026-11-17", "2026-11-19", "2026-11-20", "2026-11-23", "2026-11-24", "2026-11-28", "2026-11-29"];
const PAIRS: [string, string][] = [["2026-11-29", "2025-11-15"], ["2026-11-29", "2025-11-29"], ["2026-11-28", "2025-11-28"], ["2026-11-24", "2025-11-24"], ["2026-11-23", "2025-11-23"],
  ["2026-11-20", "2025-11-21"], ["2026-11-15", "2025-11-15"], ["2026-11-10", "2025-11-10"], ["2026-11-09", "2025-11-09"], ["2026-11-28", "2026-11-21"]];
describe("1日の候補", () => {
  it("値が無ければ候補も無い", () => {
    expect(dayInsights({ ...dayIn("2026-11-29"), row: null })).toEqual([]);
  });
  it("昨日・先週と、明日・来週との比べは、いつも言う（今日の言い方。X1：昨日・先週とは 12 時までどうし、明日・来週とは予報どうし）", () => {
    const all = dayInsights(todayIn());
    expect(of(all, "day.flowBack")?.text).toBe("12時までの最高気温は昨日より5.5℃低い。先週の日曜（11/22）より1.5℃高い。");
    expect(of(all, "day.flowAhead")?.text).toBe("明日（11/30）の最高気温は、今日の予報と同じ見込み。来週の日曜（12/6）の最高気温は、今日の予報より7.1℃高い見込み。");
  });
  it("今日を含む比べは、時間の行が無いと作れない（表の日の最高どうしで代わりにしない）", () => {
    expect(of(dayInsights(dayIn(TODAY)), "day.flowBack")).toBeUndefined();
  });
  it("過ぎた日は「1日前・1週前」「1日後・1週後」と言い（#569 の言葉）、実績どうしなら「見込み」と言わない", () => {
    const all = dayInsights(dayIn("2026-11-19"));
    expect(of(all, "day.flowBack")?.text).toBe("最高気温は1日前より4.6℃低い。1週前の木曜（11/12）より3.8℃低い。");
    expect(of(all, "day.flowAhead")?.text).toBe("1日後（11/20）の最高気温は、この日より3.6℃低い。1週後の木曜（11/26）の最高気温は、この日より3.8℃低い。");
  });
  it("文の終わり：「高いの見込み」と言わない（12/1 の実機）。短い形のある候補は、数字が文と同じ", () => {
    const nums = (t: string) => t.match(/\d+(?:\.\d+)?/g) ?? [];
    for (const d of DAYS) {
      for (const i of dayInsights(dayIn(d))) {
        expect(i.text, i.text).not.toMatch(/(高い|低い)の見込み/);
        if (i.head) expect(i.head, i.head).not.toMatch(/(高い|低い)の見込み|。.+。/);
      }
    }
    for (const [t, c] of PAIRS) for (const i of pairInsights(pairIn(t, c))) if (i.rows) for (const r of i.rows) for (const x of nums(`${r.v}${r.d ?? ""}`)) expect(nums(i.text), `${i.kind} ${x}`).toContain(x);
  });
  it("1℃ 未満の差は数と一緒に「（ほぼ同じ）」（12/20 渡辺さん「数と一緒に言う」）", () => {
    expect(of(dayInsights(dayIn("2026-11-15")), "day.flowBack")?.text).toContain("最高気温は1日前より0.3℃低い（ほぼ同じ）。");
  });
  it("雨は必ず言う（気温の差より下に落ちない）。強風も", () => {
    expect(of(dayInsights(dayIn("2026-11-10")), "day.rain")).toMatchObject({ must: true, text: "雨が9.5mm、晴れ間もあり。" });
    expect(of(dayInsights(dayIn("2026-11-28")), "day.wind")).toMatchObject({ must: true, text: "強風（最大瞬間18.8m/s）。" });
    expect(pick(dayInsights(dayIn("2026-11-28")), "day").lead?.kind).toBe("day.wind");
  });
  it("次の日の朝の冷え込みは、今日と先の日だけ", () => {
    // 今日は、今の観測が明日の最低より高いときだけ「まで下がる」（shared/nextMorning.ts、保守 12/20 ⚠1）。今の観測が無ければ予報の値だけ。
    expect(of(dayInsights({ ...dayIn("2026-11-29"), nowTemp: 9.5 }), "day.nextMorning")?.text).toBe("明日の朝は4.0℃まで下がる見込み。");
    expect(of(dayInsights(dayIn("2026-11-29")), "day.nextMorning")?.text).toBe("明日の最低気温は4.0℃の見込み。");
    expect(of(dayInsights(dayIn("2026-11-22")), "day.nextMorning")).toBeUndefined();
  });
  it("先頭の1文は、今日（選んでいる日）のこと：先の日との比べは先頭にしない。見出しの形は判断1つ", () => {
    // 11/29：来週との差（7.1℃）が昨日との差（12 時までどうしで 5.5℃）より大きいが、先頭は先の日の話にしない。
    const p = pick(dayInsights(todayIn()), "day");
    expect(p.lead?.section).not.toBe("ahead");
    for (const d of DAYS) expect(pick(dayInsights(dayIn(d)), "day").lead?.section, d).not.toBe("ahead");
    expect(of(dayInsights(todayIn()), "day.flowAhead")?.head).toBe("来週の日曜（12/6）の最高気温は、今日の予報より7.1℃高い見込み。");
    // 昨日・先週の見出しは、差の大きい相手1つ
    expect(of(dayInsights(todayIn()), "day.flowBack")?.head).toBe("12時までの最高気温は、昨日より5.5℃低い。");
    // 明日との差があれば、見出しは明日（近い日を先に）
    expect(of(dayInsights(dayIn("2026-11-19")), "day.flowAhead")?.head).toBe("1日後（11/20）の最高気温は、この日より3.6℃低い。");
  });
  it("台風の文は先頭", () => {
    const p = pick(dayInsights({ ...dayIn("2026-11-28"), typhoon: "台風14号の強風域に入った日。" }), "day");
    expect(p.lead?.kind).toBe("day.typhoon");
  });
});

describe("1か月の中での位置と流れ", () => {
  it("最低気温がこの1か月でいちばん低い日（11/23、2.1℃）", () => {
    expect(of(dayInsights(dayIn("2026-11-23")), "day.monthRank.min")?.text).toBe("最低気温2.1℃は、前後1か月（44日分、先は7日先の予報まで）でいちばん低い見込み。");
    // 見出しの形は条件を下の小さい行に（改善レビュー R-08、12/10 渡辺さん A）。文（text）は条件まで含めたまま。
    // 集まりに先の 7 日の予報が入るので、見ている日が実績でも「見込み」（12/14 渡辺さん a、段2 完了審査 A の SA-C-03）。
    const rank = of(dayInsights(dayIn("2026-11-23")), "day.monthRank.min");
    expect(rank?.head).toBe("最低気温2.1℃は、前後1か月でいちばん低い見込み。");
    expect(rank?.note).toBe("前後1か月：44日分。先は7日先の予報まで");
  });
  it("1日前からの下がり幅・上がり幅が、この1か月でいちばん大きい日", () => {
    expect(of(dayInsights(dayIn("2026-11-29")), "day.monthStep")?.text).toBe("1日前からの下がり幅（6.3℃）は、この1か月でいちばん大きい見込み。");
    expect(of(dayInsights(dayIn("2026-11-28")), "day.monthStep")?.text).toBe("1日前からの上がり幅（8.0℃）は、この1か月でいちばん大きい。");
  });
  it("流れと、その中での位置", () => {
    expect(of(dayInsights(dayIn("2026-11-20")), "day.trend")?.text).toBe("この1か月、最高気温は1週間に約1.6℃ずつ下がってきた。この日はその流れより5.0℃低い。");
    expect(of(dayInsights(dayIn("2026-11-29")), "day.trend")?.text).toBe("この1か月、最高気温は1週間に約2.1℃ずつ下がってきた。今日はその流れに沿った気温の見込み。");
  });
  it("先の日の予報は、今日から7日先までしか順位に使わない", () => {
    // 12/13・12/14（14〜15日先）の最高 13.2・13.6 を入れると 11/29 の 16℃ は低いほうの順位が下がる。入れない。
    const x = dayIn("2026-11-29");
    expect(x.after.some((r) => r.date > addDays(TODAY, P.month.aheadDays))).toBe(true);
    const rank = of(dayInsights(x), "day.monthRank.max");
    expect(rank).toBeUndefined();
    expect(of(dayInsights(x), "day.trendAhead")?.facts.days).toBe(7);
  });
  it("前の日が20日に満たなければ、1か月の候補は出さない", () => {
    const x = dayIn("2026-11-29");
    expect(kinds(dayInsights({ ...x, before: x.before.slice(-19) })).filter((k) => k.startsWith("day.month") || k.startsWith("day.trend"))).toEqual([]);
  });
  it("直線の当てはめ：まっすぐな並びは傾きどおり・当てはまり1", () => {
    const f = fitLine([10, 12, 14, 16]);
    expect(f.slope).toBeCloseTo(2);
    expect(f.r2).toBeCloseTo(1);
    expect(f.next).toBeCloseTo(18);
  });
});

describe("比較の候補（主語は比較日）", () => {
  it("1文目：比較日の天気だけ。気温の差は言わない（差の 1 文はグラフの読み取りの 1 か所）", () => {
    const same = of(pairInsights(pairIn("2026-11-29", "2025-11-15")), "pair.sky")?.text;
    expect(same).toBe("2025/11/15（土）は、晴れでした（対象日も晴れの見込み）。");
    expect(of(pairInsights(pairIn("2026-11-15", "2025-11-15")), "pair.sky")?.text).toBe("2025/11/15（土）は、晴れでした（対象日は雨）。");
    for (const i of pairInsights(pairIn("2026-11-29", "2025-11-15")).filter((k) => k.kind.startsWith("pair."))) expect(i.text).not.toMatch(/最高気温|最低気温/);
  });
  it("見ている日の呼び方と日付の書き方は、外から受け取る（見出しと同じ）", () => {
    const x = { ...pairIn("2026-11-29", "2025-11-15"), targetName: "今日", compareLabel: "’25/11/15（土）" };
    expect(of(pairInsights(x), "pair.sky")?.text).toBe("’25/11/15（土）は、晴れでした（今日も晴れの見込み）。");
  });
  it("曜日が違えばいつも言う。同じなら言わない（前年同曜日・前週）", () => {
    expect(of(pairInsights(pairIn("2026-11-29", "2025-11-29")), "pair.weekday")?.text).toBe("曜日が違います（対象日は日曜、比較日は土曜）。");
    expect(of(pairInsights(pairIn("2026-11-20", "2025-11-21")), "pair.weekday")).toBeUndefined();
    expect(of(pairInsights(pairIn("2026-11-28", "2026-11-21")), "pair.weekday")).toBeUndefined();
  });
  it("祝日は片方だけのとき。振替休日は「祝日（休日）」と言わない", () => {
    expect(of(pairInsights(pairIn("2026-11-24", "2025-11-24")), "pair.holiday")?.text).toBe("比較日は振替休日などの休日、対象日は祝日ではありません。");
    expect(of(pairInsights(pairIn("2026-11-23", "2025-11-23")), "pair.holiday")).toBeUndefined();
  });
  it("対象日が予報で比較日が実績なら、そう言う", () => {
    expect(of(pairInsights(pairIn("2026-11-29", "2025-11-15")), "pair.quality")?.text).toBe("比較日は実績、対象日は予報です。");
    expect(of(pairInsights(pairIn("2026-11-28", "2025-11-28")), "pair.quality")).toBeUndefined();
  });
  it("片方だけ台風の日なら言う", () => {
    expect(of(pairInsights({ ...pairIn("2026-11-28", "2025-11-28"), typhoon: { target: false, compare: true } }), "pair.typhoon")?.text).toBe("比較日は台風の日です。");
    expect(of(pairInsights({ ...pairIn("2026-11-28", "2025-11-28"), typhoon: { target: true, compare: true } }), "pair.typhoon")).toBeUndefined();
  });
  it("雨の有無の違い、週の流れ", () => {
    const all = pairInsights(pairIn("2026-11-24", "2025-11-24"));
    expect(of(all, "pair.rain")?.text).toBe("比較日は雨が0.0mm、対象日は雨が16.0mmです。");
    expect(of(all, "week.trend")?.text).toBe("最高は7日とも比較日の週が高い。差は平均 4.4℃。");
  });
});

describe("選び方", () => {
  const days = Object.keys(ROWS).filter((d) => d >= "2026-11-01" && d <= "2026-11-29");
  it("境目を越えた候補と、必ず言う候補は、新たな視点のほかは1つも落ちない。新たな視点は点数の高い 2 件まで。同じ候補は2度出ない", () => {
    fc.assert(
      fc.property(fc.constantFrom(...days), (d) => {
        const all = dayInsights(dayIn(d));
        const p = pick(all, "day");
        const out = [...(p.lead ? [p.lead] : []), ...p.sections.flatMap((s) => s.items)];
        expect(new Set(out).size).toBe(out.length);
        // 先頭は新たな視点にしない（12/19 案 A）
        if (p.lead) expect(roleOf(p.lead.kind, d, d)).not.toBe("view");
        const over = all.filter((i) => i.must || i.score >= P.show);
        const isView = (i: (typeof all)[number]) => roleOf(i.kind, d, d) === "view";
        // 基本・即時は全部出る
        expect(out.filter((i) => !isView(i)).length).toBe(over.filter((i) => !isView(i)).length);
        // 新たな視点は 2 件まで、出なかった物はどれも出た物より点数が高くない
        const views = out.filter(isView);
        expect(views.length).toBe(Math.min(P.views, over.filter(isView).length));
        for (const left of over.filter((i) => isView(i) && !out.includes(i))) for (const v of views) expect(left.score).toBeLessThanOrEqual(v.score);
        for (const i of all) expect(i.score).toBeGreaterThanOrEqual(0), expect(i.score).toBeLessThanOrEqual(3.31);
      }),
    );
  });
  it("値を抜いても落ちない（どの値が無くても、候補が減るだけ）", () => {
    fc.assert(
      fc.property(fc.constantFrom(...days), fc.subarray(["max", "min", "rain", "sun", "windMax", "gust", "dayWeather"] as const), (d, drop) => {
        const x = dayIn(d);
        const row = { ...x.row! } as Record<string, unknown>;
        for (const k of drop) delete row[k];
        expect(() => pick(dayInsights({ ...x, row: row as unknown as WeatherRow }), "day")).not.toThrow();
      }),
    );
  });

  // 並びの固定：params.ts を変えたらここが変わる。書き直すときは UPDATE_GOLDEN=1、理由を PR に書く（comfort-golden と同じ）。
  const GOLDEN = join(__dirname, "pick-golden.json");
  const flat = (p: ReturnType<typeof pick>) => ({ lead: p.lead ? `${p.lead.kind}｜${p.lead.text}` : null, sections: Object.fromEntries(p.sections.map((s) => [s.section, s.items.map((i) => `${i.kind}｜${i.text}`)])) });
  const now = {
    days: Object.fromEntries(DAYS.map((d) => [d, flat(pick(dayInsights(dayIn(d)), "day"))])),
    pairs: Object.fromEntries(PAIRS.map(([t, c]) => [`${t} と ${c}`, flat(pick(pairInsights(pairIn(t, c)), "pair"))])),
  };
  it("実データの10日と10組で、選ばれる候補と文が変わらない", () => {
    if (mayWrite(GOLDEN, "UPDATE_GOLDEN")) writeFileSync(GOLDEN, JSON.stringify(now, null, 2) + "\n");
    expect(now).toEqual(JSON.parse(readFileSync(GOLDEN, "utf8")));
  });
});

describe("ひと目で見る面（その日の要約のカード）の文", () => {
  it("同じ候補から3文まで：1つ目は概要の先頭と同じ。残りはその日の候補を点数の高い順に", () => {
    const all = dayInsights(dayIn("2026-11-29"));
    const p = pick(all, "day");
    const g = glance(all, null);
    expect(g).toHaveLength(3);
    // 先頭が無い日（基本・即時が無く、新たな視点は先頭にしない：12/19 案 A）は、点数の高い順だけ
    const lead = p.lead ? [p.lead.head ?? p.lead.text] : [];
    expect(g.slice(0, lead.length)).toEqual(lead);
    const rest = p.sections.flatMap((s) => s.items).sort((a, b) => b.score - a.score);
    expect(g.slice(lead.length)).toEqual(rest.slice(0, 3 - lead.length).map((i) => i.text));
    // どの文も、概要に出ている文（カードだけの文を作らない）
    const shown = new Set([...lead, ...rest.map((i) => i.text)]);
    for (const t of g) expect(shown.has(t), t).toBe(true);
  });
  it("比較日があれば、2つ目に比べる条件でいちばん大事な1つ（曜日の違いなど）", () => {
    const day = dayInsights(dayIn("2026-11-29"));
    const g = glance(day, pairInsights(pairIn("2026-11-29", "2025-11-29")));
    expect(g).toHaveLength(3);
    expect(g[pick(day, "day").lead ? 1 : 0]).toBe("曜日が違います（対象日は日曜、比較日は土曜）。");
  });
  it("台風の文があれば先頭。候補が少なければ、ある分だけ。値が無ければ何も言わない", () => {
    expect(glance(dayInsights({ ...dayIn("2026-11-29"), typhoon: "台風14号の暴風域に入った。" }), null)[0]).toBe("台風14号の暴風域に入った。");
    expect(glance(dayInsights({ ...dayIn("2026-11-29"), row: null }), null)).toEqual([]);
    expect(glance(dayInsights(dayIn("2026-11-29")), null, 1)).toHaveLength(1);
  });
});

describe("文の数字が載っている面（押すと移る先）", () => {
  it("雨は雨・風、風は風、日差しは空・光、気温の話は気温。台風と、比較・発表と実績の文には無い", () => {
    expect([whereOf("day.rain"), whereOf("day.wind"), whereOf("day.sunshine"), whereOf("day.diurnal"), whereOf("day.flowBack"), whereOf("day.trend"), whereOf("day.monthRank.min")]).toEqual(["rain", "wind", "sky", "temp", "temp", "temp", "temp"]);
    expect([whereOf("day.typhoon"), whereOf("pair.sky"), whereOf("issue.hit"), whereOf("week.trend")]).toEqual([null, null, null, null]);
    // 実データの候補は、台風を除いてどれも移る先がある
    for (const i of dayInsights(dayIn("2026-11-24"))) expect(whereOf(i.kind), i.kind).not.toBeNull();
  });
});

describe("短い形（概要の項目の欄に並べる）", () => {
  const nums = (t: string) => (t.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  it("短い形の数字は、どれも文（text）か facts にある数字（文と同じ事実から作る）", () => {
    let seen = 0;
    for (let k = 0; k < 28; k++) {
      for (const i of dayInsights(dayIn(addDays("2026-11-02", k)))) {
        if (!i.rows) continue;
        seen++;
        const inText = new Set([...nums(i.text), ...Object.values(i.facts).filter((v): v is number => typeof v === "number")]);
        for (const r of i.rows) for (const v of nums(`${r.k} ${r.v} ${r.d ?? ""}`)) expect(inText.has(v), `${i.kind}: ${r.k} ${r.v} ${r.d ?? ""} ← ${i.text}`).toBe(true);
      }
    }
    expect(seen).toBeGreaterThan(60);
  });
  it("形：左に相手、右に値、添える一言。「最高」「最低」だけでなく「最高気温」「最低気温」と書く", () => {
    const all = dayInsights({ ...todayIn(), nowTemp: 9.5 });
    // どの行も「その日 − 今日」の差 1 つ（11/30 の向き。12/17 E4：数は差の 1 つ）。昨日は今日より高かった＝「今日より 5.5℃高い」（主語は昨日。符号で言わない：V09、12/18）。何時までの値かを名前に添える。
    expect(of(all, "day.flowBack")?.rows).toEqual([{ k: "昨日（12時まで）", v: "今日より 5.5℃高い", fc: false }, { k: "先週の日曜（11/22・12時まで）", v: "今日より 1.5℃低い", fc: false }]);
    expect(of(all, "day.flowAhead")?.rows?.[1]).toEqual({ k: "来週の日曜（12/6）", v: "今日の予報より 7.1℃高い", fc: true });
    expect(of(all, "day.nextMorning")?.rows).toEqual([{ k: "明日の朝", v: "4.0℃まで下がる", own: true, fc: true }]);
    for (const i of all) expect(`${i.text}${(i.rows ?? []).map((r) => r.k + r.v + (r.d ?? "")).join("")}`, i.kind).not.toMatch(/最高(?!気温)|最低(?!気温)/);
  });
});
