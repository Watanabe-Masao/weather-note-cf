// 冬至と日の長さ（shared/solarTerms.ts・shared/claims/solstice.ts・shared/words/solstice.ts、12/19 外部設計レビュー ST-01〜ST-12 と反証の試験 T01〜T24）。
// T14（描く範囲の外の点）・T21（上下の 1 分あたりの高さ）・T25・T26（幅と文字の大きさ）は図の試験なので、画面につなぐ PR で入れる。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SOLSTICE_SEARCH_DAYS, type SolsticeClaim, type SolsticeStage, type StageInput, type SunDay, extremeOf, shiftsOf, shownMinute, solsticeClaimOf, solsticeNowOf, splitOf, stageOf } from "../../shared/claims/solstice";
import { addDays } from "../../shared/dates";
import { clockOf } from "../../shared/dayParts";
import { MIDNIGHT_MARGIN_MIN, NAOJ_TERMS, TERM_ENGINE, TERM_SOURCES, type TermName, type TermSources, computedTermMs, nearSolstice, termOf } from "../../shared/solarTerms";
import { readSaid } from "../../shared/said";
import { type WordContext, type WordRule, judgeWord, sayOneOf } from "../../shared/words/rule";
import { SOLSTICE_MAIN, SOLSTICE_WORDS, SOLSTICE_WORDS_BY_ID, type SolsticeInput, shiftSpeech, sunSaid } from "../../shared/words/solstice";

const KOCHI = "47893";
const ok = (base: string, src?: TermSources): SolsticeInput => {
  const c = solsticeClaimOf(base, KOCHI, src);
  if (c.kind !== "ok") throw new Error(`${base}: ${c.why}`);
  return c;
};
const ctx = (i: SolsticeInput): WordContext => ({ baseDate: i.base });
const main = (i: SolsticeInput, c = ctx(i)) => {
  const r = sayOneOf(SOLSTICE_MAIN, SOLSTICE_WORDS_BY_ID, i, c);
  return r.kind === "accepted" ? r.text : null;
};
const said = (i: SolsticeInput) => {
  const r = sayOneOf(SOLSTICE_MAIN, SOLSTICE_WORDS_BY_ID, i, ctx(i));
  const more = sunSaid(i);
  return r.kind === "accepted" && more ? { id: r.wordId, text: r.text, note: readSaid(more.note), speech: readSaid(more.speech) } : null;
};
const hitsOf = (i: SolsticeInput, c = ctx(i)) => SOLSTICE_WORDS.filter((r) => judgeWord(r, i, c).verdict === "satisfied").map((r) => r.id);
const jst = (ms: number) => new Date(ms + 9 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");

describe("暦の正本（ST-04・ST-07、T07〜T10）", () => {
  it("T10 暦要項の 2024〜2027 年の 16 個は、計算と 2 分以内（4 年分で確かめた幅。すべての年の保証ではない）", () => {
    for (const [y, row] of Object.entries(NAOJ_TERMS))
      for (const [t, v] of Object.entries(row)) {
        const ms = computedTermMs(+y, t as TermName)!;
        const table = Date.parse(`${v.replace(" ", "T")}:00+09:00`);
        expect(Math.abs(ms - table), `${y} ${t}`).toBeLessThanOrEqual(2 * 60_000);
      }
  });
  it("T07 表のある年は表をそのまま出す（2024 年の冬至：暦要項 18:21、計算 18:20）", () => {
    expect(jst(computedTermMs(2024, "winter")!)).toBe("2024-12-21 18:20");
    expect(termOf(2024, "winter")).toMatchObject({ source: "naoj", date: "2024-12-21", at: "18:21" });
  });
  it("T08 表のある年は、0 時の近くでも表の日付（2025 年の冬至 0:03）", () => {
    expect(termOf(2025, "winter")).toMatchObject({ source: "naoj", date: "2025-12-22", at: "00:03" });
    const table = { 2030: { ...NAOJ_TERMS[2027]!, winter: "2030-12-22 00:01" } };
    expect(termOf(2030, "winter", { ...TERM_SOURCES, table })).toMatchObject({ source: "naoj", date: "2030-12-22" });
  });
  it(`T09 表の無い年で、計算が 0 時の前後 ${MIDNIGHT_MARGIN_MIN} 分なら日付を決めず、札を出さない`, () => {
    const at = (hm: string): TermSources => ({ table: {}, compute: () => Date.parse(`2030-12-22T${hm}:00+09:00`) });
    expect(termOf(2030, "winter", at("00:01"))!.date).toBeNull();
    expect(termOf(2030, "winter", at("23:59"))!.date).toBeNull();
    expect(termOf(2030, "winter", at("00:03"))).toMatchObject({ source: "computed", date: "2030-12-22" });
    const c = solsticeClaimOf("2030-12-20", KOCHI, at("00:01"));
    expect(c.kind === "none" && c.why).toBe("undetermined");
  });
  it("表に無い年は計算（2028 年の冬至）。出どころに道具と版", () => {
    expect(termOf(2028, "winter")).toMatchObject({ source: "computed", date: "2028-12-21", ref: TERM_ENGINE });
  });
  it("T24 道具の版は package.json の astronomy-engine と同じ", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { dependencies: Record<string, string> };
    expect(TERM_ENGINE).toContain(`astronomy-engine@${pkg.dependencies["astronomy-engine"]!.replace(/^[\^~]/, "")}`);
    expect(ok("2026-12-19").conds.engine).toBe(TERM_ENGINE);
  });
  it("T20 計算できない（失敗）なら主張を作らない", () => {
    const c = solsticeClaimOf("2030-12-20", KOCHI, { table: {}, compute: () => null });
    expect(c.kind === "none" && c.why).toBe("failed");
  });
});


const STATIONS = { 札幌: "47412", 東京: "47662", 高知: "47893", 那覇: "47936" } as const;
const YEARS = [2024, 2025, 2026, 2027] as const;
const probe = (st: string, y: number) => {
  const c = solsticeClaimOf(`${y}-12-20`, st);
  if (c.kind !== "ok") throw new Error(`${st} ${y}: ${c.why}`);
  return c;
};

describe("期間と年またぎ（判断 1、ST-05、R-08）", () => {
  it("高知 2026 年の期間は 12/8〜1/21（終わりの日を含む）。12/7 と 1/22 は出さない", () => {
    expect(probe(KOCHI, 2026).marks).toMatchObject({ from: "2026-12-08", to: "2027-01-21", switchDay: "2026-12-29", riseFlatFrom: "2027-01-04", riseFlatTo: "2027-01-13", riseDown: "2027-01-14" });
    expect(solsticeClaimOf("2026-12-07", KOCHI)).toMatchObject({ kind: "none", why: "outside" });
    expect(solsticeClaimOf("2027-01-22", KOCHI)).toMatchObject({ kind: "none", why: "outside" });
  });
  it("T05 1 月の基準日は前の年の冬至を見る。T06 12/31 から 1/1 で暦日の差が続く", () => {
    expect(ok("2027-01-02").solstice.date).toBe("2026-12-22");
    expect([ok("2026-12-31").days, ok("2027-01-01").days]).toEqual([9, 10]);
  });
  it("T19 地点が無ければ主張を作らない（別の地点で埋めない）", () => {
    expect(solsticeClaimOf("2026-12-19", "00000")).toMatchObject({ kind: "none", why: "noStation" });
  });
  it("T6 範囲の包含：探す範囲 ⊇ 図 ⊇ 期間（4 地点 × 4 年）", () => {
    for (const st of Object.values(STATIONS))
      for (const y of YEARS) {
        const c = probe(st, y);
        const first = c.series[0]!.date;
        const last = c.series[c.series.length - 1]!.date;
        expect(c.series).toHaveLength(2 * SOLSTICE_SEARCH_DAYS + 1);
        expect([first <= c.marks.figureFrom, c.marks.figureFrom <= c.marks.from, c.marks.to <= c.marks.figureTo, c.marks.figureTo <= last], `${st} ${y}`).toEqual([true, true, true, true]);
      }
  });
});

describe("T1 全日・全候補：4 地点 × 4 年の期間の毎日、主文はちょうど 1 つ。期間の外は主張を作らない（R-01・R-04）", () => {
  for (const [name, st] of Object.entries(STATIONS))
    for (const y of YEARS)
      it(`${name} ${y}`, () => {
        const m = probe(st, y).marks;
        for (let d = addDays(m.from, -3); d <= addDays(m.to, 3); d = addDays(d, 1)) {
          const c = solsticeClaimOf(d, st);
          if (d < m.from || d > m.to) {
            expect(c.kind, d).toBe("none");
            continue;
          }
          if (c.kind !== "ok") throw new Error(`${d}: ${c.why}`);
          expect(hitsOf(c), d).toHaveLength(1);
        }
      });
});

describe("高知 2026〜2027 年の時期の境目（統合審査 6 章の表）", () => {
  const at = (d: string) => said(ok(d))!;
  it("境目の日ごとの主文", () => {
    const want: [string, string][] = [
      ["2026-12-08", "sun.turn.before"],
      ["2026-12-21", "sun.turn.before"],
      ["2026-12-22", "sun.turn.day"],
      ["2026-12-23", "sun.turn.after.early"],
      ["2026-12-28", "sun.turn.after.early"],
      ["2026-12-29", "sun.turn.after.longer"],
      ["2027-01-03", "sun.turn.after.longer"],
      ["2027-01-04", "sun.turn.riseFlat"],
      ["2027-01-13", "sun.turn.riseFlat"],
      ["2027-01-14", "sun.turn.bothLonger"],
      ["2027-01-21", "sun.turn.bothLonger"],
    ];
    expect(want.map(([d]) => [d, at(d).id])).toEqual(want);
  });
  it("文・添える行・読み上げ（数は表示の時刻の差）", () => {
    expect(at("2026-12-19")).toEqual({
      id: "sun.turn.before",
      text: "昼はまだ短くなっていますが、日の入りはもう遅くなっています",
      note: "冬至まであと 3 日",
      speech: "12/5 ごろから今日まで、日の出は 10 分遅く、日の入りは 4 分遅く、昼の長さは 6 分短くなりました",
    });
    expect(at("2026-12-22").note).toBe("朝と夕方で、折り返す日が違います");
    expect(at("2026-12-23").speech).toBe("12/5 ごろから今日まで、日の出は 12 分遅く、日の入りは 5 分遅く、昼の長さは 7 分短くなりました");
    expect(at("2026-12-30").speech).toBe("冬至の 12/22 から今日まで、日の出は 4 分遅く、日の入りは 5 分遅く、昼の長さは 1 分長くなりました");
    expect([at("2027-01-08").text, at("2027-01-08").note]).toEqual(["日の出はいちばん遅いころです。このあと朝も早くなっていきます", "日の出は 7:11 のままです"]);
    expect(at("2027-01-18").speech).toBe("1/8 ごろから今日まで、日の出は 2 分早く、日の入りは 9 分遅く、昼の長さは 11 分長くなりました");
  });
  it("R-02 表示の昼は行ったり来たりする（12/21 9:55・12/22 9:56・12/23 9:55）。切り替えは、ずっと +1 分以上のままの最初の日", () => {
    const c = probe(KOCHI, 2026);
    const dl = (d: string) => c.series.find((x) => x.date === d)!.daylightShown;
    expect(["2026-12-21", "2026-12-22", "2026-12-23"].map(dl)).toEqual([595, 596, 595]);
    const sol = dl("2026-12-22");
    for (let d = c.marks.switchDay!; d <= c.marks.to; d = addDays(d, 1)) expect(dl(d) - sol, d).toBeGreaterThanOrEqual(1);
    expect(dl(addDays(c.marks.switchDay!, -1)) - sol).toBeLessThan(1);
  });
  it("札幌 2026 年：切り替えは表示の昼が戻ったあとの日（12/25 に +1 分、12/26 に 0 分）", () => {
    const c = probe(STATIONS.札幌, 2026);
    const dl = (d: string) => c.series.find((x) => x.date === d)!.daylightShown - c.solsticeDay.daylightShown;
    expect([dl("2026-12-25"), dl("2026-12-26")]).toEqual([1, 0]);
    expect(c.marks.switchDay).toBe("2026-12-27");
  });
  // 2026-12-21：那覇の座標を気象庁の位置（26°12.4′、前は 14.8 km 北の 26°20.4′）に直して、12/9〜1/24・1/17 から変わった。
  // 国立天文台の那覇の表（2027 年 1 月、26.2167°・127.6667°）も日の出 7:18 が 1/5〜1/21、1/22 に 7:17 で同じ。
  it("那覇 2026 年：期間は 12/8〜1/29（日の出が表示で早くなるのは 1/22）", () => {
    expect(probe(STATIONS.那覇, 2026).marks).toMatchObject({ from: "2026-12-08", riseFlatFrom: "2027-01-05", riseDown: "2027-01-22", to: "2027-01-29" });
  });
});

describe("T3 単調・T5 分けの足し算（R-09）", () => {
  it("日の入りは折り返しの後、日の出は折り返しの前後で、丸める前の値が単調（期間の中）", () => {
    for (const st of Object.values(STATIONS))
      for (const y of YEARS) {
        const c = probe(st, y);
        const s = c.series.filter((x) => x.date >= c.marks.figureFrom && x.date <= c.marks.to);
        for (let k = 1; k < s.length; k++) {
          const [a, b] = [s[k - 1]!, s[k]!];
          if (a.date >= c.setTurn.date) expect(b.set > a.set, `${st} ${b.date} 日の入り`).toBe(true);
          if (b.date <= c.riseTurn.date) expect(b.rise > a.rise, `${st} ${b.date} 日の出`).toBe(true);
          if (a.date >= c.riseTurn.date) expect(b.rise < a.rise, `${st} ${b.date} 日の出`).toBe(true);
        }
      }
  });
  it("T5 日の出の分＋日の入りの分＝昼の長さの分で、どれも表示の時刻の差（clockOf の時刻を引いた数と同じ）", () => {
    const toMin = (t: string) => +t.split(":")[0]! * 60 + +t.split(":")[1]!;
    for (const d of ["2026-12-19", "2026-12-30", "2027-01-18"]) {
      const i = ok(d);
      for (const s of Object.values(i.split)) {
        const from = i.series.find((x) => x.date === s.from)!;
        expect(s.morning + s.evening).toBe(s.day);
        expect(s.morning).toBe(toMin(clockOf(from.rise)) - toMin(clockOf(i.today.rise)));
        expect(s.evening).toBe(toMin(clockOf(i.today.set)) - toMin(clockOf(from.set)));
      }
    }
  });
  const speech = (...x: Parameters<typeof shiftsOf>) => readSaid(shiftSpeech(shiftsOf(...x)));
  it("読み上げ：0 分は「変わらず」、どちらも 0 なら「変わっていません」", () => {
    const d = (date: string, riseShown: number, setShown: number): SunDay => ({ date, rise: riseShown, set: setShown, daylight: setShown - riseShown, riseShown, setShown, daylightShown: setShown - riseShown });
    expect(speech("riseTurn", splitOf(d("2027-01-08", 431, 1034), d("2027-01-10", 431, 1036)))).toBe("1/8 ごろから今日まで、日の出は変わらず、日の入りは 2 分遅く、昼の長さは 2 分長くなりました");
    expect(speech("solstice", splitOf(d("2026-12-22", 426, 1022), d("2026-12-23", 426, 1022)))).toBe("冬至の 12/22 から今日まで、日の出と日の入りの時刻は変わっていません");
  });
});

describe("表示の分のいちばん（ST-03、T11〜T13・T16）", () => {
  const d = (date: string, setShown: number): SunDay => ({ date, rise: 400, set: setShown, daylight: setShown - 400, riseShown: 400, setShown, daylightShown: setShown - 400 });
  it("T11・T12 いちばんの分の日の集合（続いていなくても持つ）。T13 端なら atEdge", () => {
    expect(extremeOf([d("2026-12-01", 1018), d("2026-12-02", 1017), d("2026-12-03", 1018), d("2026-12-04", 1017), d("2026-12-05", 1019)], (x) => x.setShown, "min").dates).toEqual(["2026-12-02", "2026-12-04"]);
    expect(extremeOf([d("2026-12-01", 1016), d("2026-12-02", 1017)], (x) => x.setShown, "min").atEdge).toBe(true);
  });
  it("T16 表示の分は画面の時刻（clockOf）と同じ丸め", () => {
    for (const x of ok("2026-12-19").series) expect([clockOf(x.setShown), clockOf(x.riseShown)]).toEqual([clockOf(x.set), clockOf(x.rise)]);
    expect(shownMinute(1016.5)).toBe(1017);
  });
  it("高知の今季：日の入りの折り返しは 12/5 ごろ 16:57（12/3〜12/7 が同じ分）、日の出は 1/8 ごろ 7:11（1/4〜1/13）", () => {
    const c = probe(KOCHI, 2026);
    expect([c.setTurn.date, clockOf(c.setTurn.shown.minute), c.setTurn.shown.firstDate, c.setTurn.shown.lastDate]).toEqual(["2026-12-05", "16:57", "2026-12-03", "2026-12-07"]);
    expect([c.riseTurn.date, clockOf(c.riseTurn.shown.minute), c.riseTurn.shown.firstDate, c.riseTurn.shown.lastDate]).toEqual(["2027-01-08", "7:11", "2027-01-04", "2027-01-13"]);
  });
});

// 段の決まり（前は言葉の条件だった。12/24 状態の側へ）。ここに書いた条件の組と、stageOf の答えを照らす。
const LATER = (i: StageInput) => i.base < i.marks.riseFlatFrom;
const STAGE_RULES: Record<SolsticeStage, (i: StageInput) => boolean> = {
  before: (i) => i.base < i.solstice.date && LATER(i) && i.today.daylight < i.yesterday.daylight,
  day: (i) => i.base === i.solstice.date && LATER(i),
  afterEarly: (i) => i.base > i.solstice.date && (i.marks.switchDay == null || i.base < i.marks.switchDay) && LATER(i),
  afterLonger: (i) => i.base > i.solstice.date && i.marks.switchDay != null && i.base >= i.marks.switchDay && LATER(i),
  riseFlat: (i) => i.base > i.solstice.date && i.base >= i.marks.riseFlatFrom && i.base <= i.marks.riseFlatTo,
  bothLonger: (i) => i.base > i.solstice.date && i.base >= i.marks.riseDown,
};
const stagesBy = (i: StageInput) => (i.base >= i.marks.from && i.base <= i.marks.to ? (Object.keys(STAGE_RULES) as SolsticeStage[]).filter((s) => STAGE_RULES[s](i)) : []);

describe("T2 段は作りで排他", () => {
  it("区切りの日と冬至と基準日と昼の向きの並びを総当たりで動かしても、条件の組は 0 か 1 で、stageOf と同じ。主文もその段の 1 つだけ", () => {
    const i = ok("2026-12-19");
    const days = Array.from({ length: 12 }, (_, k) => addDays("2026-12-16", k * 3));
    const seen = new Set<SolsticeStage | null>();
    let n = 0;
    for (const base of [addDays(days[0]!, -1), ...days, addDays(days[11]!, 1)])
      for (const sol of days.slice(1, 6))
        for (const sw of [null, ...days.slice(3, 8)])
          for (const ff of days.slice(4, 10))
            for (const ft of days.filter((x) => x >= ff).slice(0, 3))
              for (const longer of [-1, 0, 1]) {
                const raw = {
                  ...i,
                  base,
                  solstice: { ...i.solstice, date: sol },
                  yesterday: { ...i.yesterday, daylight: i.today.daylight - longer },
                  marks: { ...i.marks, from: days[0]!, to: days[days.length - 1]!, switchDay: sw, riseFlatFrom: ff, riseFlatTo: ft, riseDown: addDays(ft, 1) },
                };
                const x: SolsticeInput = { ...raw, now: solsticeNowOf(raw) };
                const by = stagesBy(x);
                const stage = stageOf(x);
                if (by.length > 1 || (by[0] ?? null) !== stage || hitsOf(x).length !== by.length) throw new Error(JSON.stringify({ base, sol, sw, ff, ft, longer, by, stage, hits: hitsOf(x) }));
                seen.add(stage);
                n++;
              }
    expect(n).toBeGreaterThan(1000);
    expect(seen.size, "6 つの段と「どれでもない」が全部出る").toBe(7);
  });
  it("冬至を「昼がいちばん短い」と言わない（どの言葉にも無い）", () => {
    for (const r of SOLSTICE_WORDS) for (const t of Object.values(r.forms)) expect(t).not.toMatch(/いちばん短い|最も短い/);
  });
});

// U12：条件を 1 つずつ外すと、反例で誤って出る（どの条件にも、外すと誤って出る例が要る。要らない条件を持たない）。
describe("U12 条件を 1 つずつ外すと落ちる", () => {
  const days = Array.from({ length: 50 }, (_, k) => addDays("2026-12-05", k));
  const real = days.map((d) => solsticeClaimOf(d, KOCHI)).filter((c): c is SolsticeInput => c.kind === "ok");
  const NEG: { name: string; i: SolsticeInput; c: WordContext }[] = [
    ...real.map((i) => ({ name: `高知 ${i.base}`, i, c: ctx(i) })),
    ...real.map((i) => ({ name: `基準日が違う ${i.base}`, i, c: { baseDate: addDays(i.base, 1) } })),
    ...real.map((i) => ({ name: `冬至の日の保証が観測 ${i.base}`, i: { ...i, solstice: { ...i.solstice, guarantee: "observed" as never } }, c: ctx(i) })),
    ...real.map((i) => ({ name: `時刻の保証が観測 ${i.base}`, i: { ...i, times: "observed" as never }, c: ctx(i) })),
  ];
  const wrongs = (r: WordRule<SolsticeInput>) => NEG.filter((n) => judgeWord(r, n.i, n.c).verdict !== "satisfied");
  for (const r of SOLSTICE_WORDS)
    for (const cond of [...r.conditions.map((x) => x.id), "form"])
      it(`${r.id} から ${cond} を外すと、誤って出る例がある`, () => {
        const without: WordRule<SolsticeInput> =
          cond === "form" ? { ...r, formOf: () => Object.keys(r.forms)[0] as never } : { ...r, conditions: r.conditions.filter((x) => x.id !== cond) };
        const hit = wrongs(r).filter((n) => judgeWord(without, n.i, n.c).verdict === "satisfied");
        expect(hit.map((n) => n.name), `${r.id} − ${cond}`).not.toEqual([]);
      });
});

describe("主張の形（ST-01・R-06・ST-12）", () => {
  it("冬至の日の保証は暦要項なら convention、表の無い年の計算なら computed。時刻はいつも computed。出どころを部分ごとに持つ", () => {
    const a: SolsticeClaim = ok("2026-12-19");
    expect(a.kind === "ok" && [a.solstice.guarantee, a.times, a.solstice.ref, a.timesRef.startsWith("shared/sunTimes.ts")]).toEqual(["convention", "computed", "国立天文台 暦要項 2026 年", true]);
    const b = ok("2028-12-19");
    expect([b.solstice.guarantee, b.solstice.source]).toEqual(["computed", "computed"]);
    expect(said(ok("2026-12-19"))).not.toBeNull();
  });
});
