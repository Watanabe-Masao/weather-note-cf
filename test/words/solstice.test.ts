// 冬至と日の長さ（shared/solarTerms.ts・shared/claims/solstice.ts・shared/words/solstice.ts、12/19 外部設計レビュー ST-01〜ST-12 と反証の試験 T01〜T24）。
// T14（描く範囲の外の点）・T21（上下の 1 分あたりの高さ）・T25・T26（幅と文字の大きさ）は図の試験なので、画面につなぐ PR で入れる。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type SolsticeClaim, type SunDay, extremeOf, shownMinute, solsticeClaimOf } from "../../shared/claims/solstice";
import { clockOf } from "../../shared/dayParts";
import { MIDNIGHT_MARGIN_MIN, NAOJ_TERMS, TERM_ENGINE, TERM_SOURCES, type TermName, type TermSources, computedTermMs, nearSolstice, termOf } from "../../shared/solarTerms";
import { type WordContext, type WordRule, judgeWord, sayOneOf, sayWord } from "../../shared/words/rule";
import { SOLSTICE_MAIN, SOLSTICE_NOTES, SOLSTICE_WORDS, SOLSTICE_WORDS_BY_ID, type SolsticeInput } from "../../shared/words/solstice";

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
const note = (id: string, i: SolsticeInput, c = ctx(i)) => {
  const r = sayWord(id, SOLSTICE_WORDS_BY_ID, i, c);
  return r.kind === "accepted" ? r.text : null;
};
const notes = (i: SolsticeInput) => SOLSTICE_NOTES.map((id) => note(id, i)).filter((t): t is string => t != null);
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

describe("札を出す範囲と年またぎ（ST-05・ST-10、T01〜T06・T19）", () => {
  it("T01〜T04 冬至の 15 日前は出さない、14 日前・14 日後は出す、15 日後は出さない", () => {
    expect(solsticeClaimOf("2026-12-07", KOCHI)).toMatchObject({ kind: "none", why: "outside" });
    expect(ok("2026-12-08").days).toBe(-14);
    expect(ok("2027-01-05").days).toBe(14);
    expect(solsticeClaimOf("2027-01-06", KOCHI)).toMatchObject({ kind: "none", why: "outside" });
  });
  it("T05 1 月 2 日は前の年の冬至を見る", () => {
    const i = ok("2027-01-02");
    expect(i.solstice.date).toBe("2026-12-22");
    expect(main(i)).toBe("冬至から 11 日");
  });
  it("T06 12/31 から 1/1 で暦日の差が続く", () => {
    expect([ok("2026-12-31").days, ok("2027-01-01").days]).toEqual([9, 10]);
  });
  it("T19 地点が無ければ主張を作らない（別の地点で埋めない）", () => {
    expect(solsticeClaimOf("2026-12-19", "00000")).toMatchObject({ kind: "none", why: "noStation" });
  });
  it("前後に冬至が無い年の中ほど（夏）は出さない", () => {
    expect(nearSolstice("2026-06-21", 14).kind).toBe("outside");
  });
});

describe("表示の分のいちばん（ST-03、T11・T12・T16）", () => {
  const d = (date: string, setShown: number): SunDay => ({ date, rise: 400, set: setShown, daylight: setShown - 400, riseShown: 400, setShown });
  it("T11 いちばんが何日か続けば、日の集合を持つ（代表は最初の日）", () => {
    const e = extremeOf([d("2026-12-01", 1018), d("2026-12-02", 1017), d("2026-12-03", 1017), d("2026-12-04", 1018)], (x) => x.setShown, "min");
    expect(e).toMatchObject({ minute: 1017, firstDate: "2026-12-02", lastDate: "2026-12-03", dates: ["2026-12-02", "2026-12-03"], atEdge: false });
  });
  it("T12 同じ分の日が続いていなくても、集合を持つ", () => {
    const e = extremeOf([d("2026-12-01", 1018), d("2026-12-02", 1017), d("2026-12-03", 1018), d("2026-12-04", 1017), d("2026-12-05", 1019)], (x) => x.setShown, "min");
    expect(e.dates).toEqual(["2026-12-02", "2026-12-04"]);
  });
  it("T13 いちばんが探す範囲の端なら atEdge", () => {
    expect(extremeOf([d("2026-12-01", 1016), d("2026-12-02", 1017)], (x) => x.setShown, "min").atEdge).toBe(true);
  });
  it("T16 表示の分は、画面の時刻（clockOf）と同じ丸め。文の K 分は表示の時刻の差", () => {
    const i = ok("2026-12-19");
    for (const x of i.series) {
      expect(clockOf(x.setShown)).toBe(clockOf(x.set));
      expect(clockOf(x.riseShown)).toBe(clockOf(x.rise));
    }
    const k = i.today.setShown - i.earliestSet.minute;
    expect(note("sun.set.later", i)).toContain(` ${k} 分`);
    expect(shownMinute(1016.5)).toBe(1017);
  });
  it("高知の今季：日の入り 16:57 は 12/3〜12/7、日の出 7:11 は 1/4〜1/13（2026 年の冬）", () => {
    const i = ok("2026-12-19");
    expect([clockOf(i.earliestSet.minute), i.earliestSet.firstDate, i.earliestSet.lastDate]).toEqual(["16:57", "2026-12-03", "2026-12-07"]);
    expect([clockOf(i.latestRise.minute), i.latestRise.firstDate, i.latestRise.lastDate]).toEqual(["7:11", "2027-01-04", "2027-01-13"]);
  });
});

describe("言葉（ST-02・ST-08・ST-09、T15・T17・T18・T22・T23）", () => {
  it("冬至の前・当日・後の主文", () => {
    expect(main(ok("2026-12-19"))).toBe("あと 3 日で冬至");
    expect(main(ok("2026-12-22"))).toBe("今日は冬至");
    expect(main(ok("2026-12-26"))).toBe("冬至から 4 日");
  });
  it("T22 主文と補足は一緒に成り立つ（12/19：日の入り、12/26：昼の長さと日の出）", () => {
    expect(notes(ok("2026-12-19"))).toEqual(["でも日の入りは、いちばん早かった 12/3〜12/7 より 4 分遅くなっています"]);
    expect(notes(ok("2026-12-26"))).toEqual(["昼は少しずつ長くなっています", "日の出がいちばん遅くなるのは 1/4〜1/13 です"]);
  });
  it("T23 基準日を変えると、日数と文が一緒に変わる", () => {
    expect([main(ok("2026-12-20")), notes(ok("2026-12-20"))[0]]).toEqual(["あと 2 日で冬至", "でも日の入りは、いちばん早かった 12/3〜12/7 より 4 分遅くなっています"]);
    expect(main(ok("2026-12-21"))).toBe("あと 1 日で冬至");
  });
  it("主文は互いに排他（前後 14 日のどの日も、成り立つのは 1 つだけ）", () => {
    for (let k = -14; k <= 14; k++) {
      const base = new Date(Date.UTC(2026, 11, 22 + k)).toISOString().slice(0, 10);
      const i = ok(base);
      const hits = SOLSTICE_MAIN.filter((id) => judgeWord(SOLSTICE_WORDS_BY_ID.get(id)!, i, ctx(i)).verdict === "satisfied");
      expect(hits, base).toHaveLength(1);
    }
  });
  it("T15 日の入りの差が表示の分で 0 なら言わない", () => {
    const i = ok("2026-12-19");
    expect(note("sun.set.later", { ...i, today: { ...i.today, setShown: i.earliestSet.minute } })).toBeNull();
  });
  it("T17 冬至の後でも、昼が短くなっていれば「長くなっています」と言わない", () => {
    const i = ok("2026-12-26");
    const series = i.series.map((x) => (x.date === "2026-12-25" ? { ...x, daylight: i.today.daylight + 1 } : x));
    expect(note("sun.daylight.longer", { ...i, series })).toBeNull();
    expect(note("sun.daylight.longer", { ...i, today: { ...i.today, daylight: i.solsticeDay.daylight } })).toBeNull();
  });
  it("昼の長さは冬至の 1〜2 日後には言わない（3 日続けて長くなってから）", () => {
    expect(note("sun.daylight.longer", ok("2026-12-23"))).toBeNull();
    expect(note("sun.daylight.longer", ok("2026-12-24"))).toBeNull();
    expect(note("sun.daylight.longer", ok("2026-12-25"))).toBe("昼は少しずつ長くなっています");
  });
  it("T18 日の出がこの先 1 分も遅くならないなら言わない（いちばん遅い日の中に入ったら言わない）", () => {
    expect(note("sun.rise.latest", ok("2027-01-04"))).toBeNull();
    const i = ok("2026-12-26");
    expect(note("sun.rise.latest", { ...i, today: { ...i.today, riseShown: i.latestRise.minute } })).toBeNull();
  });
  it("冬至を「昼がいちばん短い」と言わない（どの言葉にも無い）", () => {
    for (const r of SOLSTICE_WORDS) for (const t of Object.values(r.forms)) expect(t).not.toMatch(/いちばん短い|最も短い/);
  });
});

// 条件を 1 つずつ外すと、反例で誤って出る（WT-18 と同じ考え）。どの条件にも、外すと誤って出る例が要る（要らない条件を持たない）。
describe("条件を 1 つずつ外すと落ちる", () => {
  const i19 = ok("2026-12-19");
  const i22 = ok("2026-12-22");
  const i26 = ok("2026-12-26");
  const far = (i: SolsticeInput, days: number): SolsticeInput => ({ ...i, days });
  const NEG: Record<string, () => { i: SolsticeInput; c: WordContext }> = {
    "基準日が違う（前）": () => ({ i: i19, c: { baseDate: "2026-12-20" } }),
    "基準日が違う（冬至の日）": () => ({ i: i22, c: { baseDate: "2026-12-23" } }),
    "基準日が違う（後）": () => ({ i: i26, c: { baseDate: "2026-12-27" } }),
    "札の範囲の外（前）": () => ({ i: far(i19, -20), c: ctx(i19) }),
    "札の範囲の外（後）": () => ({ i: far(i26, 20), c: ctx(i26) }),
    "冬至の前の日": () => ({ i: i19, c: ctx(i19) }),
    "冬至の日": () => ({ i: i22, c: ctx(i22) }),
    "冬至の後の日": () => ({ i: i26, c: ctx(i26) }),
    "日の入りのいちばんが端": () => ({ i: { ...i19, earliestSet: { ...i19.earliestSet, atEdge: true } }, c: ctx(i19) }),
    "日の入りのいちばんがまだ先": () => ({ i: { ...i19, earliestSet: { ...i19.earliestSet, lastDate: "2026-12-20" } }, c: ctx(i19) }),
    "日の入りの差が 0 分": () => ({ i: { ...i19, today: { ...i19.today, setShown: i19.earliestSet.minute } }, c: ctx(i19) }),
    "日の出のいちばんが端": () => ({ i: { ...i26, latestRise: { ...i26.latestRise, atEdge: true } }, c: ctx(i26) }),
    "日の出のいちばんが過ぎた": () => ({ i: { ...i26, latestRise: { ...i26.latestRise, firstDate: "2026-12-25" } }, c: ctx(i26) }),
    "日の出の差が 0 分": () => ({ i: { ...i26, today: { ...i26.today, riseShown: i26.latestRise.minute } }, c: ctx(i26) }),
    "昼が冬至の日より短い": () => ({ i: { ...i26, today: { ...i26.today, daylight: i26.solsticeDay.daylight - 1 } }, c: ctx(i26) }),
    "昼が前の日より短い日がある": () => ({ i: { ...i26, series: i26.series.map((x) => (x.date === "2026-12-24" ? { ...x, daylight: 9e9 } : x)) }, c: ctx(i26) }),
    ...Object.fromEntries(
      [i19, i22, i26].flatMap((i) => [
        [`冬至の日の保証が観測（${i.base}、ありえない保証）`, () => ({ i: { ...i, solstice: { ...i.solstice, guarantee: "observed" as never } }, c: ctx(i) })],
        [`時刻の保証が観測（${i.base}、ありえない保証）`, () => ({ i: { ...i, times: "observed" as never }, c: ctx(i) })],
      ]),
    ),
  };
  /** その言葉が、その例で言ってはいけないか（条件を全部持った言葉が言わない例を、誤りの例とする）。 */
  const wrongs = (r: WordRule<SolsticeInput>) => Object.entries(NEG).filter(([, f]) => { const { i, c } = f(); return judgeWord(r, i, c).verdict !== "satisfied"; });
  for (const r of SOLSTICE_WORDS) {
    for (const cond of [...r.conditions.map((x) => x.id), "form"]) {
      it(`${r.id} から ${cond} を外すと、誤って出る例がある`, () => {
        const without: WordRule<SolsticeInput> =
          cond === "form" ? { ...r, formOf: (i) => Object.keys(r.forms)[0] as never, conditions: r.conditions } : { ...r, conditions: r.conditions.filter((x) => x.id !== cond) };
        const hit = wrongs(r).filter(([, f]) => { const { i, c } = f(); return judgeWord(without, i, c).verdict === "satisfied"; });
        expect(hit.map(([n]) => n), `${r.id} − ${cond}`).not.toEqual([]);
      });
    }
  }
});

describe("主張の形（ST-01・ST-12）", () => {
  it("冬至の日の保証は暦要項なら convention、表の無い年の計算なら computed。時刻はいつも computed", () => {
    const a: SolsticeClaim = ok("2026-12-19");
    expect(a.kind === "ok" && [a.solstice.guarantee, a.times]).toEqual(["convention", "computed"]);
    const b = ok("2028-12-19");
    expect([b.solstice.guarantee, b.solstice.source]).toEqual(["computed", "computed"]);
  });
  it("系列は冬至の前後 45 日で、どの日も日の入りが日の出より後", () => {
    const i = ok("2026-12-19");
    expect(i.series).toHaveLength(91);
    expect(i.series.every((x) => x.set > x.rise && x.daylight === x.set - x.rise)).toBe(true);
  });
});
