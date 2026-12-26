// 一日の中の天気の移り変わり（shared/claims/skyFlow.ts、12/26 渡辺さん「3時間の塊で作る」）。
// 並びの 1 字が 1 時間（1〜24 時）：晴・曇・雨・雪・雷（雷雨）、？＝天気の記録が無い、無＝行が無い。
// 日付のある例は、高知の気象庁の記録の並びをそのまま写した。期待の形と時刻は手で読んだ。
import { describe, expect, it } from "vitest";
import { RAIN_SHAPE } from "../../shared/claims/rainShape";
import { SKY_FLOW, SKY_FORMS, type SkyFlowClaim, skyFlowOf } from "../../shared/claims/skyFlow";
import type { WeatherRow } from "../../shared/types";

const DATE = "2026-12-11";
const TEXT: Record<string, string | undefined> = { 晴: "晴れ", 曇: "曇", 雨: "雨", 雪: "雪", 雷: "雷電" };
const JA = { sun: "晴", cloud: "曇", rain: "雨", snow: "雪", mixed: "入" } as const;
/** mm は時刻 → 量（書かない時刻は 0）。 */
const rowsOf = (pat: string, mm: Record<number, number | null> = {}, o: Partial<WeatherRow> = {}): WeatherRow[] =>
  [...pat].flatMap((c, i) => (c === "無" ? [] : [{ date: DATE, n: i + 1, type: "actual", provider: "JMA", raw: {}, quality: {}, weather: TEXT[c], rain: i + 1 in mm ? mm[i + 1] : 0, ...o } as unknown as WeatherRow]));
const flow = (pat: string, mm: Record<number, number | null> = {}) => {
  const c = skyFlowOf({ station: "47893", date: DATE, rows: rowsOf(pat, mm) });
  if (c.kind !== "ok") throw new Error(c.why);
  return c;
};
type Ok = Extract<SkyFlowClaim, { kind: "ok" }>;
const show = (c: Ok) => [c.form, ...c.parts.map((p) => `${JA[p.kind]}${p.from}-${p.to}`)].join(" ");
const x = (c: string, n: number) => c.repeat(n);

describe("一日の形と塊の時刻", () => {
  it.each([
    ["11/22", x("晴", 24), "same 晴1-24"],
    ["12/11", x("晴", 11) + x("曇", 13), "once 晴1-11 曇12-24"],
    ["12/10", "雨" + x("曇", 6) + x("雨", 8) + "曇雨" + x("曇", 5) + "雨晴", "back 曇2-7 雨8-15 曇18-22"],
    ["12/25", x("雨", 11) + "曇曇晴晴晴" + x("曇", 7) + "晴", "order 雨1-11 晴14-16 曇17-23"],
    ["11/24", "曇雨曇曇" + x("雨", 7) + "曇雨曇曇" + x("晴", 8) + "曇", "many 入1-4 雨5-11 入12-15 晴16-23"],
    ["12/22", x("晴", 10) + "曇晴曇曇" + x("晴", 10), "back 晴1-10 入11-14 晴15-24"],
  ])("SF1 高知 %s", (_, pat, want) => {
    expect(show(flow(pat))).toBe(want);
  });
  it("SF2 どの空も続かない日は「定まらない」。入れ替わりで始まり入れ替わりで終わる日を「戻る」と言わない", () => {
    expect(show(flow("晴曇".repeat(12)))).toBe("unsettled 入1-24");
    expect(show(flow("晴曇晴曇" + x("雨", 16) + "晴曇晴曇"))).toBe("order 入1-4 雨5-20 入21-24");
  });
  it("SF3 塊の線：3 時間は塊、2 時間は塊にしない。線は雨の降り方の型の切れ目と同じ", () => {
    expect(show(flow(x("晴", 10) + x("雨", 3) + x("晴", 11)))).toBe("back 晴1-10 雨11-13 晴14-24");
    const c = flow(x("晴", 10) + x("雨", 2) + x("晴", 12));
    expect(show(c)).toBe("same 晴1-24");
    expect(c.parts[0]!.shorts).toEqual([{ kind: "rain", from: 11, to: 12, thunder: [], weak: true }]);
    expect(SKY_FLOW.minH).toBe(RAIN_SHAPE.gapH);
  });
  it("SF4 違う塊のあいだと一日の端の短い所は、どの塊にも入れず、変わり目に残す", () => {
    expect(flow("曇曇" + x("雨", 19) + "曇曇曇").turns).toEqual([{ kind: "cloud", from: 1, to: 2, thunder: [] }]);
    expect(flow(x("晴", 8) + "曇雨" + x("雨", 14)).turns).toEqual([{ kind: "cloud", from: 9, to: 9, thunder: [] }]);
  });
  it("SF5 雪は雨と分ける。雷は雨の塊に入れて、雷の時刻を残す", () => {
    expect(show(flow(x("雨", 12) + x("雪", 12)))).toBe("once 雨1-12 雪13-24");
    const c = flow(x("雨", 9) + "雷雷" + x("雨", 13));
    expect(show(c)).toBe("same 雨1-24");
    expect(c.parts[0]!.thunder).toEqual([10, 11]);
  });
});

describe("壊れ方", () => {
  it("SF6 記録の無い時刻があれば一日の形は分からない。塊はその時刻をまたがない", () => {
    for (const hole of ["？", "無"]) {
      const c = flow(x("晴", 10) + hole + x("晴", 13));
      expect(show(c)).toBe("unknown 晴1-10 晴12-24");
      expect(c.missing).toEqual([11]);
    }
    // 欠けを含む所を、入れ替わりとも言わない
    expect(show(flow(x("晴", 10) + "曇？曇雨" + x("晴", 10)))).toBe("unknown 晴1-10 晴15-24");
  });
  it("SF7 0.5mm 以上の 1 時間が無い雨の塊に weak。量の分からない時間があれば、弱いとも言わない", () => {
    const pat = x("曇", 10) + x("雨", 4) + x("曇", 10);
    const weak = (mm: Record<number, number | null>) => flow(pat, mm).parts[1]!.weak;
    expect(weak({ 11: 0.4 })).toBe(true);
    expect(weak({ 12: 0.5 })).toBe(false);
    expect(weak({ 15: 5 }), "塊の外の雨は数えない").toBe(true);
    expect(weak({ 12: null })).toBeNull();
    expect(weak({ 12: null, 13: 1 })).toBe(false);
    expect(flow(pat).parts[0]).not.toHaveProperty("weak");
    // 塊の中の短い雨・変わり目の雨にも同じ印（夕立と、0.0mm の「雨」を取り違えない）
    const short = flow(`${x("曇", 10)}雨雨${x("曇", 10)}雷雨`, { 11: 16.5, 12: 0, 23: 0.4, 24: 0 });
    expect(short.parts[0]!.shorts).toMatchObject([{ from: 11, to: 12, weak: false }]);
    expect(short.turns).toMatchObject([{ from: 23, to: 24, weak: true, thunder: [23] }]);
  });
  it("SF8 一日の端に接する塊に印。端に接しない塊には付けない", () => {
    expect(flow("曇曇" + x("雨", 19) + "曇曇曇").parts.map((p) => p.edges)).toEqual([[], ["end"]]);
    expect(flow(x("晴", 24)).parts[0]!.edges).toEqual(["start", "end"]);
  });
  it("SF9 予報の行・確かめていない地点・記録が 1 つも無い日は、わけを返す。取り違えは投げる", () => {
    const of = (rows: WeatherRow[], station = "47893") => skyFlowOf({ station, date: DATE, rows });
    const day = rowsOf(x("晴", 24));
    expect(of([...day.slice(0, 23), { ...day[23]!, type: "forecast" }])).toEqual({ kind: "none", why: "forecast" });
    expect(of(day, "47662")).toEqual({ kind: "none", why: "station" });
    expect(of([])).toEqual({ kind: "none", why: "noValue" });
    expect(() => of([...day, day[0]!])).toThrow("2 つ");
    expect(() => of([{ ...day[0]!, date: "2026-12-12" }])).toThrow("その日の");
    expect(of(rowsOf(x("晴", 24), {}, { provisional: true }))).toMatchObject({ provisional: true });
  });
  it("SF10 どんな並びでも：形はちょうど 1 つ、24 時間のどの時刻も二重に入らず、欠けの無い日は漏れもない", () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const forms = new Set<string>();
    for (let t = 0; t < 3000; t++) {
      let pat = "";
      while (pat.length < 24) pat += x("晴曇雨雪？"[rnd(t % 3 ? 3 : 5)]!, 1 + rnd(t % 2 ? 3 : 12));
      pat = pat.slice(0, 24);
      if (pat === x("？", 24)) continue;
      const c = flow(pat);
      forms.add(c.form);
      expect(SKY_FORMS).toContain(c.form);
      const spans = [...c.parts, ...c.turns];
      const hours = [...spans.flatMap((p) => Array.from({ length: p.to - p.from + 1 }, (_, i) => p.from + i)), ...c.missing].sort((a, b) => a - b);
      expect(new Set(hours).size, pat).toBe(hours.length);
      if (!c.missing.length) expect(hours.length, pat).toBe(24);
      for (const p of c.parts) expect(p.to - p.from + 1, pat).toBeGreaterThanOrEqual(3);
      c.parts.slice(1).forEach((p, i) => c.missing.length || p.kind === "mixed" || expect(p.kind === c.parts[i]!.kind, pat).toBe(false));
    }
    expect([...forms], "定まらない 以外の形が、試した並びに全部出ている").toEqual(expect.arrayContaining(SKY_FORMS.filter((f) => f !== "unsettled")));
  });
});
