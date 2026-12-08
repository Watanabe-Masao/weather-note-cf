// 組み合わせ自身の golden（WPE M1a、設計審査 MD-19・M1A-14、中間審査 MI-06・MI-07、反証 MD-T15、2026-12-06）。
// 演算の golden（op-golden.json）は登録した演算（OPS）だけを見るので、組み合わせ（recipe.wetCool@4 など）の答えが変わっても気づかない。
// ここで組み合わせの答えを、資産の名前（id@版）× 事例の名前ごとに固定する（MI-07：守る単位は資産・版・事例）。
//   - 記録のある事例の答えが変わる → 落ちる（書き直しも断る）。意味や答えが変わるなら版を上げる。
//   - 記録のある事例が消える → 落ちる（無断で消さない）。
//   - 同じ版に新しい事例を足す・新しい組み合わせや新しい版を登録する → npm run wpe-map（WPE_MAP_WRITE=1）で足せる。足すまでは落ちる。
//   - 登録した組み合わせは、すべて事例を持つ。
// 事例の名前と、実際に確かめている境目がずれないよう、境目の事例には「意図」の確かめを付ける（MI-06）。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { runRainCool } from "../../shared/wpe/rainCool";
import { RECIPES, recipeName, runWetCool } from "../../shared/wpe/recipes";
import type { CombinedOutcome } from "../../shared/wpe/types";
import { hourly } from "./parity";

const FILE = resolve(__dirname, "recipe-golden.json");
const WRITE = !!process.env.WPE_MAP_WRITE;
/**
 * 足すだけの変更（12/8 渡辺さん、engineering-principles 8章 5）：「資産の id@版:欄,欄」。記録し直すときだけ使う。
 * 例：WPE_GOLDEN_ADDED="recipe.rainCool@1:missing" npm run wpe-map
 */
const ADDED = process.env.WPE_GOLDEN_ADDED ?? "";

const z = (n: number) => Array<number>(n).fill(0);
const flat = (n: number, x: number) => Array<number>(n).fill(x);
/** 24 時間にそろえる（足りない分は最後の値、長すぎれば投げる：事例の書き間違いを見つける）。 */
const fit = (v: (number | null)[]) => {
  if (v.length > 24) throw new Error(`事例が 24 時間より長い（${v.length}）`);
  return [...v, ...Array<number | null>(24 - v.length).fill(v[v.length - 1] ?? 0)];
};
const rain = (v: (number | null)[]) => hourly("hour.rain", "rain", "mm", fit(v));
const temp = (v: (number | null)[]) => hourly("hour.temp", "temp", "℃", fit(v));
const hum = (v: (number | null)[]) => hourly("hour.humidity", "humidity", "%", fit(v));

/** recipe.wetCool@4 の決まった事例（24 時間）。名前は「何を固定するか」。 */
const WETCOOL: Record<string, () => CombinedOutcome> = {
  // 1つの雨・気温の下がりと湿度の上がりが雨と重なる → 成立
  match: () => runWetCool(rain([...z(10), 8, 4, ...z(12)]), temp([...flat(10, 15), 14, 12.5, 11.8, ...flat(11, 11.5)]), hum([...flat(10, 62), 70, 84, 90, ...flat(11, 91)])),
  // 雨はあるが気温が下がらない → 不成立
  noDrop: () => runWetCool(rain([...z(10), 8, 4, ...z(12)]), temp(flat(24, 15)), hum([...flat(10, 62), 70, 84, 90, ...flat(11, 91)])),
  // 雨が無い → 不成立
  noRain: () => runWetCool(rain(z(24)), temp([...flat(10, 15), 14, 12.5, 11.8, ...flat(11, 11.5)]), hum([...flat(10, 62), 70, 84, 90, ...flat(11, 91)])),
  // 雨が2回。最初の雨には気温の下がりが重ならず、2回目の雨に重なる（代表の選び方と順）
  secondRain: () =>
    runWetCool(rain([...z(3), 6, 3, ...z(10), 7, 4, ...z(5)]), temp([...flat(15, 16), 15, 13.5, 12.6, ...flat(6, 12.5)]), hum([...flat(15, 60), 70, 82, 90, ...flat(6, 91)])),
  // 雨が2回とも重なる（どちらを代表にするか）
  bothRains: () =>
    runWetCool(
      rain([...z(3), 6, 3, ...z(10), 7, 4, ...z(5)]),
      temp([...flat(3, 18), 17, 15.5, 14.8, ...flat(9, 14.8), 14, 12.5, 11.6, ...flat(6, 11.5)]),
      hum([...flat(3, 55), 65, 78, 85, ...flat(9, 85), 87, 92, 96, ...flat(6, 96)]),
    ),
  // 許す差（lag 1 時間）で広げた雨の区間と、気温の下がりが正の長さで重なる（共通 10〜11時）。名前と違い「ちょうど接する境目」ではない
  //  （中間審査 MI-06。記録を守るため名前は変えず、ちょうど接する事例は lagTouch に足した）
  lagEdge: () => runWetCool(rain([...z(8), 5, 5, ...z(14)]), temp([...flat(11, 15), 14, 12.5, 12, ...flat(10, 12)]), hum([...flat(8, 60), 72, 85, 90, ...flat(13, 90)])),
  // 気温の下がりが lag を超えて離れる
  lagOver: () => runWetCool(rain([...z(8), 5, 5, ...z(14)]), temp([...flat(14, 15), 14, 12.5, 12, ...flat(7, 12)]), hum([...flat(8, 60), 72, 85, 90, ...flat(13, 90)])),
  // 雨のまわりに欠測（雨の増加が確かめられない）
  rainGaps: () => runWetCool(rain([...z(4), 1.3, null, 2.7, 0.1, null, 0.35, ...z(14)]), temp([...flat(10, 15), 14, 12.5, 11.8, ...flat(11, 11.5)]), hum([...flat(10, 62), 70, 84, 90, ...flat(11, 91)])),
  // 気温に欠測（候補が確かめられない）
  tempGaps: () => runWetCool(rain([...z(10), 8, 4, ...z(12)]), temp([...flat(10, 15), null, null, null, ...flat(11, 11.5)]), hum([...flat(10, 62), 70, 84, 90, ...flat(11, 91)])),
  // 雨の増加は 1.5 mm（名前と違い、しきい値ちょうどではない：MI-06。ちょうどは rainRiseExact に足した）
  rainRiseEdge: () => runWetCool(rain([...z(8), 0.5, 0.5, 0.5, 1, 1, 0.5, ...z(10)]), temp([...flat(10, 15), 14, 12.5, 11.8, ...flat(11, 11.5)]), hum([...flat(10, 62), 70, 84, 90, ...flat(11, 91)])),
  // 上書きしたパラメータ（lag 0）
  lagZero: () => runWetCool(rain([...z(8), 5, 5, ...z(14)]), temp([...flat(11, 15), 14, 12.5, 12, ...flat(10, 12)]), hum([...flat(8, 60), 72, 85, 90, ...flat(13, 90)]), { lag: 0 }),
  // ── 中間審査 MI-06 で足した境目（wetCool を移す前の前提）──
  // 許す差でちょうど接するだけ（広げた雨の区間 7〜11時、気温の下がり 11〜14時）→ 共通が無く不成立
  lagTouch: () => runWetCool(rain([...z(8), 5, 5, ...z(14)]), temp([...flat(12, 15), 14, 12.5, 12, ...flat(9, 12)]), hum([...flat(8, 60), 72, 85, 90, ...flat(13, 90)])),
  // 雨の増加が 1.0 mm ちょうど → 成立
  rainRiseExact: () => runWetCool(rain([...z(10), 0.5, 0.5, ...z(12)]), temp([...flat(10, 15), 14, 12.5, 11.8, ...flat(11, 11.5)]), hum([...flat(10, 62), 70, 84, 90, ...flat(11, 91)])),
  // 雨の増加がしきい値に届かない（ほかの条件は成り立つ）→ 不成立
  rainRiseBelow: () => runWetCool(rain([...z(10), 0.5, 0.4, ...z(12)]), temp([...flat(10, 15), 14, 12.5, 11.8, ...flat(11, 11.5)]), hum([...flat(10, 62), 70, 84, 90, ...flat(11, 91)])),
  // 雨と気温の下がり、雨と湿度の上がりは別々に重なるが、3つの共通の時間は無い → 不成立
  separateOverlaps: () => runWetCool(rain([...z(8), 3, 3, 3, 3, ...z(12)]), temp([...flat(5, 15), 14, 12.5, 11.8, ...flat(16, 11.8)]), hum([...flat(11, 60), 70, 82, 90, ...flat(10, 90)])),
  // 湿度は欠測（雨の時間の2つ）のほかは変わらない。欠測をはさむ幅の上がりを確かめられない → 不明
  humidityGaps: () => runWetCool(rain([...z(10), 8, 4, ...z(12)]), temp([...flat(10, 15), 14, 12.5, 11.8, ...flat(11, 11.5)]), hum([...flat(10, 62), null, null, ...flat(12, 62)])),
  // 成り立つ雨（3時台）と、気温の欠測で確かめられない雨（15時台）が並ぶ → 全体は成立
  matchPlusUnknown: () =>
    runWetCool(
      rain([...z(3), 6, 3, ...z(10), 7, 4, ...z(5)]),
      temp([...flat(3, 18), 17, 15.5, 14.8, ...flat(9, 14.8), 14.5, null, null, ...flat(6, 14)]),
      hum([...flat(3, 55), 65, 78, 85, ...flat(9, 85), 87, 92, 96, ...flat(6, 96)]),
    ),
};

/** recipe.rainCool@1 の決まった事例（対象の期間は 2026-12-05。気温は前の日の 22時から）。 */
const DAY = { from: "2026-12-05T00:00", to: "2026-12-06T00:00" };
const tDay = (base: number, set: Record<number, number | null> = {}) => {
  const v: (number | null)[] = Array.from({ length: 26 }, () => base);
  for (const [h, x] of Object.entries(set)) v[Number(h) + 1] = x;
  return hourly("hour.temp", "temp", "℃", v, "2026-12-04T22:00");
};
const rDay = (set: Record<number, number | null> = {}, base: number | null = 0) => {
  const v: (number | null)[] = Array.from({ length: 24 }, () => base);
  for (const [h, x] of Object.entries(set)) v[Number(h) - 1] = x;
  return hourly("hour.rain", "rain", "mm", v, "2026-12-05T00:00");
};
const RAINCOOL: Record<string, () => unknown> = {
  match: () => runRainCool(rDay({ 14: 2, 15: 3 }), tDay(15, { 13: 18, 14: 17, 15: 14.5 }), DAY),
  morningDropOnly: () => runRainCool(rDay({ 14: 2, 15: 3 }), tDay(15, { 6: 15, 7: 12, 8: 10 }), DAY),
  twoMatches: () => runRainCool(rDay({ 3: 1, 4: 1, 15: 2 }), tDay(15, { 2: 18, 4: 14, 13: 19, 15: 15 }), DAY),
  roundingEdge: () => runRainCool(rDay({ 11: 1, 12: 1 }), tDay(5.1, { 11: 3.4, 12: 1.6 }), DAY),
  belowEdge: () => runRainCool(rDay({ 11: 1, 12: 1 }), tDay(5.1, { 11: 3.4, 12: 1.7 }), DAY),
  touchOnly: () => runRainCool(rDay({ 10: 1 }), tDay(15, { 10: 15, 12: 11 }), DAY),
  touchLag1: () => runRainCool(rDay({ 10: 1 }), tDay(15, { 10: 15, 12: 11 }), DAY, { lag: 1 }),
  tempGap: () => runRainCool(rDay({ 14: 2, 15: 3 }), tDay(15, { 13: 18, 15: null }), DAY),
  rainAllZeroTempGap: () => runRainCool(rDay(), tDay(15, { 14: null, 16: null }), DAY),
  rainAllMissing: () => runRainCool(rDay({}, null), tDay(15, { 13: 18, 15: 14 }), DAY),
  prevDayBorrow: () => runRainCool(rDay({}, 1), tDay(10, { [-1]: 14, 0: 12, 1: 10 }), DAY),
};

/** 登録した組み合わせ（id@版）→ 事例。新しい組み合わせ・版は、ここに足す。 */
const GOLDEN: Record<string, Record<string, () => unknown>> = { "recipe.wetCool@4": WETCOOL, "recipe.rainCool@1": RAINCOOL };

/** 境目の事例の意図（名前と実際の境目がずれないように：MI-06）。 */
const reason = (o: CombinedOutcome, i: number) => o.combined?.reasons[i];
type RC = { state: string; complete: boolean; matches: { drop: { start: string } ; by?: string }[] };
const INTENT: Record<string, (o: CombinedOutcome & RC) => void> = {
  // reasons の並び：0 雨が降っていた区間・1 欠測の時間にほかの雨が隠れていないか・2 雨の増加・3 気温の下がりの候補・4 湿度の上がりの候補・5 共通の時間（共起）
  "recipe.wetCool@4/lagTouch": (o) => expect([o.state, reason(o, 3)?.ok, reason(o, 4)?.ok, reason(o, 5)?.ok]).toEqual(["no", true, true, false]),
  "recipe.wetCool@4/rainRiseExact": (o) => expect([o.state, reason(o, 2)?.actual, reason(o, 2)?.ok]).toEqual(["match", 1, true]),
  "recipe.wetCool@4/rainRiseBelow": (o) => expect([o.state, reason(o, 2)?.ok, reason(o, 3)?.ok, reason(o, 4)?.ok, reason(o, 5)?.ok]).toEqual(["no", false, true, true, true]),
  "recipe.wetCool@4/separateOverlaps": (o) => expect([o.state, reason(o, 3)?.ok, reason(o, 4)?.ok, reason(o, 5)?.ok]).toEqual(["no", true, true, false]),
  // 部分（湿度）のデータ不足で全体が止まるのではなく、候補の段で確かめられない
  "recipe.wetCool@4/humidityGaps": (o) => expect([o.state, o.combined !== undefined]).toEqual(["unknown", true]),
  "recipe.wetCool@4/matchPlusUnknown": (o) => expect([o.state, o.combined !== undefined]).toEqual(["match", true]),
  "recipe.rainCool@1/morningDropOnly": (o) => expect(o.state).toBe("no"),
  "recipe.rainCool@1/twoMatches": (o) => expect([o.state, o.matches.length]).toEqual(["match", 2]),
  "recipe.rainCool@1/roundingEdge": (o) => expect(o.state).toBe("match"),
  "recipe.rainCool@1/belowEdge": (o) => expect(o.state).toBe("no"),
  "recipe.rainCool@1/touchOnly": (o) => expect(o.state).toBe("no"),
  "recipe.rainCool@1/touchLag1": (o) => expect([o.state, o.matches[0]?.by]).toEqual(["match", "tolerance"]),
  "recipe.rainCool@1/tempGap": (o) => expect([o.state, o.complete]).toEqual(["unknown", false]),
  "recipe.rainCool@1/rainAllZeroTempGap": (o) => expect([o.state, o.complete]).toEqual(["no", true]),
  "recipe.rainCool@1/rainAllMissing": (o) => expect([o.state, o.complete]).toEqual(["unknown", false]),
  "recipe.rainCool@1/prevDayBorrow": (o) => expect(o.matches.some((m) => m.drop.start === "2026-12-04T23:00")).toBe(true),
};

type Record2 = Record<string, Record<string, string>>;
const now = (): Record2 => Object.fromEntries(Object.entries(GOLDEN).map(([name, cases]) => [name, Object.fromEntries(Object.entries(cases).map(([k, f]) => [k, JSON.stringify(f())]))]));
const recorded = (): Record2 => (existsSync(FILE) ? (JSON.parse(readFileSync(FILE, "utf8")) as Record2) : {});

/** 答え（JSON の文字）から、名前の欄をどの深さでも除いた文字（足した欄を除いて、記録と完全に一致するかを見る）。 */
export function withoutFields(json: string, fields: readonly string[]): string {
  const drop = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(drop) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k]) => !fields.includes(k)).map(([k, x]) => [k, drop(x)])) : v;
  return JSON.stringify(drop(JSON.parse(json)));
}

/**
 * 足すだけの変更の確かめ：変わった事例が、すべて名前の資産のもので、足した欄を除けば記録と完全に一致するか。
 * 記録にもう有る欄・値の変わった欄・名前の無い欄・ほかの資産の変化は、ひとつでもあれば断る（ok=false）。
 */
export function additiveOnly(rec: Record2, cur: Record2, changed: readonly string[], asset: string, fields: readonly string[]): { ok: boolean; bad: string[] } {
  const bad = changed.filter((key) => {
    const i = key.lastIndexOf("/");
    const [name, k] = [key.slice(0, i), key.slice(i + 1)];
    return name !== asset || !fields.length || withoutFields(cur[name][k], fields) !== rec[name][k];
  });
  return { ok: bad.length === 0, bad };
}

/** 記録と今の差：変わった事例・消えた事例（落とす）、足された事例（書けば足せる）。 */
export function goldenDiff(rec: Record2, cur: Record2): { changed: string[]; removed: string[]; added: string[] } {
  const changed: string[] = [];
  const removed: string[] = [];
  const added: string[] = [];
  for (const [name, cases] of Object.entries(rec))
    for (const [k, v] of Object.entries(cases)) {
      const c = cur[name]?.[k];
      if (c === undefined) removed.push(`${name}/${k}`);
      else if (c !== v) changed.push(`${name}/${k}`);
    }
  for (const [name, cases] of Object.entries(cur)) for (const k of Object.keys(cases)) if (rec[name]?.[k] === undefined) added.push(`${name}/${k}`);
  return { changed, removed, added };
}

describe("組み合わせの golden（資産・版・事例ごと）", () => {
  it("登録した組み合わせは、すべて事例を持つ（新しい組み合わせ・版を足したら、事例も足す）", () => {
    for (const r of RECIPES) expect(Object.keys(GOLDEN[recipeName(r)] ?? {}).length, recipeName(r)).toBeGreaterThan(0);
  });

  if (WRITE)
    it("recipe-golden.json に、新しい事例・組み合わせ・版の答えを足す（変わった・消えた事例があれば書かない）", () => {
      const rec = recorded();
      const cur = now();
      const d = goldenDiff(rec, cur);
      // 足すだけの変更（名前の資産・欄だけ）：足した欄を除いて記録と完全に一致するなら、版を上げずに記録し直してよい
      const [asset, fl] = ADDED.split(":");
      const add = ADDED ? additiveOnly(rec, cur, d.changed, asset ?? "", (fl ?? "").split(",").filter(Boolean)) : { ok: false, bad: d.changed };
      if (d.removed.length || (d.changed.length && !add.ok))
        throw new Error(`記録し直せない（変わった：${add.bad.join("・") || "なし"}／消えた：${d.removed.join("・") || "なし"}）。意味や答えが変わったなら版を上げる。欄を足しただけなら WPE_GOLDEN_ADDED="id@版:欄"`);
      if (d.changed.length) console.log(`足すだけの変更として記録し直す（${asset}：${fl}）：${d.changed.join("・")}`);
      const merged: Record2 = {};
      for (const name of [...new Set([...Object.keys(rec), ...Object.keys(cur)])].sort()) merged[name] = { ...rec[name], ...cur[name] };
      writeFileSync(FILE, `${JSON.stringify(merged, null, 2)}\n`);
    });

  it("記録のある事例の答えが変わっていない・消えていない。まだ記録の無い事例は無い（足すなら npm run wpe-map）", () => {
    const d = goldenDiff(recorded(), now());
    expect(d.changed, "答えが記録と違う。意味や答えが変わったなら版を上げる").toEqual([]);
    expect(d.removed, "記録のある事例が消えた").toEqual([]);
    expect(d.added, "記録の無い事例がある（npm run wpe-map で足す）").toEqual([]);
  });

  it("境目の事例は、名前のとおりの境目を確かめている（MI-06）", () => {
    for (const [key, check] of Object.entries(INTENT)) {
      const [name, k] = key.split("/");
      check(GOLDEN[name][k]() as CombinedOutcome & RC);
    }
  });

  it("事例が、成立・不成立・不明をそれぞれ含む（固定の範囲が偏っていない）", () => {
    for (const [name, cases] of Object.entries(GOLDEN)) {
      const states = new Set(Object.values(cases).map((f) => (f() as { state: string }).state));
      expect([...states].sort(), name).toEqual(["match", "no", "unknown"]);
    }
  });

  it("わざと壊す（MI-07）：答えの変化・事例の削除は落とし、事例・版の追加は足せるものとして分ける", () => {
    const rec = { "r@1": { a: "1", b: "2" } };
    expect(goldenDiff(rec, { "r@1": { a: "1", b: "X" } })).toEqual({ changed: ["r@1/b"], removed: [], added: [] });
    expect(goldenDiff(rec, { "r@1": { a: "1" } })).toEqual({ changed: [], removed: ["r@1/b"], added: [] });
    expect(goldenDiff(rec, { "r@1": { a: "1", b: "2", c: "3" }, "r@2": { a: "9" } })).toEqual({ changed: [], removed: [], added: ["r@1/c", "r@2/a"] });
  });

  it("わざと壊す（足すだけの変更）：足した欄を除いて完全に一致するときだけ通し、値の変化・名前の無い欄・ほかの資産は断る", () => {
    const old = { "r@1": { a: JSON.stringify({ s: "unknown", u: [{ why: "x", ok: null }] }) }, "q@1": { a: JSON.stringify({ s: "no" }) } };
    const added = { ...old, "r@1": { a: JSON.stringify({ s: "unknown", u: [{ why: "x", ok: null, missing: [{ t: "T", code: "absent" }] }] }) } };
    expect(additiveOnly(old, added, ["r@1/a"], "r@1", ["missing"])).toEqual({ ok: true, bad: [] });
    // 足した欄に加えて、既存の欄の値も変わった
    const changed = { ...old, "r@1": { a: JSON.stringify({ s: "unknown", u: [{ why: "y", ok: null, missing: [] }] }) } };
    expect(additiveOnly(old, changed, ["r@1/a"], "r@1", ["missing"]).ok).toBe(false);
    // 名前に無い欄を足した
    const other = { ...old, "r@1": { a: JSON.stringify({ s: "unknown", u: [{ why: "x", ok: null, extra: 1 }] }) } };
    expect(additiveOnly(old, other, ["r@1/a"], "r@1", ["missing"]).ok).toBe(false);
    // ほかの資産の変化は、名前の資産の足すだけの変更として通さない
    expect(additiveOnly(old, { ...added, "q@1": { a: JSON.stringify({ s: "match" }) } }, ["r@1/a", "q@1/a"], "r@1", ["missing"]).bad).toEqual(["q@1/a"]);
    // 欄の名前が空なら通さない
    expect(additiveOnly(old, added, ["r@1/a"], "r@1", []).ok).toBe(false);
    // 欄の並びは変えない（除けば前と同じ文字）
    expect(withoutFields(added["r@1"].a, ["missing"])).toBe(old["r@1"].a);
  });
});
