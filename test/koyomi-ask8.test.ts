// 二至二分・四立の「今日の問い」（src/koyomi/koyomiAsk.ts、文と条件は「8つの問い 第3版」、外部レビュー RS06〜RS10・RS14）。
// 答えの文は、どの地点・どの年でも成り立つ言い方だけ。アプリの全地点 × 暦要項のある年で、文が言っていることを数で確かめる。
import { describe, expect, it } from "vitest";
import list from "../shared/stations.json";
import { addDays } from "../shared/dates";
import { latLonOf } from "../shared/dayParts";
import { solarTimes } from "../shared/sunTimes";
import { dayLength, koyomiAskOf, NORTH_SOUTH, sekkiAskOf, termNow } from "../src/koyomi/koyomiAsk";
import { termsOfYear } from "../src/koyomi/koyomiNow";

const EIGHT = ["冬至", "立春", "春分", "立夏", "夏至", "立秋", "秋分", "立冬"];
const YEARS = [2025, 2026, 2027];
const T = (y: number, ja: string) => termsOfYear(y)!.find((t) => t.ja === ja)!.date;
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const ids = (list as { blockNo: string }[]).map((s) => s.blockNo);
// 同じ日を何度も数えるので、地点と日ごとに 1 回だけ計算する
const memo = new Map<string, { rise: number; set: number }>();
const sun = (d: string, id: string) => {
  const k = `${id} ${d}`;
  let v = memo.get(k);
  if (!v) {
    const { lat, lon } = latLonOf(id);
    v = solarTimes(d, lat, lon);
    memo.set(k, v);
  }
  return v;
};
const lenOf = (d: string, id: string) => {
  const t = sun(d, id);
  return t.set - t.rise;
};

describe("節気ごとの今日の問い（二至二分・四立の 8 つ）", () => {
  it("8 つの節気は、節気の日から次の節気の前の日まで同じ問い。ほかの節気では出ない", () => {
    for (const y of YEARS)
      for (const t of termsOfYear(y)!) {
        const a = sekkiAskOf(t.date, "47893");
        expect(termNow(t.date)?.ja, t.date).toBe(t.ja);
        if (!EIGHT.includes(t.ja)) {
          expect(a, `${t.date} ${t.ja}`).toBeNull();
          continue;
        }
        if (t.ja !== "立夏") expect(a?.q, t.date).toContain(t.ja); // 立夏は「一年でいちばん昼の長い 90 日間」で問う
        expect(a?.q).not.toContain("今日"); // 日がたつと答えがずれるので、節気の名で言う
        const next = termsOfYear(y)!.concat(termsOfYear(y + 1) ?? []).find((n) => n.date > t.date);
        const last = next && addDays(next.date, -1);
        if (last) expect(sekkiAskOf(last, "47893"), `${last}`).toEqual(a);
        expect(koyomiAskOf(t.date, "47893", "高知")).toEqual(a);
      }
  });

  it("全地点 × 3 年：答えの文が言っていることが成り立つ", { timeout: 120_000 }, () => {
    const L = lenOf;
    for (const id of ids)
      for (const y of YEARS) {
        const w = `${id} ${y}`;
        const ask = (ja: string) => sekkiAskOf(T(y, ja), id)!;
        // 冬至：日の出がいちばん遅い日は冬至のあと、まだ先。文の日付はその日
        const t = ask("冬至");
        expect(t.date! > T(y, "冬至") && days(T(y, "冬至"), t.date!) <= 30, w).toBe(true);
        for (let i = -20; i <= 40; i++) expect(sun(addDays(T(y, "冬至"), i), id).rise, w).toBeLessThanOrEqual(sun(t.date!, id).rise);
        expect(t.a).toContain(md(t.date!));
        // 立春：前の秋で昼の長さがいちばん近い日は立冬のころ（2 日以内）。差は 1 分より小さい（「ほぼ同じ」）
        const r = ask("立春");
        expect(Math.abs(days(T(y - 1, "立冬"), r.date!)), w).toBeLessThanOrEqual(2);
        expect(Math.abs(L(r.date!, id) - L(T(y, "立春"), id)), w).toBeLessThan(1);
        expect(r.date! < T(y, "立春")).toBe(true); // 「前に」
        // 春分：昼が 12 時間にもっとも近いのは春分より前（前後の日より近い、RS06）。春分の日は、もう昼のほうが長い
        const s = ask("春分");
        expect(s.date! < T(y, "春分"), w).toBe(true);
        for (const o of [-1, 1]) expect(Math.abs(L(s.date!, id) - 720), w).toBeLessThan(Math.abs(L(addDays(s.date!, o), id) - 720));
        expect(s.a).toMatch(/^いいえ。/);
        expect(L(T(y, "春分"), id), w).toBeGreaterThan(720);
        // 立夏：昼の長い 90 日は立夏のころ（5 日以内のあと）に始まり、立秋のころ（5 日以内の前）に終わる
        const k = ask("立夏");
        const [k0, k1] = k.span!;
        expect(days(T(y, "立夏"), k0), w).toBeGreaterThanOrEqual(0);
        expect(days(T(y, "立夏"), k0), w).toBeLessThanOrEqual(5);
        expect(days(k1, T(y, "立秋")), w).toBeGreaterThanOrEqual(0);
        expect(days(k1, T(y, "立秋")), w).toBeLessThanOrEqual(5);
        expect(days(k0, k1)).toBe(89);
        // 一年のすべての始まり（年をまたぐ期間も含む）から 90 日の合計を数え直しても、同じ始まり（RS07）
        {
          const all = Array.from({ length: 365 + 89 + 1 }, (_, i) => addDays(`${y}-01-01`, i));
          const pre = [0];
          for (const d of all) pre.push(pre.at(-1)! + L(d, id));
          const sum = (i: number) => pre[i + 90] - pre[i];
          const at = all.indexOf(k0);
          for (let i = 0; all[i] <= `${y}-12-31`; i++) if (i !== at) expect(sum(i), `${w} ${all[i]}`).toBeLessThan(sum(at));
        }
        // 立秋：夏至から秋分までに縮む昼のうち、立秋までに縮んだのは三分の一ほど（半分より少ない）
        const q = ask("立秋").shrink!;
        expect(q.done / q.all, w).toBeGreaterThan(0.28);
        expect(q.done / q.all, w).toBeLessThan(0.4);
        // 「秋分に向けて、昼の縮む速さはさらに増していきます」：立秋から秋分まで、1 日に縮む分が毎日増える（RS14）
        for (let d = T(y, "立秋"); d < T(y, "秋分"); d = addDays(d, 1)) {
          const today = L(d, id) - L(addDays(d, 1), id);
          const next = L(addDays(d, 1), id) - L(addDays(d, 2), id);
          expect(next, `${w} ${d}`).toBeGreaterThan(today);
        }
        // 秋分：昼の長さはほとんど同じ（3 分以内）なのに、日の入りは秋分のほうが 10 分より早い。文の分はその地点の分
        const f = ask("秋分");
        expect(Math.abs(L(T(y, "春分"), id) - L(T(y, "秋分"), id)), w).toBeLessThan(3);
        const early = sun(T(y, "春分"), id).set - sun(T(y, "秋分"), id).set;
        expect(early, w).toBeGreaterThan(10);
        expect(f.a).toContain(`${Math.round(early)} 分ほど早く`);
        // 立冬：日の入りがいちばん早い日を過ぎてから初めて立冬の時刻に届く日で、前の日はまだ届いていない（RS10）。
        // 日の出も同じ（いちばん遅い日のあと）。日の出のほうが先（「もっと先の」）
        const n = ask("立冬");
        const rt = T(y, "立冬");
        const win = Array.from({ length: 150 }, (_, i) => addDays(rt, i));
        const lowSet = win.reduce((b, d) => (sun(d, id).set < sun(b, id).set ? d : b));
        const lateRise = win.reduce((b, d) => (sun(d, id).rise > sun(b, id).rise ? d : b));
        expect(n.date! > lowSet, w).toBe(true);
        expect(sun(n.date!, id).set, w).toBeGreaterThanOrEqual(sun(rt, id).set);
        expect(sun(addDays(n.date!, -1), id).set, w).toBeLessThan(sun(rt, id).set);
        const [, morning] = n.a.match(/もっと先の (\d+\/\d+) ごろ/)!;
        const mDate = [`${y}`, `${y + 1}`].map((yy) => `${yy}-${morning.split("/").map((v) => v.padStart(2, "0")).join("-")}`).find((d) => d > n.date!)!;
        expect(days(n.date!, mDate), w).toBeGreaterThan(30);
        expect(mDate > lateRise, w).toBe(true);
        expect(sun(mDate, id).rise, w).toBeLessThanOrEqual(sun(rt, id).rise);
        expect(sun(addDays(mDate, -1), id).rise, w).toBeGreaterThan(sun(rt, id).rise);
      }
  });

  it("夏至：札幌は夏至に 95 分ほど長く、冬至には那覇が 90 分ほど長い（文の分、RS09）。春分・秋分はほとんど同じ", () => {
    const [north, south] = NORTH_SOUTH.map((p) => p.id);
    expect(NORTH_SOUTH.map((p) => p.name)).toEqual(["札幌", "那覇"]);
    const a = sekkiAskOf(T(2026, "夏至"), "47893")!;
    expect(a.q).toMatch(/^札幌と那覇、/);
    for (const y of YEARS) {
      const gap = (ja: string) => dayLength(T(y, ja), north) - dayLength(T(y, ja), south);
      expect(Math.round(gap("夏至")), `${y}`).toBe(95);
      expect(Math.round(-gap("冬至")), `${y}`).toBe(90);
      expect(Math.abs(gap("春分"))).toBeLessThan(5);
      expect(Math.abs(gap("秋分"))).toBeLessThan(5);
    }
    expect(a.a).toContain("95 分ほど");
    expect(a.a).toContain("90 分ほど");
    expect(ids).toContain(north);
    expect(ids).toContain(south);
  });

  it("暦要項の表に無い年は節気の問いを出さず、前の問いか速さの問いになる（RS 表に無い年の扱い）", () => {
    for (const d of ["2023-12-25", "2028-01-10", "2028-02-10", "2028-06-25"]) {
      expect(termNow(d), d).toBeNull();
      expect(sekkiAskOf(d, "47893"), d).toBeNull();
      expect(["turn", "speed"]).toContain(koyomiAskOf(d, "47893", "高知").kind);
    }
  });
});
