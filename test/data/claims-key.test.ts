// 意味の鍵（段3 の最初の条件 2）。鍵は「同じ問いか」を言う：同じ集まり・同じ比べ方・同じ定義の版なら同じ鍵、どれかが違えば違う鍵。
// 前は端の 2 日だけで、11/1〜30 の全部・11/1 と 11/30 だけ・朝だけが同じ鍵だった（段2 完了審査 A の SA-C-10）。
// 12/14 意味の鍵の独立審査で形を直した（書式 v2）：差は比べる相手の集まりと比べ方を持つ（MK-01）、定義は版つき（MK-07）、
// 単独の値は表示の役（どちらの列か）を持たない（判断 2）、集まりの入口で日付と時間帯を確かめる（MK-09）、向きは項目の桁で（MK-11）。
// 鍵は A の単独の値だけでなく、B の単独の値・差の両方で確かめる（MK-12）。答えは手で書いた。
import { NO_USED } from "../support/pairs";
import { describe, it } from "vitest";
import { dayValueClaim } from "../../shared/claims/day";
import { claimKeyText, monthRainClaims, setOf, yearRainClaims } from "../../shared/claims/period";
import { planOf } from "../../shared/claims/plan";
import { CLAIM_DIGITS, type Claim, type ClaimKey } from "../../shared/claims/types";
import { addDays } from "../../shared/dates";
import { sameDatePairs, sameWeekdayBack } from "../../shared/prevYear";
import { SUN_BANDS } from "../../shared/timeBands";

function same(got: unknown, want: unknown) {
  const g = JSON.stringify(got);
  const w = JSON.stringify(want);
  if (g !== w) throw new Error(`出た：${g}\n要る：${w}`);
}
function differ(a: string, b: string) {
  if (a === b) throw new Error(`同じ鍵になった：${a}`);
}
function throws(f: () => unknown, part: string) {
  try {
    f();
  } catch (e) {
    if (String(e).includes(part)) return;
    throw new Error(`別のわけで投げた：${String(e)}`);
  }
  throw new Error(`投げなかった（要る：${part}）`);
}
const nov = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
const S = { rain: 1, q: {} };
/** 月の 3 つの主張（今年・前年・差）。A の日々と時間帯から、前年同曜日の計画を作る。 */
const month = (days: string[], bands?: string[] | null, place = "47893") =>
  monthRainClaims({ place, grain: "month", plan: planOf({ partner: "sameWeekday", a: days, b: days.map(sameWeekdayBack), bands }), a: S, b: S, pair: undefined });
const yearOf = (y: number) => {
  const days = Array.from({ length: y % 4 ? 365 : 366 }, (_, i) => addDays(`${y}-01-01`, i));
  const pd = sameDatePairs(days);
  return yearRainClaims({ place: "47893", grain: "year", plan: planOf({ partner: "calendar", a: pd.a, b: pd.b, onlyA: pd.onlyA, onlyB: pd.onlyB }), a: S, b: S, pair: undefined });
};
const keyOf = (a: ReturnType<typeof setOf>) => claimKeyText({ place: "47893", item: "rain", grain: "month", span: a, side: "value", def: "period.rainTotal", rev: 1, rules: "pair.weekday@1" });
const k = (c: Claim) => claimKeyText(c.key);
const role = (cs: Claim[], s: "a" | "b") => cs.find((c) => c.role?.side === s)!;
const diffOf = (cs: Claim[], partner = "sameWeekday") => cs.find((c) => c.key.side === "diff" && c.key.partner === partner)!;

describe("集まりの形（setOf）", () => {
  it("1 か月の全部は期間だけ（days も bands も持たない）", () => same(setOf(nov), { from: "2026-11-01", to: "2026-11-30" }));
  it("端の 2 日だけは、選んだ日を持つ", () => same(setOf(["2026-11-30", "2026-11-01"]), { from: "2026-11-01", to: "2026-11-30", days: "2026-11-01,2026-11-30" }));
  it("続きの日は区間にまとめる（月をまたいでも）", () =>
    same(setOf(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-05"]), { from: "2026-11-29", to: "2026-12-05", days: "2026-11-29..2026-12-01,2026-12-05" }));
  it("時間帯は並べてつなぐ。無い・空なら持たない", () => {
    same(setOf(nov, new Set(["noon", "morning"])), { from: "2026-11-01", to: "2026-11-30", bands: "morning+noon" });
    same(setOf(nov, null), { from: "2026-11-01", to: "2026-11-30" });
    same(setOf(nov, []), { from: "2026-11-01", to: "2026-11-30" });
  });
  it("並びと重なりによらず同じ形", () => same(setOf(["2026-11-03", "2026-11-01", "2026-11-03"]), setOf(["2026-11-01", "2026-11-03"])));
});

describe("集まりの入口で確かめる（MK-09・T05・T06）", () => {
  it("暦に無い日は断る。うるう年の 2/29 は受ける", () => {
    throws(() => setOf(["2025-02-29"]), "暦に無い日 2025-02-29");
    same(setOf(["2024-02-29"]), { from: "2024-02-29", to: "2024-02-29" });
  });
  it("知らない時間帯の名前は断る（つないだ文字を 1 つの名前として渡さない）", () => throws(() => setOf(nov, ["morning+noon"]), "知らない時間帯 morning+noon"));
  it("日の無い集まりは作らない（空を「全部」と読まない）", () => throws(() => setOf([]), "日が無い"));
  it("全部の帯を並べたもの（時間ごとの値から足し直す）と、1 日まるごと（日の行の値）は別の鍵", () =>
    differ(keyOf(setOf(nov, SUN_BANDS.map((b) => b.id))), keyOf(setOf(nov))));
});

describe("鍵：審査で同じになっていた 3 つが別の鍵（SA-C-10）", () => {
  const all = keyOf(setOf(nov));
  it("11/1〜30 の全部と、11/1 と 11/30 だけ", () => differ(all, keyOf(setOf(["2026-11-01", "2026-11-30"]))));
  it("11/1〜30 の全部と、朝だけ", () => differ(all, keyOf(setOf(nov, ["morning"]))));
  it("同じ選び方は同じ鍵（入れた順によらない）", () => same(keyOf(setOf([...nov].reverse(), ["noon", "morning"])), keyOf(setOf(nov, ["morning", "noon"]))));
});

describe("鍵の書式 v3（手で書いた答え）", () => {
  it("差は相手の集まり・比べ方・定義の版を持つ", () =>
    same(k(diffOf(month(nov))), "v3|47893|rain|month|2026-11-01..2026-11-30|||diff|2025-11-02..2025-12-01|||sameWeekday|period.rainTotal@1|pair.weekday@1"));
  it("単独の値は役を持たない（今年の列も前年の列も、集まりと定義だけ）", () => {
    const cs = month(nov, ["morning"]);
    same([k(role(cs, "a")), k(role(cs, "b"))], ["v3|47893|rain|month|2026-11-01..2026-11-30||morning|value|||period.rainTotal@1|band.complete@1+pair.weekday@1", "v3|47893|rain|month|2025-11-02..2025-12-01||morning|value|||period.rainTotal@1|band.complete@1+pair.weekday@1"]);
  });
});

describe("差は比べる相手を鍵に持つ（MK-01・T01・T02）", () => {
  const base = diffOf(month(nov)).key as Extract<ClaimKey, { side: "diff" }>;
  it("A が同じで B の日々が違えば別の鍵", () => differ(claimKeyText(base), claimKeyText({ ...base, against: setOf(nov.map((d) => addDays(d, -371))) })));
  it("A が同じで B の端は同じ、中の日だけ違えば別の鍵", () =>
    differ(claimKeyText(base), claimKeyText({ ...base, against: { ...base.against, days: "2025-11-02..2025-11-30,2025-12-01" } })));
  it("A が同じで B だけ時間帯が違えば別の鍵", () => differ(claimKeyText(base), claimKeyText({ ...base, against: { ...base.against, bands: "morning" } })));
  it("前年同曜日の計画に 7 日ずれた B は渡せない（断る）", () =>
    throws(() => planOf({ partner: "sameWeekday", a: nov, b: nov.map((d) => addDays(d, -371)) }), "sameWeekday の決まりと違う"));
});

describe("どの側でも鍵が選び方に従う（MK-12・T03・T04）", () => {
  const all = month(nov);
  const edges = month(["2026-11-01", "2026-11-30"]);
  const morning = month(nov, ["morning"]);
  it("前年の側の単独の値も、選んだ日々と時間帯で別の鍵", () => {
    differ(k(role(all, "b")), k(role(edges, "b")));
    differ(k(role(all, "b")), k(role(morning, "b")));
  });
  it("差も、選んだ日々と時間帯で別の鍵", () => {
    differ(k(diffOf(all)), k(diffOf(edges)));
    differ(k(diffOf(all)), k(diffOf(morning)));
    // 帯どうし（朝と昼過ぎ）も別の鍵。1 日まるごとと帯は、決まりの版（band.complete）でも分かれるので、帯の欄を確かめるのはここ（12/15 順 4）。
    differ(k(diffOf(morning)), k(diffOf(month(nov, ["noon"]))));
  });
  it("計画は日の順で、同じ日を 2 つ持たない（並べ替えは組ごと呼ぶ側で）", () => {
    throws(() => planOf({ partner: "sameWeekday", a: [...nov].reverse(), b: [...nov].reverse().map(sameWeekdayBack) }), "日の順でない");
    throws(() => planOf({ partner: "sameWeekday", a: [nov[0]!, nov[0]!], b: [sameWeekdayBack(nov[0]!), sameWeekdayBack(nov[0]!)] }), "日の順でない");
  });
});

describe("地点・項目・粒度・比べ方・向き（T07・T08）", () => {
  const d = diffOf(month(nov)).key;
  it("地点が違えば別の鍵", () => differ(k(diffOf(month(nov))), k(diffOf(month(nov, null, "44132")))));
  it("項目・粒度が違えば別の鍵", () => {
    differ(claimKeyText(d), claimKeyText({ ...d, item: "max" }));
    differ(claimKeyText(d), claimKeyText({ ...d, grain: "year" }));
  });
  it("年の共通の日の差と暦の差は別の鍵。どちらも選んだ範囲（2/29 を含む）を持つ（判断 3）", () => {
    const y = yearOf(2024);
    differ(k(diffOf(y, "common")), k(diffOf(y, "calendar")));
    same(diffOf(y, "common").key.span, { from: "2024-01-01", to: "2024-12-31" });
  });
  it("A と B を入れ替えた差は別の鍵", () => {
    const x = d as Extract<ClaimKey, { side: "diff" }>;
    differ(claimKeyText(x), claimKeyText({ ...x, span: x.against, against: x.span }));
  });
});

describe("同じ値は役が違っても同じ鍵（判断 2・T10）", () => {
  it("2023 年の雨：2024 年を見たときの前年の列と、2023 年を見たときの今年の列は同じ鍵。役は別", () => {
    const asB = role(yearOf(2024), "b");
    const asA = role(yearOf(2023), "a");
    same(k(asB), k(asA));
    same([asB.role?.side, asA.role?.side], ["b", "a"]);
  });
});

describe("定義の版（MK-07・T25）と向きの桁（MK-11・T29）", () => {
  it("定義の版は意味の台帳の rev。版が違えば別の鍵", () => {
    const c = diffOf(month(nov));
    same(c.key.rev, 1);
    differ(claimKeyText(c.key), claimKeyText({ ...c.key, rev: 2 }));
  });
  it("向きは項目の桁（雨は 1 桁）：22.14 と 22.06 は「同じ」。呼ぶ側は桁を渡さない", () => {
    same(CLAIM_DIGITS.rain, 1);
    const pl = planOf({ partner: "sameWeekday", a: nov, b: nov.map(sameWeekdayBack) });
    const c = monthRainClaims({ place: "47893", grain: "month", plan: pl, a: S, b: S, pair: { a: 22.14, b: 22.06, d: 0.08, pairs: 30, expected: 30, used: NO_USED } });
    same(diffOf(c).answer?.dir, "=");
  });
});

describe("決まりの版（MK-07・T26、shared/claims/rules.ts）とデータの訂正（T25）", () => {
  const row = (o: Record<string, unknown> = {}) => ({ date: "2026-11-01", n: 1, type: "actual", provider: "JMA", raw: {}, quality: {}, max: 20, min: 10, rain: 3, ...o }) as never;
  it("帯を選んだ期間の主張は、時間帯の決まりの版も持つ。1 日まるごとは比べ方の計画の版だけ", () => {
    same([role(month(nov), "a").key.rules, role(month(nov, ["morning"]), "a").key.rules, diffOf(month(nov, ["morning"])).key.rules], ["pair.weekday@1", "band.complete@1+pair.weekday@1", "band.complete@1+pair.weekday@1"]);
  });
  it("日の主張は日の対象の決まりの版を持つ。帯の行なら時間帯の決まりの版も", () => {
    same([dayValueClaim(row(), "47893", "rain").key.rules, dayValueClaim(row(), "47893", "rain", ["morning"]).key.rules], ["day.target@2", "band.complete@1+day.target@2"]);
  });
  it("決まりの版が違えば別の鍵（定義の版が同じでも）", () => {
    const c = diffOf(month(nov));
    differ(claimKeyText(c.key), claimKeyText({ ...c.key, rules: "pair.weekday@2" }));
  });
  it("データの訂正（訂正の版 0→3、雨 3→5mm）は、同じ問いの別の入力：鍵は同じで値が違う。訂正の版を定義の版にしない", () => {
    const before = dayValueClaim(row(), "47893", "rain");
    const after = dayValueClaim(row({ rev: 3, rain: 5 }), "47893", "rain");
    same(claimKeyText(after.key), claimKeyText(before.key));
    same([before.value.v, after.value.v, after.key.rev], [3, 5, 1]);
  });
  it("期間の主張も、片側の値が訂正で変わっても鍵は同じ（鍵は計画と定義と決まりからだけ）", () => {
    const pl = planOf({ partner: "sameWeekday", a: nov, b: nov.map(sameWeekdayBack) });
    const was = monthRainClaims({ place: "47893", grain: "month", plan: pl, a: { rain: 10, q: {} }, b: S, pair: undefined });
    const now = monthRainClaims({ place: "47893", grain: "month", plan: pl, a: { rain: 12, q: {} }, b: S, pair: undefined });
    same(now.map(k), was.map(k));
  });
});
