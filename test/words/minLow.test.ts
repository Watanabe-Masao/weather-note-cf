// 言葉：今冬のいちばん低い最低気温との比べ（言葉の成立条件の共通仕様 第 3 版 10.4）。
// 主張は正本（dayValueClaim・aggregateOf("period.lowestMin")・periodLowDiffClaim）から作る。反証の試験 WT-09・17・18・20・22。
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { dayValueClaim } from "../../shared/claims/day";
import { claimKeyText } from "../../shared/claims/keyText";
import { lowStateText, minLowOf } from "../../shared/claims/minLow";
import { periodLowDiffClaim, seasonLowFrame } from "../../shared/claims/periodLow";
import type { Claim } from "../../shared/claims/types";
import type { WeatherRow } from "../../shared/types";
import { fallbackErrors } from "../../shared/words/fallback";
import { MIN_LOW, MIN_LOW_BY_ID, type MinLowInput } from "../../shared/words/minLow";
import { type FormKey, type WordContext, type WordRule, sayOneOf } from "../../shared/words/rule";
import { addDays, daysBetween } from "../../shared/dates";
import type { AggDay } from "../../shared/wpe/publicPeriod";

const P = "47893";
const TODAY = "2026-12-18";
const BASE: WordContext = { baseDate: TODAY };
const FETCHED = Date.parse("2027-08-01T00:00:00Z"); // 期間の日より後に取った
const row = (date: string, min: number, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 8, max: min + 10, min, rain: 0, sun: 5, ...o });
const dateOf = (d: number) => `2026-12-${String(d).padStart(2, "0")}`;
const period = (mins: (number | null)[], o: (d: string) => Partial<WeatherRow> = () => ({})): AggDay[] =>
  mins.map((m, i) => ({ date: dateOf(i + 1), row: m == null ? null : row(dateOf(i + 1), m, o(dateOf(i + 1))), fixed: true, fetchedAt: FETCHED }));
/** 12/1〜12/16 の最低（いちばん低いのは 12/9 の 1.2）。 */
const WINTER = [5, 4.1, 3, 6, 2.5, 3.3, 4, 2, 1.2, 3, 4, 5, 2.2, 3.1, 1.9, 2.4];
const GAP = WINTER.map((v, i) => (i === 3 ? null : v));
const mk = (target: WeatherRow, days: AggDay[]): MinLowInput => minLowOf(periodLowDiffClaim({ target: dayValueClaim(target, P, "min"), place: P, days, now: "2027-08-01T09:00" }));
/** 対象の日の前の日までの季節の日々を、毎日同じ値で。 */
const flat = (target: string, v: number): AggDay[] => {
  const f = seasonLowFrame(target);
  return daysBetween(f.from, addDays(f.to, -1)).map((d) => ({ date: d, row: row(d, v), fixed: true, fetchedAt: FETCHED }));
};
/** 今日ここまでの観測の最低。期間は 12/1〜12/17（12/17 は 3.0）。 */
const soFar = (v: number, mins: (number | null)[] = [...WINTER, 3]) => mk({ ...row(TODAY, v), type: "forecast", observed: { upTo: 6, min: { n: 5 } } } as unknown as WeatherRow, period(mins));
const yday = (v: number, mins: (number | null)[] = WINTER, o: Partial<WeatherRow> = {}, po?: (d: string) => Partial<WeatherRow>) => mk(row("2026-12-17", v, o), period(mins, po));

const ALL = MIN_LOW.map((r) => r.id);
/**
 * 例の分け方（R7-05）。WT-18 で条件を外したときに誤って出た例が、どの種類の守りかを読めるように。
 *   意味：言葉の対象が別の物（鍵・相手・期間・基準日・保証・季節・今日ここまでの印・根拠）。
 *   境界：対象は同じで、値・程度・欠け・速報が線の向こう（差の符号・0・刻み・上限か確定か）。
 *   選び：別の言葉が成り立つ入力（その言葉の条件ではなく、並びと排他の側でも守られている）。
 */
type Sort = "意味" | "境界" | "選び";
type Case = { name: string; sort: Sort; in: () => MinLowInput; ctx?: WordContext; want: string | null; text?: string; not?: string };
const POS: Record<string, { in: () => MinLowInput; text: string }> = {
  "temp.min.today.toRecord": { in: () => soFar(1.8), text: "今日ここまでの最低気温は、今冬（12/1 から 17 日間）のいちばん低い最低気温まで、あと 0.6℃" },
  "temp.min.today.tie": { in: () => soFar(1.2), text: "今日ここまでで、今冬のいちばん低い最低気温に並びました" },
  "temp.min.today.record": { in: () => soFar(0.8), text: "今日ここまでで、今冬のいちばん低い最低気温を下回りました" },
  "temp.min.yesterday.toRecord": { in: () => yday(1.8), text: "昨日の最低気温は、今冬のいちばん低い最低気温まであと 0.6℃ でした" },
  "temp.min.yesterday.tie": { in: () => yday(1.2), text: "昨日の最低気温は、今冬のいちばん低い最低気温に並びました" },
  "temp.min.yesterday.record": { in: () => yday(0.8), text: "昨日の最低気温は、今冬でいちばん低くなりました" },
  "temp.min.yesterday.toRecord.atLeast": { in: () => yday(1.8, GAP), text: "昨日の最低気温は、今冬のいちばん低い最低気温まで少なくとも 0.6℃ ありました" },
  "temp.min.yesterday.lowestOfChecked": { in: () => yday(0.8, GAP), text: "昨日の最低気温は、今冬の確かめられた日の中でいちばん低い値でした" },
};
const tamper = (i: MinLowInput, f: (c: Claim) => Claim): MinLowInput => minLowOf(f(i.claim));
const key = (i: MinLowInput, k: Record<string, unknown>) => tamper(i, (c) => ({ ...c, key: { ...c.key, ...k } as Claim["key"] }));
/** 同じ組を夏に移す（対象の日と期間だけ。値・程度・根拠はそのまま）。 */
const summer = (i: MinLowInput, today: boolean) => {
  const d = today ? "2026-07-18" : "2026-07-17";
  return key(i, { span: { from: d, to: d }, against: { from: "2026-06-01", to: addDays(d, -1) } });
};
const CASES: Case[] = Object.entries(POS).flatMap(([id, p]): Case[] => [
  { name: `${id}：成り立つ`, sort: "選び", in: p.in, want: id, text: p.text },
  { name: `${id}：基準日が 1 日ずれる（W2-01）`, sort: "意味", in: p.in, ctx: { baseDate: "2026-12-19" }, want: null, not: id },
  { name: `${id}：相手が期間のいちばん低い値でない`, sort: "意味", in: () => key(p.in(), { partner: "near" }), want: null, not: id },
  { name: `${id}：期間の初めが季節の初めでない（WT-22・K17）`, sort: "意味", in: () => key(p.in(), { against: { from: "2026-12-02", to: (p.in().claim.key as { against: { to: string } }).against.to } }), want: null, not: id },
  { name: `${id}：期間の終わりが対象の日の前の日でない`, sort: "意味", in: () => key(p.in(), { against: { from: "2026-12-01", to: "2026-12-10" } }), want: null, not: id },
  { name: `${id}：予報の保証（WT-20）`, sort: "意味", in: () => tamper(p.in(), (c) => ({ ...c, guarantee: "forecast" })), want: null, not: id },
  { name: `${id}：今日ここまでの印が合わない`, sort: "意味", in: () => tamper(p.in(), (c) => ({ ...c, marks: c.marks.soFar ? {} : { soFar: true } })), want: null, not: id },
  { name: `${id}：比べの根拠（見せる差・確かめた日との関係）が無い`, sort: "意味", in: () => tamper(p.in(), (c) => ({ ...c, conds: { ...c.conds, lowest: undefined } })), want: null, not: id },
  { name: `${id}：夏の同じ組（季節の初めからの期間・基準日もそろえる。R5-06）`, sort: "意味", in: () => summer(p.in(), id.includes(".today.")), ctx: { baseDate: "2026-07-18" }, want: null, not: id },
  { name: `${id}：差の程度だけが違う`, sort: "境界", in: () => tamper(p.in(), (c) => ({ ...c, value: { ...c.value, kind: c.value.kind === "fixed" ? "lower" : "fixed" } })), want: null, not: id },
  ...Object.keys(POS).filter((o) => o !== id).map((o): Case => ({ name: `${id}：ほかの言葉の入力（${o}）`, sort: "選び", in: POS[o]!.in, want: null, not: id })),
]);
CASES.push(
  { sort: "選び", name: "R5-T19 今日ここまで：あと 0.6 → 並んだ → 下回った と移る", in: () => soFar(1.8), want: "temp.min.today.toRecord" },
  { sort: "意味", name: "R5-T11 7 月に冬の言葉を出さない（6/1〜7/16 のいちばん低い値を下回っても）", in: () => mk(row("2026-07-17", 20), flat("2026-07-17", 21)), ctx: { baseDate: "2026-07-18" }, want: null },
  { sort: "意味", name: "R5-T16 3/1 に昨日（2/28、冬）を振り返るのは冬の言葉", in: () => mk(row("2027-02-28", 0.5), flat("2027-02-28", 1.2)), ctx: { baseDate: "2027-03-01" }, want: "temp.min.yesterday.record" },
  { sort: "境界", name: "R5-05 期間の確かめた日のいちばん低い日が速報なら「確かめられた日の中でいちばん低い」と言わない", in: () => yday(0.8, GAP, {}, (d) => (d === "2026-12-09" ? { provider: "JMA-recent", quality: { min: "partial" } } : {})), want: null },
  { sort: "境界", name: "期間に速報の日があっても、少なくとも X℃ は言える（差の下限）", in: () => yday(1.8, WINTER, {}, (d) => (d === "2026-12-09" ? { provider: "JMA-recent", quality: { min: "partial" } } : {})), want: "temp.min.yesterday.toRecord.atLeast" },
  { sort: "境界", name: "今日ここまで・期間に欠け（上限どうし、不明）→ 出さない", in: () => soFar(1.8, [...GAP, 3]), want: null },
  { sort: "意味", name: "今日の最低が予報 → 出さない（W2-04・WT-20）", in: () => mk({ ...row(TODAY, 2), type: "forecast" }, period([...WINTER, 3])), want: null },
  { sort: "境界", name: "昨日が締めの前の速報（上限）→ 出さない（昨日の言葉は確定の対象だけ）", in: () => yday(1.8, WINTER, { provider: "JMA-recent", quality: { min: "partial" } }), want: null },
  { sort: "境界", name: "期間に欠け・差 0 → 出さない（仕様 10.4）", in: () => yday(1.2, GAP), want: null },
  { sort: "境界", name: "WT-09 期間に欠け・差が負は「いちばん低くなりました」と言わない（WT-17）", in: () => yday(0.8, GAP), want: "temp.min.yesterday.lowestOfChecked" },
  { sort: "境界", name: "R5-04 0.1℃ の刻みでない値（1.84）は主張が断るので出さない", in: () => yday(1.84), want: null },
);

const outcome = (rules: ReadonlyMap<string, WordRule<MinLowInput>>, c: Case) => sayOneOf(c.not != null ? [c.not] : ALL, rules, c.in(), c.ctx ?? BASE);
const ok = (rules: ReadonlyMap<string, WordRule<MinLowInput>>, c: Case) => {
  const r = outcome(rules, c);
  const id = r.kind === "accepted" ? r.wordId : null;
  if (c.not != null) return id !== c.not;
  return id === c.want && (c.text == null || (r.kind === "accepted" && r.text === c.text));
};

describe("今冬のいちばん低い最低気温との比べの言葉（10.4）", () => {
  for (const c of CASES)
    it(c.name, () => {
      const r = outcome(MIN_LOW_BY_ID, c);
      const id = r.kind === "accepted" ? r.wordId : null;
      if (c.not != null) expect(id).not.toBe(c.not);
      else expect(id).toBe(c.want);
      if (c.text && r.kind === "accepted") expect(r.text).toBe(c.text);
    });
  it("台帳の縮退：無い ID も循環も無い", () => {
    expect(fallbackErrors(MIN_LOW)).toEqual([]);
  });
});

// R6-04：条件ごとに、外したとき誤って出た例の名前を記録に残す（test/words/minLow.wt18.json）。条件と反証の例の対応を後から読めるように。
// R7-05：例は「意味・境界・選び」に分けて記録する（上の Sort）。記録の書き直しと照らしは別の手順：
//   照らし（CI）：npx vitest run test/words/minLow.test.ts（記録と違えば落ちる。書き直さない）
//   書き直し：WT18_WRITE=1 npx vitest run test/words/minLow.test.ts -t "WT-18 の記録を書き直す"（書くだけで照らさない。差分を見て確かめてからコミット）
const WT18_FILE = join(dirname(fileURLToPath(import.meta.url)), "minLow.wt18.json");
const WT18_WRITE = !!process.env.WT18_WRITE;
const wrongOf = (r: WordRule<MinLowInput>, c: string) => {
  const broken: WordRule<MinLowInput> =
    c === "form" ? { ...r, formOf: () => Object.keys(r.forms)[0] as FormKey } : { ...r, conditions: r.conditions.map((x) => (x.id === c ? { ...x, evaluate: () => "satisfied" as const } : x)) };
  const rules = new Map(MIN_LOW_BY_ID);
  rules.set(r.id, broken);
  const wrong = CASES.filter((k) => k.want !== r.id && (() => { const o = outcome(rules, k); return o.kind === "accepted" && o.wordId === r.id; })());
  return Object.fromEntries((["意味", "境界", "選び"] as const).map((s) => [s, wrong.filter((k) => k.sort === s).map((k) => k.name)]).filter(([, v]) => v.length > 0));
};
const wt18Table = () => Object.fromEntries(MIN_LOW.map((r) => [r.id, Object.fromEntries([...r.conditions.map((x) => x.id), "form"].map((c) => [c, wrongOf(r, c)]))]));
describe("R6-04・R7-05 WT-18 の記録：条件と、外すと誤って出た例（意味・境界・選び）", () => {
  it.skipIf(WT18_WRITE)("記録と同じ", () => {
    expect(wt18Table()).toEqual(JSON.parse(readFileSync(WT18_FILE, "utf8")));
  });
  it.runIf(WT18_WRITE)("WT-18 の記録を書き直す", () => {
    writeFileSync(WT18_FILE, `${JSON.stringify(wt18Table(), null, 2)}\n`);
  });
  // 選びの例だけで落ちる条件は、並びと排他が守っているだけで、その言葉の条件としては反証が無い（R7-05 で数えたときは 0）。
  it("どの条件も、意味か境界の例で落ちる", () => {
    const weak = Object.entries(wt18Table()).flatMap(([w, cs]) => Object.entries(cs).filter(([, v]) => !("意味" in v) && !("境界" in v)).map(([c]) => `${w} の ${c}`));
    expect(weak).toEqual([]);
  });
  it("どの例も分け方を持つ", () => {
    expect(CASES.filter((k) => !["意味", "境界", "選び"].includes(k.sort)).map((k) => k.name)).toEqual([]);
  });
});

describe("WT-18：条件を 1 つずつ外すと、どれかの例が落ちる", () => {
  for (const r of MIN_LOW)
    for (const c of [...r.conditions.map((x) => x.id), "form"])
      it(`${r.id} の ${c}`, () => {
        const broken: WordRule<MinLowInput> =
          c === "form" ? { ...r, formOf: () => Object.keys(r.forms)[0] as FormKey } : { ...r, conditions: r.conditions.map((x) => (x.id === c ? { ...x, evaluate: () => "satisfied" as const } : x)) };
        const rules = new Map(MIN_LOW_BY_ID);
        rules.set(r.id, broken);
        expect(CASES.every((k) => ok(MIN_LOW_BY_ID, k))).toBe(true);
        // 落ちたわけが「その言葉が出てはいけない例で、その言葉が出た」ことだけを数える（R5-11：例外や別の言葉のずれで落ちたのは数えない）
        const wrong = CASES.filter((k) => k.want !== r.id && (() => { const o = outcome(rules, k); return o.kind === "accepted" && o.wordId === r.id; })());
        expect(wrong.length).toBeGreaterThan(0);
      });
});

// R6-03：その時点で取れたデータと、その時点の時計で確かめる（上の例は値の比べなので、取得の時刻と今を先の日にしている）。
// 期間の日はどれも次の日の 1 時に取った（締めのあと）。今日の行は今日ここまでの観測を重ねた予報の行、0 時の締めの前は速報。
describe("R6-03 その時点で言えること（基準日・観測の時刻・取得の時刻・WPE の今をそろえる）", () => {
  const fetched = (d: string) => Date.parse(`${addDays(d, 1)}T01:00:00+09:00`);
  const winter = (until: string): AggDay[] => daysBetween("2026-12-01", until).map((d, i) => ({ date: d, row: row(d, [...WINTER, 3][i]!), fixed: true, fetchedAt: fetched(d) }));
  const say = (target: WeatherRow, days: AggDay[], base: string, now: string) => {
    const r = sayOneOf(ALL, MIN_LOW_BY_ID, minLowOf(periodLowDiffClaim({ target: dayValueClaim(target, P, "min"), place: P, days, now })), { baseDate: base });
    return r.kind === "accepted" ? r.wordId : null;
  };
  const today = (v: number, upTo: number) => ({ ...row(TODAY, v), type: "forecast", observed: { upTo, min: { n: upTo } } }) as unknown as WeatherRow;
  it("R6-T08 12/18 の朝：5 時 1.8℃ → 6 時 1.2℃ → 7 時 0.8℃ で、あと 0.6 → 並んだ → 下回った", () => {
    const ds = winter("2026-12-17");
    expect(say(today(1.8, 5), ds, TODAY, "2026-12-18T05:10")).toBe("temp.min.today.toRecord");
    expect(say(today(1.2, 6), ds, TODAY, "2026-12-18T06:10")).toBe("temp.min.today.tie");
    expect(say(today(0.8, 7), ds, TODAY, "2026-12-18T07:10")).toBe("temp.min.today.record");
  });
  it("R6-T06・T07 日付が変わると今日の言葉は引っ込み、締めの前の速報の間は昨日の言葉も出さない。締めのあとで昨日の言葉になる", () => {
    const ds = winter("2026-12-17");
    // 23:59：まだ 12/18 が今日
    expect(say(today(0.8, 23), ds, TODAY, "2026-12-18T23:59")).toBe("temp.min.today.record");
    // 0:10：基準日は 12/19。12/18 は締めの前の速報（最低は上限）なので、昨日の確定した言葉は出さない
    const early = row(TODAY, 0.8, { provider: "JMA-recent", quality: { min: "partial" } });
    expect(say(early, ds, "2026-12-19", "2026-12-19T00:10")).toBeNull();
    // 締めのあと：12/18 の最低は確定
    expect(say(row(TODAY, 0.8), ds, "2026-12-19", "2026-12-19T01:30")).toBe("temp.min.yesterday.record");
  });
});

describe("R6-05・R5-T20・T21・R5-09 根拠と三値", () => {
  it("使わなかった日とわけ（WPE の採否から）、期間の取得の時点", () => {
    const c = yday(1.8, GAP).claim;
    expect(c.conds.lowest?.excluded).toEqual([{ date: "2026-12-04", why: "行が無い" }]);
    expect(c.conds.lowest?.asOf).toBe("2027-08-01T09:00");
  });
  it("R5-T21 同じ鍵でも、期間の取得の時点が違えば根拠が違う", () => {
    const later = period(WINTER).map((d) => ({ ...d, fetchedAt: Date.parse("2027-08-02T00:00:00Z") }));
    const a = sayOneOf(ALL, MIN_LOW_BY_ID, yday(1.8), BASE);
    const b = sayOneOf(ALL, MIN_LOW_BY_ID, mk(row("2026-12-17", 1.8), later), BASE);
    expect(a.kind === "accepted" && b.kind === "accepted" && a.evidence[0] === b.evidence[0] && a.evidence[1] !== b.evidence[1]).toBe(true);
  });
  it("R5-T20 観測値が訂正されれば（0.8 → 1.3）言葉は判定し直され、根拠も変わる", () => {
    const a = sayOneOf(ALL, MIN_LOW_BY_ID, yday(0.8), BASE);
    const b = sayOneOf(ALL, MIN_LOW_BY_ID, yday(1.3), BASE);
    expect([a.kind === "accepted" && a.wordId, b.kind === "accepted" && b.wordId]).toEqual(["temp.min.yesterday.record", "temp.min.yesterday.toRecord"]);
    expect(a.kind === "accepted" && b.kind === "accepted" && a.evidence[1] !== b.evidence[1]).toBe(true);
  });
  // 根拠の 1 つ目は、渡した主張そのものの鍵の文字（R5-08。12/23 に鍵の文字を受け取る形にしたので、組の取り違えと抜けをここで見つける）。
  it("根拠の鍵の文字は、その主張の鍵から作った文字", () => {
    for (const p of Object.values(POS)) {
      const i = p.in();
      const r = sayOneOf(ALL, MIN_LOW_BY_ID, i, BASE);
      expect(r.kind === "accepted" && r.evidence[0]).toBe(claimKeyText(i.claim.key));
    }
  });
  // R7-03：主張の状態の版。鍵（evidence[0]）が同じでも、保証・採否が変われば evidence[1] が変わる。
  const ev = (i: MinLowInput) => {
    const r = sayOneOf(ALL, MIN_LOW_BY_ID, i, BASE);
    return r.kind === "accepted" ? { id: r.wordId, key: r.evidence[0], state: r.evidence[1] } : null;
  };
  const differ = (a: MinLowInput, b: MinLowInput) => {
    const x = ev(a)!;
    const y = ev(b)!;
    expect(x.key).toBe(y.key);
    expect(x.state).not.toBe(y.state);
    return [x, y] as const;
  };
  it("R7-T09 いちばん低い日が変わっても値が同じ（12/9 の 1.2 → 12/15 の 1.2）なら、言葉は同じで根拠が違う", () => {
    const moved = WINTER.map((v, i) => (i === 8 ? 1.9 : i === 14 ? 1.2 : v));
    const [x, y] = differ(yday(1.8), yday(1.8, moved));
    expect(x.id).toBe(y.id);
    expect(JSON.parse(y.state.slice(6)).low).toEqual({ v: 1.2, kind: "fixed", t: "2026-12-15", same: 1 });
  });
  it("R7-T10 欠けた日が埋まれば（下限 → 確定）根拠が違う", () => {
    const [x, y] = differ(yday(1.8, GAP), yday(1.8));
    expect([JSON.parse(x.state.slice(6)).adoption.used, JSON.parse(y.state.slice(6)).adoption.used]).toEqual([15, 16]);
  });
  it("R7-T11 同じ値の日が増えれば（いちばん低い 1.2 が 2 日）根拠が違う", () => {
    const twice = WINTER.map((v, i) => (i === 15 ? 1.2 : v));
    const [x, y] = differ(yday(1.8), yday(1.8, twice));
    expect(x.id).toBe(y.id);
    expect(JSON.parse(y.state.slice(6)).low.same).toBe(2);
  });
  it("R7-T12 今日ここまでの時刻が進めば、値が同じでも根拠が違う", () => {
    const at = (upTo: number) => mk({ ...row(TODAY, 1.8), type: "forecast", observed: { upTo, min: { n: upTo } } } as unknown as WeatherRow, period([...WINTER, 3]));
    const [x, y] = differ(at(6), at(7));
    expect(x.id).toBe(y.id);
  });
  it("R7-T13 期間の日の品質が変われば（速報で上限に）根拠が違う", () => {
    const early = (d: string): Partial<WeatherRow> => (d === "2026-12-16" ? { provider: "JMA-recent", quality: { min: "partial" } } : {});
    const a = yday(0.8);
    const b = yday(0.8, WINTER, {}, early);
    expect(JSON.parse(lowStateText(b.claim).slice(6)).adoption.limited).toBe(1);
    expect(lowStateText(a.claim)).not.toBe(lowStateText(b.claim));
  });
  it("R7-T14 同じ主張を作り直せば根拠は同じ", () => {
    expect(ev(yday(1.8))).toEqual(ev(yday(1.8)));
    expect(ev(soFar(1.8))).toEqual(ev(soFar(1.8)));
  });
  // R7-04（12/18 直した。前は既知の失敗）：入口を通ったあとの早い return でも、分かっている範囲の採否を主張に残す。
  it("R7-T15 対象の日の最低が無くても、期間の採否（使わなかった日）は主張に残る", () => {
    const c = mk(row("2026-12-17", 1.8, { min: null } as unknown as Partial<WeatherRow>), period(GAP)).claim;
    expect(c.value.kind).toBe("unknown");
    expect(c.conds.lowest?.excluded).toEqual([{ date: "2026-12-04", why: "行が無い" }]);
    expect(c.conds.lowest?.used).toBe(WINTER.length - 1);
    // 比べていないので、比べの欄は持たない（言葉はどれも成り立たない）。
    expect([c.conds.lowest?.checked, c.conds.lowest?.kinds, c.conds.lowest?.shown]).toEqual([undefined, undefined, undefined]);
    expect(lowStateText(c)).toContain('"excluded":[["2026-12-04","行が無い"]]');
    expect(MIN_LOW.filter((r) => r.conditions.every((x) => x.evaluate(mk(row("2026-12-17", 1.8, { min: null } as unknown as Partial<WeatherRow>), period(GAP)), BASE) === "satisfied"))).toEqual([]);
  });
  it("R7-T15b 期間に使える日が無くても、予定の日数と使わなかった日は主張に残る", () => {
    // 行はあるが最低の値が無い日だけ（行がどれも無いと、出どころの分からない系列として入口が断る）。
    const c = mk(row("2026-12-17", 1.8), period(WINTER, () => ({ min: null }) as unknown as Partial<WeatherRow>)).claim;
    expect([c.value.kind, c.value.why]).toEqual(["unknown", "short"]);
    expect(c.conds.expectedDays).toBe(WINTER.length);
    expect(c.conds.excluded).toHaveLength(WINTER.length);
    expect(c.conds.lowest).toBeUndefined();
  });
  it("R5-09 差が不明なら値の種類の条件は unknown（反証ではない）、種類が別なら violated", () => {
    const r = MIN_LOW_BY_ID.get("temp.min.yesterday.toRecord")!;
    const kind = r.conditions.find((x) => x.id === "kind.fixed")!;
    const unknown = mk(row("2026-12-17", 1.8), period(WINTER.map(() => null)));
    expect([kind.evaluate(unknown, BASE), kind.evaluate(yday(1.8, GAP), BASE), kind.evaluate(yday(1.8), BASE)]).toEqual(["unknown", "violated", "satisfied"]);
  });
});
