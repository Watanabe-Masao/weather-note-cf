// 決まりの小さな版（shared/claims/rules.ts、12/15 意味の鍵の再審査 MK-07・T26、判断 2 (a)）：境目の期待と版を組で記録する。
// 両側を確かめる（渡辺さん 12/15 09:51「規則の版の試験は両側を入れる」）：
// - 意味が変わる（帯の欠けを取れた時間の和で埋める、相手の無い日の置き方を変える、今日ここまでを 1 日の観測にする…）のに版がそのまま → 落ちる。
// - 内部の名前を替えるだけ（境目の期待が同じ）→ 通る（test/quality/rules/negative.json NEG-RV）。
// 記録（rule-versions.json）は「決まり@版」ごと。版を上げたら、新しい版の行を足す（前の版の行は書き換えない。PR のときに
// scripts/check-rule-versions.mjs がベースと比べて止める）。記録を足すのは、決まりの意味を意図して変える PR だけ：
// RULES_WRITE=1 npx vitest run test/data/rule-versions.test.ts
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { dayValueClaim } from "../../shared/claims/day";
import { planFor, planOf } from "../../shared/claims/plan";
import { RETIRED_RULE_REV, RULE_REV, type RuleId } from "../../shared/claims/rules";
import { hoursOf, SUN_DAY } from "../../shared/timeBands";
import type { WeatherRow } from "../../shared/types";
import { aggDayOf, rowIn } from "../../src/bandRow";
import { dayClaimOf } from "../../src/data/dayClaimOf";
import type { WeatherStore } from "../../src/data/store";
// @ts-expect-error 型の無い .mjs
import { problemsOf } from "../../scripts/check-rule-versions.mjs";
import { fakeStore } from "../support/store";
import { check, question } from "../../src/data/x1/compare";
import type { X1Value } from "../../src/data/x1/values";

const ST = "47893";
const D = "2026-11-01";
const day = (d: string, o: Partial<WeatherRow> = {}) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, max: 20, min: 10, rain: 9, sun: 5, ...o }) as WeatherRow;
const noonH = hoursOf(SUN_DAY.bands(D, ST).find((b) => b.id === "noon")!);
const nightH = hoursOf(SUN_DAY.bands(D, ST).find((b) => b.id === "darkNight")!);
/** 24 時間の行：昼過ぎの時刻だけ雨 1mm、気温は時刻ごとに違う（10＋時刻の 1/10）。 */
const hours = (edit: (r: WeatherRow) => WeatherRow | WeatherRow[] = (r) => r) =>
  Array.from({ length: 24 }, (_, i) => i + 1).flatMap((n) => edit(day(D, { n, temp: 10 + n / 10, rain: noonH.includes(n) ? 1 : 0, sun: 0.5, humidity: 60, wind: 2, pressure: 1010 } as Partial<WeatherRow>)));
const storeOf = (h: WeatherRow[], o: { row?: WeatherRow; hoursKind?: "fixed" | "variable" } = {}): WeatherStore =>
  fakeStore({ days: { [D]: o.row ?? day(D) }, other: "ready", kind: "fixed", hoursKind: o.hoursKind, fetchedAt: 1000, hours: { [D]: h } });
const noon = new Set(["noon"] as never[]);
const pick = (r: WeatherRow | null) => (r ? { rain: r.rain, sun: r.sun, temp: r.temp, max: r.max, min: r.min, quality: r.quality } : null);
const first = noonH[0]!;

/** 境目の期待（決まりごと）。値は本物の入口から出す。ここで計算し直さない。 */
const cases: Record<RuleId, () => Record<string, unknown>> = {
  "band.complete": () => ({
    そろった昼過ぎ: pick(rowIn(storeOf(hours()), ST, D, noon)),
    昼過ぎの1時刻が無い: pick(rowIn(storeOf(hours((r) => (r.n === first ? [] : r))), ST, D, noon)),
    昼過ぎの1時刻が資料不足: pick(rowIn(storeOf(hours((r) => (r.n === first ? { ...r, quality: { rain: "insufficient" } } : r))), ST, D, noon)),
    同じ時刻が2つ: pick(rowIn(storeOf(hours((r) => (r.n === first ? [r, { ...r, rain: 5 }] : r))), ST, D, noon)),
    予報の時間: pick(rowIn(storeOf(hours((r) => (r.n === first ? { ...r, type: "forecast", rain: 99 } : r))), ST, D, noon)),
    別の日と0時と25時の行: pick(rowIn(storeOf(hours((r) => (r.n === first ? [r, { ...r, date: "2026-11-02", rain: 7 }, { ...r, n: 0, rain: 7 }, { ...r, n: 25, rain: 7 }] : r))), ST, D, noon)),
    夜の日照の空欄: pick(rowIn(storeOf(hours((r) => (nightH.includes(r.n) ? ({ ...r, sun: null } as unknown as WeatherRow) : r))), ST, D, new Set(["darkNight"] as never[]))),
    日の資料不足の印は帯に引き継がない: pick(rowIn(storeOf(hours(), { row: day(D, { quality: { rain: "insufficient", wind: "normal" } }) }), ST, D, noon)),
    全部の帯は日の行: pick(rowIn(storeOf(hours()), ST, D, null)),
    帯の確定か取得時刻は時間の記録から: aggDayOf(storeOf(hours(), { hoursKind: "variable" }), ST, D, null, noon),
    日の確定か取得時刻は日の記録から: aggDayOf(storeOf(hours(), { hoursKind: "variable" }), ST, D, null, null),
  }),
  "pair.weekday": () => {
    const said = (f: () => unknown) => {
      try {
        return f();
      } catch {
        return "断る";
      }
    };
    return {
      前年同曜日: planFor("sameWeekday", ["2026-11-03", "2026-11-01", "2026-11-02"], ["noon"]),
      前年同曜日に相手の無い日: said(() => planOf({ partner: "sameWeekday", a: [], b: [], onlyA: ["2024-02-29"] })),
      決まりに合わない相手: said(() => planOf({ partner: "sameWeekday", a: ["2026-11-01"], b: ["2025-11-01"] })),
    };
  },
  "pair.calendar": () => {
    const said = (f: () => unknown) => {
      try {
        return f();
      } catch {
        return "断る";
      }
    };
    const feb = (y: number) => Array.from({ length: 28 }, (_, i) => `${y}-02-${String(i + 1).padStart(2, "0")}`);
    const ok = planFor("calendar", ["2025-02-28", "2025-03-01"]);
    return {
      暦の前年_うるう年の2月末: planFor("calendar", ["2024-02-28", "2024-02-29", "2024-03-01"]),
      暦の前年_うるう年の翌年の2月末: ok,
      暦の前年_ふつうの年: planFor("calendar", ["2026-01-03", "2026-01-01", "2026-01-02"]),
      // 暦の前年は、とびの無い日々の決まり（sameRangeBack）。とびのある日々は、相手の無い日が 2/29 でなくなるので計画にしない。
      暦の前年_とびのある日々: said(() => planFor("calendar", ["2026-12-31", "2026-01-01"])),
      相手のある日を相手の無い日に移す: said(() => planOf({ partner: "calendar", a: ["2024-02-28"], b: ["2023-02-28"], onlyA: ["2024-03-01"] })),
      Bの相手の無い日が2月29日でない: said(() => planOf({ partner: "calendar", a: [], b: [], onlyB: ["2024-02-28"] })),
      // 12/15 再審査 2 回目 K3-02・実装計画 R06：選んだ日から導いた形だけを受ける。
      範囲の外の2月29日_2020年: said(() => planOf({ partner: "calendar", a: ok.a, b: ok.b, onlyB: ["2020-02-29"] })),
      範囲の外の2月29日_11月の計画: said(() => planOf({ partner: "calendar", a: ["2025-11-01", "2025-11-02"], b: ["2024-11-01", "2024-11-02"], onlyB: ["2024-02-29"] })),
      正しい2月29日を落とす: said(() => planOf({ partner: "calendar", a: ok.a, b: ok.b })),
      暦の前年_2月まるごと_うるう年の翌年: planFor("calendar", feb(2025)).onlyB,
    };
  },
  "near.x1": () => {
    // 前後の日との比べの問いの決まり（X1）：時計と日付から知り方と量、成立の確かめ。値は本物の入口（question・check）から。
    const T0 = "2026-12-17";
    const at = (hm: string) => Date.parse(`${T0}T${hm}:00+09:00`);
    const q = (seen: string, off: -7 | -1 | 1 | 7, hm: string) => ((x) => ({ how: x.how, quantity: x.quantity, later: x.later }))(question(ST, seen, off, T0, at(hm)));
    const v = (date: string, quantity: X1Value["meaning"]["quantity"], how: "observed" | "forecast", T?: number): X1Value => ({
      meaning: { station: ST, item: "max", quantity, date, ...(T === undefined ? {} : { T }) },
      knowing: { v: 10, digits: 1, kind: "fixed", how },
      basis: { maker: "amedas", readAt: 0 },
    });
    const ok = (x: ReturnType<typeof check>) => (x.state === "ok" ? "通る" : x.why);
    const fq = question(ST, T0, 1, T0, at("14:00"));
    return {
      今日と昨日の15時半: q(T0, -1, "15:30"),
      今日と昨日の15時ちょうど: q(T0, -1, "15:00"),
      今日と昨日の0時半: q(T0, -1, "00:30"),
      昨日とおととい: q("2026-12-16", -1, "15:30"),
      明日と今日: q(T0, 1, "14:00"),
      昨日と6日後: q("2026-12-16", 7, "14:00"),
      同じ予報の量: ok(check(fq, v("2026-12-18", "daytime", "forecast"), v(T0, "daytime", "forecast"))),
      違う予報の量: ok(check(fq, v("2026-12-18", "dayForecast", "forecast"), v(T0, "daytime", "forecast"))),
      Openmeteoと週間: ok(check(fq, v("2026-12-18", "dayOpenMeteo", "forecast"), v(T0, "dayForecast", "forecast"))),
    };
  },
  "day.target": () => {
    const at = (r: WeatherRow, item: "max" | "min" | "rain") => {
      const c = dayValueClaim(r, ST, item);
      return { def: c.key.def, kind: c.value.kind, marks: c.marks, guarantee: c.guarantee };
    };
    const fc = day(D, { type: "forecast" });
    const seen = { ...fc, max: 20, min: 3, observed: { max: { v: 20, n: 9 }, min: { v: 3, n: 6 }, upTo: 13 } } as WeatherRow;
    const early = day(D, { provider: "JMA-recent", provisional: true, quality: { max: "partial", min: "partial", rain: "missing" }, rain: null } as Partial<WeatherRow>);
    const st = fakeStore({ days: {}, other: "ready", kind: "fixed", fetchedAt: 1000 });
    const none = (date: string, today: string) => {
      const c = dayClaimOf(st, ST, date, today, "max");
      return { def: c.key.def, why: c.value.why, guarantee: c.guarantee };
    };
    return {
      観測の日の最高: at(day(D), "max"),
      予報の日の最高: at(fc, "max"),
      観測に替えた今日の最高: at(seen, "max"),
      観測に替えた今日の最低: at(seen, "min"),
      観測に替えた今日の雨は予報のまま: at(seen, "rain"),
      // @3（12/16）：0 時の締めの前の速報（10 分ごとの観測から作った途中の値）は最高が下限・最低が上限。締めのあとの速報と、気象庁の表の「)」は確定のまま。
      締めの前の速報の最高: at(early, "max"),
      締めの前の速報の最低: at(early, "min"),
      締めのあとの速報の最高: at(day(D, { provider: "JMA-recent", provisional: true, quality: { max: "normal", min: "normal" } }), "max"),
      表の準正常値の最高: at(day(D, { quality: { max: "partial" } }), "max"),
      行の無い今日: none(D, D),
      行の無い明日: none("2026-11-02", D),
      行の無い昨日: none("2026-10-31", D),
    };
  },
};

const FILE = join(__dirname, "rule-versions.json");
type Record_ = Record<string, unknown>;
const read = (): Record_ => JSON.parse(readFileSync(FILE, "utf8"));
const now = () => Object.fromEntries((Object.keys(RULE_REV) as RuleId[]).map((id) => [`${id}@${RULE_REV[id]}`, JSON.parse(JSON.stringify(cases[id]()))]));

describe("決まりの版と境目の期待（MK-07・T26）", () => {
  if (process.env.RULES_WRITE === "1") writeFileSync(FILE, `${JSON.stringify({ ...read(), ...now() }, null, 1)}\n`);
  const rec = read();
  for (const id of Object.keys(RULE_REV) as RuleId[]) {
    it(`${id}：今の版（@${RULE_REV[id]}）の記録があり、境目の期待が同じ。違えば版を上げて新しい行を足す`, () => {
      const key = `${id}@${RULE_REV[id]}`;
      expect(key in rec, `${key} の記録が無い`).toBe(true);
      const got = now()[key] as Record<string, unknown>;
      const want = rec[key] as Record<string, unknown>;
      // 境目ごと・欄ごとに小さな文字で比べる（違った境目と欄の名前が知らせに出る。長い値は知らせで切れるので分ける）
      const flat = (x: unknown, name: string): string[] =>
        x && typeof x === "object" && !Array.isArray(x) ? Object.entries(x).map(([f, v]) => `${name}.${f}=${JSON.stringify(v)}`) : [`${name}=${JSON.stringify(x)}`];
      for (const name of Object.keys({ ...want, ...got })) {
        const [g, w] = [flat(got[name], name), flat(want[name], name)];
        expect(g.length, `${key} ${name}：欄の数`).toBe(w.length);
        g.forEach((x, i) => expect(x, `${key}：意味が変わった。版を上げる`).toBe(w[i]));
      }
    });
  }
  it("記録は、どの決まりも 1 から今の版まで（先の版・知らない決まりが無い。使わなくなった決まりの行は残る）", () => {
    const keys = Object.keys(rec).sort();
    // 使わなくなった決まり（RETIRED_RULE_REV）の行も残す（前の版の記録は消さない）。
    const revs: [string, number][] = [...(Object.keys(RULE_REV) as RuleId[]).map((id) => [id, RULE_REV[id]] as [string, number]), ...Object.entries(RETIRED_RULE_REV)];
    const want = revs.flatMap(([id, rev]) => Array.from({ length: rev }, (_, i) => `${id}@${i + 1}`)).sort();
    expect(keys).toEqual(want);
  });
});

describe("前の版の記録を書き換えない（scripts/check-rule-versions.mjs、PR のときにベースと比べる）", () => {
  const base = { "band.complete@1": { a: 1 }, "pair.plan@1": { b: 2 } };
  it("同じなら問題なし。新しい版を足すのもよい", () => {
    expect(problemsOf(base, base)).toEqual([]);
    expect(problemsOf(base, { ...base, "band.complete@2": { a: 2 } })).toEqual([]);
  });
  it("前の版の期待を書き換えた（版を据え置いて意味を変えた）→ 止める", () => expect(problemsOf(base, { ...base, "band.complete@1": { a: 2 } })).toEqual(["band.complete@1 の期待が書き換えられています。意味を変えたなら版を上げ、新しい版の行を足してください。"]));
  it("前の版の行を消した → 止める", () => expect(problemsOf(base, { "pair.plan@1": { b: 2 } })).toEqual(["band.complete@1 の行が消えています。前の版の記録は消しません。"]));
});
