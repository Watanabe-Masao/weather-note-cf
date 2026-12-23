// 最高気温の続きの言葉を、ダミーの値の並びで網羅して確かめる（12/23 23:44 渡辺さん「ダミーの値を入れたシチュエーションをパターンで網羅的に用意し、
// 期待すべき動きをするのかと、出力される言葉が期待すべきものかのテストをしたら」）。
// 期待する動き（正解）は、部品（flowSayOf・maxRun）を使わずにこの試験の中で別に数えて作る（下の expected）。部品と食い違えば落ちる。
// 全部の並びの言葉の一覧は docs/day-flow-words.md（npm run wpe-map が作る、手で直さない）。言い方は渡辺さんがこの一覧で確かめる。
//
// 1 回目（#1253）の網羅が外部レビュー 1 の必須 4・5 を通した理由（勧め 4）：場面を「観測のつなぎ＋明日の予報」の値だけで作り、
// 並びの形（今日の予報・今日ここまでの値・基準日・予報を越えた日）は動かさなかった。期待も同じ形を前提に書いたので、部品と同じ思い込みを持った。
// 今回は形も動かす：昨日まで（観測の値 7 通り×3 つ＋始まり 3 通り）×今日ここまで（無し・+1・+0.9・分からない）×今日の予報×明日の予報
// （無し・+1・+0.9・−1・分からない）。線の間際（0.9℃・1℃）を入れ、予報を越えた日・照らせない日、日がずれた並び、
// 観測でない物が観測の並びに混ざった並びは別に網羅する。
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type FlowEdge, type FlowSayInput, flowSayOf } from "../../shared/claims/dayFlow";
import type { TodayMaxHeld } from "../../shared/claims/todayMaxHeld";
import { MAX_RUN, MAX_RUN_BY_ID, MAX_RUN_IDS } from "../../shared/words/maxRun";
import { sayOneOf } from "../../shared/words/rule";

const DOC = "docs/day-flow-words.md";
const WRITE = !!process.env.WPE_MAP_WRITE;
const B = "2026-12-14";
const CTX = { baseDate: B };
type V = number | null;
type Opt = V | "none";
const PAST: V[] = [2, 1, 0.9, 0, -0.9, -1, null];
const SOFAR: Opt[] = ["none", 1, 0.9, null];
const FC: Opt[] = ["none", 1, 0.9, -1, null];

type Sc = { past: V[]; soFar: Opt; todayFc: Opt; tomorrowFc: Opt; held: TodayMaxHeld };
const scenarios: Sc[] = [];
for (const s of [-2, 2, null]) for (const a of PAST) for (const b of PAST) for (const c of PAST) for (const sf of SOFAR) for (const t of FC) for (const m of FC) scenarios.push({ past: [s, a, b, c], soFar: sf, todayFc: t, tomorrowFc: m, held: "held" });

const day = (n: number) => new Date(Date.parse(B + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const inp = (sc: Sc, base = B): FlowSayInput => ({
  item: "max",
  baseDate: base,
  past: sc.past.map((d, k): FlowEdge => ({ from: day(k - sc.past.length - 1), to: day(k - sc.past.length), d, basis: "observed" })),
  ...(sc.soFar !== "none" ? { soFar: { from: day(-1), to: B, d: sc.soFar, bound: "atLeast" as const, basis: "soFar" as const } } : {}),
  ...(sc.todayFc !== "none" ? { todayFc: { from: day(-1), to: B, d: sc.todayFc, basis: "forecast" as const } } : {}),
  ...(sc.tomorrowFc !== "none" ? { tomorrowFc: { from: B, to: day(1), d: sc.tomorrowFc, basis: "forecast" as const } } : {}),
  todayHeld: sc.held,
});
const sayIn = (i: FlowSayInput) => {
  const r = sayOneOf(MAX_RUN_IDS, MAX_RUN_BY_ID, flowSayOf(i), CTX);
  return r.kind === "accepted" ? r.text : null;
};
const say = (sc: Sc) => sayIn(inp(sc));

/** 期待する文（部品を使わずに数える）。 */
type W = "up" | "down" | "same" | null;
const way = (d: V): W => (d == null ? null : d >= 1 ? "up" : d <= -1 ? "down" : "same");
const wayAtLeast = (d: V): W => (d != null && d >= 1 ? "up" : null); // 今日ここまでは下限：1℃ 以上の上がりだけ分かる
function expected(sc: Sc): string | null {
  const ws: W[] = sc.past.map(way);
  const back = (list: W[], want: W) => {
    let n = 0;
    let i = list.length - 1;
    while (i >= 0 && list[i] === want) (n++, i--);
    return { n, atLeast: i < 0 || list[i] == null };
  };
  let through: "today" | "yesterday" | null = null;
  let dir: W = null;
  let n = 0;
  let atLeast = false;
  if (sc.soFar !== "none" && wayAtLeast(sc.soFar) != null) {
    const w = wayAtLeast(sc.soFar);
    const r = back([...ws, w], w);
    if (r.n >= 2) [through, dir, n, atLeast] = ["today", w, r.n, r.atLeast];
  }
  if (through == null) {
    const w = ws[ws.length - 1]!;
    if (w === "up" || w === "down") {
      const r = back(ws, w);
      if (r.n >= 2) [through, dir, n, atLeast] = ["yesterday", w, r.n, r.atLeast];
    }
  }
  if (through == null) return null;
  const did = dir === "up" ? "上がりました" : "下がりました";
  let t = `${through === "yesterday" ? "昨日まで" : ""}${atLeast ? "少なくとも" : ""}${n + 1}日間連続で最高気温が${did}。`;
  const fc = through === "today" ? sc.tomorrowFc : sc.todayFc;
  if (fc === "none" || sc.held !== "held") return t;
  const f = way(fc);
  // 今日ここまでの観測がもう向きを示しているのに、今日の予報の向きが違えば、今日の見込みは言わない（再レビュー必須 1 の 2 行目）
  const now = sc.soFar === "none" ? null : wayAtLeast(sc.soFar);
  if (through === "yesterday" && now != null && f != null && f !== now) return t;
  const [dn, prev] = through === "today" ? ["明日", "今日"] : ["今日", "昨日"];
  if (f === "same") t += `${dn}の予報は${prev}と同じくらいです。`;
  else if (f === dir) t += `${dn}も${dir === "up" ? "上がる" : "下がる"}見込みです。`;
  else if (f != null) t += `${dn}は${f === "up" ? "上がる" : "下がる"}見込みです。`;
  return t;
}

const show = (d: Opt) => (d === "none" ? "—" : d == null ? "?" : d > 0 ? `+${d}` : `${d}`);
const row = (sc: Sc) => `${sc.past.map(show).join(" ")} ｜ ${show(sc.soFar)} ｜ ${show(sc.todayFc)} ｜ ${show(sc.tomorrowFc)}`;

describe("最高気温の続き：ダミーの値の並びを網羅（" + scenarios.length + " 通り）", () => {
  it("どの並びでも、出る言葉が期待どおり（言わないことも含めて）", () => {
    const bad = scenarios.filter((sc) => say(sc) !== expected(sc)).map((sc) => `${row(sc)} → ${say(sc)}（期待 ${expected(sc)}）`);
    expect(bad.slice(0, 10)).toEqual([]);
  });
  it("予報を越えた日・照らせない日は、どの並びでも予報の部品を言わない（観測の部品は期待どおり）", () => {
    for (const held of ["exceeded", "unknown"] as const) {
      const bad = scenarios.filter((_, k) => k % 7 === 0).map((sc) => ({ ...sc, held })).filter((sc) => say(sc) !== expected(sc));
      expect(bad.slice(0, 5).map(row)).toEqual([]);
    }
  });
  it("どの並びでも、成り立つ言葉は多くて 1 つ", () => {
    const many = scenarios.filter((_, k) => k % 3 === 0).filter((sc) => {
      const s = flowSayOf(inp(sc));
      return MAX_RUN.filter((r) => sayOneOf([r.id], MAX_RUN_BY_ID, s, CTX).kind === "accepted").length > 1;
    });
    expect(many.map(row)).toEqual([]);
  });
  it("根拠が無い・分からないときは、どの並びでも言わない", () => {
    for (const sc of scenarios.filter((_, k) => k % 5 === 0)) {
      const s = flowSayOf(inp(sc));
      for (const g of ["none", "unknown"] as const) expect(sayOneOf(MAX_RUN_IDS, MAX_RUN_BY_ID, { ...s, grounds: { ...s.grounds, seen: g } }, CTX).kind).toBe("suppressed");
    }
  });
  it("観測の部品は予報の値で変わらない（観測と予報を分けて数える、22:23 渡辺さん）", () => {
    for (const sc of scenarios.filter((x) => x.todayFc === "none" && x.tomorrowFc === "none")) {
      const head = say(sc);
      for (const t of FC) for (const m of FC) {
        const s = say({ ...sc, todayFc: t, tomorrowFc: m });
        expect(s == null ? null : s.split("。")[0] + "。").toBe(head);
      }
    }
  });
  it("日がずれた並び（基準日が違う・先週の並び・今日の予報のつもりで明日のつなぎ）は、どれも言わない", () => {
    const some = scenarios.filter((sc) => expected(sc) != null).filter((_, k) => k % 11 === 0);
    expect(some.length).toBeGreaterThan(100);
    for (const sc of some) {
      for (const base of ["2026-12-13", "2026-12-15", "2026-12-07"]) expect(sayIn(inp(sc, base))).toBeNull();
      const i = inp({ ...sc, todayFc: 1 });
      expect(sayIn({ ...i, todayFc: { ...i.todayFc!, from: B, to: day(1) } })).toBeNull();
      const t = inp({ ...sc, tomorrowFc: 1 });
      expect(sayIn({ ...t, tomorrowFc: { ...t.tomorrowFc!, from: day(-1), to: B } })).toBeNull();
    }
  });
  it("観測の並びに、観測でない物（今日ここまで・予報）が混ざれば言わない。予報を観測と渡しても言わない", () => {
    const some = scenarios.filter((sc) => expected(sc) != null).filter((_, k) => k % 11 === 0);
    for (const sc of some) {
      const i = inp(sc);
      for (let k = 0; k < i.past.length; k++)
        for (const basis of ["soFar", "forecast"] as const) expect(sayIn({ ...i, past: i.past.map((e, j) => (j === k ? { ...e, basis } : e)) })).toBeNull();
      if (i.todayFc) expect(sayIn({ ...i, todayFc: { ...i.todayFc, basis: "observed" } })).toBeNull();
      if (i.soFar) expect(sayIn({ ...i, soFar: { ...i.soFar, basis: "forecast" } })).toBeNull();
    }
  });
  it("日が飛んだつなぎ（12/9→12/12 など）は、どこにあっても言わない（再レビュー必須 3）", () => {
    const some = scenarios.filter((sc) => expected(sc) != null).filter((_, k) => k % 11 === 0);
    for (const sc of some) {
      const i = inp(sc);
      for (let k = 0; k < i.past.length; k++) {
        // k 番目のつなぎの始まりを 2 日前にずらし、前のつなぎの終わりもそろえる（続いてはいるが 3 日ぶん）
        const past = i.past.map((e, j) => (j === k ? { ...e, from: day(-(i.past.length - k) - 3) } : j === k - 1 ? { ...e, to: day(-(i.past.length - k) - 3) } : e));
        expect(sayIn({ ...i, past })).toBeNull();
      }
    }
  });
  it("今日ここまでに下限の印が無い・上限の印：言わない（印の付け忘れで、まだ上がる今日を下がりと数えない）", () => {
    const some = scenarios.filter((sc) => expected(sc) != null && sc.soFar !== "none").filter((_, k) => k % 7 === 0);
    expect(some.length).toBeGreaterThan(50);
    for (const sc of some) {
      const i = inp(sc);
      const { bound: _b, ...noBound } = i.soFar!;
      expect(sayIn({ ...i, soFar: noBound })).toBeNull();
      expect(sayIn({ ...i, soFar: { ...i.soFar!, bound: "atMost" } })).toBeNull();
    }
  });
  it("速報の印（再レビュー必須 2）：昨日の観測が速報でも、朝の今日の見込みは消えない。数えたつなぎのどれかが速報なら、文は同じで根拠の行の印（12/24 札）。予報が確定前なら予報の部品だけ言わない", () => {
    const some = scenarios.filter((sc) => expected(sc)?.includes("見込み") || expected(sc)?.includes("同じくらい")).filter((_, k) => k % 13 === 0);
    expect(some.length).toBeGreaterThan(50);
    for (const sc of some) {
      const want = expected(sc)!;
      const i = inp(sc);
      const [head, ...rest] = want.split("。");
      void rest;
      const r = (x: FlowSayInput) => sayOneOf(MAX_RUN_IDS, MAX_RUN_BY_ID, flowSayOf(x), CTX);
      const mark = (x: FlowSayInput) => {
        const a = r(x);
        return a.kind === "accepted" ? `${a.form}|${a.evidence.includes("quality:provisional")}|${a.text}` : null;
      };
      const marked = `observedProvisional|true|${want}`;
      const plain = `observed|false|${want}`;
      // 昨日の値が速報：過去の最後のつなぎの後の側と、今日の予報のつなぎの前の側に印
      const yProv = { ...i, past: i.past.map((e, j) => (j === i.past.length - 1 ? { ...e, toProvisional: true as const } : e)), ...(i.todayFc ? { todayFc: { ...i.todayFc, fromProvisional: true as const } } : {}) };
      expect(mark(yProv)).toBe(marked);
      // 数えたつなぎの初めの方だけが速報でも添える（最後の 1 つだけを見る形を止める）
      const n = Number(/(\d+)日間/.exec(head!)![1]) - 1;
      const firstCounted = (want.startsWith("昨日まで") ? i.past.length : i.past.length + 1) - n;
      const early = { ...i, past: i.past.map((e, j) => (j === firstCounted ? { ...e, fromProvisional: true as const } : e)) };
      expect(mark(early)).toBe(marked);
      // 数えていないつなぎの速報は添えない（並び全部を見る形を止める）
      if (firstCounted > 0) expect(mark({ ...i, past: i.past.map((e, j) => (j === 0 ? { ...e, fromProvisional: true as const } : e)) })).toBe(plain);
      // 予報の確定前：予報の部品を言わない（確定前を捨てる形・言う形を止める）
      const fcKey = want.startsWith("昨日まで") ? "todayFc" : "tomorrowFc";
      expect(sayIn({ ...i, [fcKey]: { ...i[fcKey]!, toProvisional: true as const } })).toBe(`${head}。`);
    }
  });
  it("最低の並び・基準日の形が違う：言わない（断る。エラーで止まらない）", () => {
    const sc = scenarios.find((x) => expected(x) != null)!;
    expect(sayIn({ ...inp(sc), item: "min" })).toBeNull();
    for (const b of ["2026/12/14", "", "2026-13-40"]) expect(flowSayOf(inp(sc, b)).status).toBe("refused");
  });
  it("夕方（今日の値が出そろった後、12/24 渡辺さんの札）：今日の観測で数えて明日の予報を続ける。今日で切れたら言わない", () => {
    const TODAY: V[] = [2, 1, 0.9, 0, -0.9, -1, null];
    const eve = (sc: Sc, t: V): FlowSayInput => {
      const { soFar: _s, ...i } = inp({ ...sc, soFar: "none" });
      return { ...i, today: { from: day(-1), to: B, d: t, basis: "observed" } };
    };
    // 期待（部品を使わずに数える）：今日のつなぎは決まった値。今日まで続けば「N日間連続で…。明日…」、続かなければ何も言わない
    const want = (sc: Sc, t: V): string | null => {
      const ws: W[] = [...sc.past.map(way), way(t)];
      const w = ws.at(-1)!;
      if (w !== "up" && w !== "down") return null;
      let n = 0;
      let k = ws.length - 1;
      while (k >= 0 && ws[k] === w) (n++, k--);
      if (n < 2) return null;
      let s = `${k < 0 || ws[k] == null ? "少なくとも" : ""}${n + 1}日間連続で最高気温が${w === "up" ? "上がりました" : "下がりました"}。`;
      if (sc.tomorrowFc === "none" || sc.held !== "held") return s;
      const f = way(sc.tomorrowFc);
      if (f === "same") s += "明日の予報は今日と同じくらいです。";
      else if (f === w) s += `明日も${w === "up" ? "上がる" : "下がる"}見込みです。`;
      else if (f != null) s += `明日は${f === "up" ? "上がる" : "下がる"}見込みです。`;
      return s;
    };
    const some = scenarios.filter((x) => x.soFar === "none");
    let said = 0;
    let silentAfterBreak = 0;
    const bad: string[] = [];
    for (const sc of some) for (const t of TODAY) {
      const got = sayIn(eve(sc, t));
      const exp = want(sc, t);
      if (got !== exp) bad.push(`${row(sc)} ｜ 今日 ${show(t)} → ${got}（期待 ${exp}）`);
      if (exp) said++;
      // 昨日までは続いていたのに今日で切れた並び：朝の形（昨日まで…今日も…）に戻らない
      else if (expected({ ...sc, soFar: "none" }) != null) silentAfterBreak++;
    }
    expect(bad.slice(0, 10)).toEqual([]);
    expect(said).toBeGreaterThan(1000);
    expect(silentAfterBreak).toBeGreaterThan(1000);
    // 今日ここまでと一緒に渡す・印つき・予報として渡す・日がずれた：断る
    const sc = some.find((x) => want(x, 2) != null)!;
    const e = eve(sc, 2);
    // 今日で切れた日も、答えの先の話は明日の予報から（今日の予報は夕方にはもう使わない）
    const broke = eve({ ...sc, todayFc: 1, tomorrowFc: "none" }, -2);
    expect(flowSayOf(broke)).toMatchObject({ status: "ok", seen: null, ahead: null });
    expect(flowSayOf(eve({ ...sc, todayFc: 1, tomorrowFc: -1 }, -2)).ahead).toMatchObject({ day: "tomorrow", dir: "down" });
    expect(flowSayOf({ ...e, soFar: { from: day(-1), to: B, d: 2, bound: "atLeast", basis: "soFar" } }).status).toBe("refused");
    expect(flowSayOf({ ...e, today: { ...e.today!, bound: "atLeast" } }).status).toBe("refused");
    expect(flowSayOf({ ...e, today: { ...e.today!, basis: "forecast" } }).status).toBe("refused");
    expect(flowSayOf({ ...e, today: { ...e.today!, from: B, to: day(1) } }).status).toBe("refused");
  });
  it("長い続き：さかのぼるのは 7 つまで（それより長ければ「少なくとも」）", () => {
    const long: Sc = { past: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], soFar: "none", todayFc: 2, tomorrowFc: "none", held: "held" };
    expect(say(long)).toBe("昨日まで少なくとも8日間連続で最高気温が上がりました。今日も上がる見込みです。");
  });
  it(`${DOC} が一覧と同じ`, () => {
    const by = new Map<string, Sc[]>();
    for (const sc of scenarios) {
      const t = say(sc) ?? "（言わない）";
      (by.get(t) ?? by.set(t, []).get(t)!).push(sc);
    }
    const rows = [...by.entries()]
      .sort((a, b) => (a[0] === "（言わない）" ? 1 : b[0] === "（言わない）" ? -1 : a[0] < b[0] ? -1 : 1))
      .map(([t, scs]) => `| ${t} | ${scs.length} | ${row(scs[0]!)} |`);
    const now = [
      "# 最高気温の続きの言葉：ダミーの並びの一覧",
      "",
      "試験（`test/words/maxRun-scenarios.test.ts`）が作る一覧（`npm run wpe-map`）。手で直さない。部品は `shared/claims/dayFlow.ts`（flowSayOf）と `shared/words/maxRun.ts`。",
      "",
      `並び ${scenarios.length} 通り：昨日までの観測のつなぎ 4 つ（始まり −2・+2・? と、${PAST.map(show).join("・")}）× 今日ここまで（${SOFAR.map(show).join("・")}、下限）× 今日の予報 × 明日の予報（${FC.map(show).join("・")}）。`,
      "差は前の日との最高の差（℃）、「?」は分からない、「—」は無い。どの並びでも、期待する文（試験の中で部品を使わずに数えたもの）と同じであることを試験が見ている。",
      "このほかに、予報を越えた日・照らせない日（予報の部品を言わない）、日がずれた並びと観測でない物が混ざった並び（言わない）、根拠が無い・分からない（言わない）を試験が見ている。",
      "",
      "| 出る言葉 | 並びの数 | 例（昨日までのつなぎ ｜ 今日ここまで ｜ 今日の予報 ｜ 明日の予報） |",
      "|---|---|---|",
      ...rows,
      "",
    ].join("\n");
    if (WRITE) writeFileSync(DOC, now);
    expect(readFileSync(DOC, "utf8")).toBe(now);
  });
});
