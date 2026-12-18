// 公開の入口と用途の制御の試験（WPE M1a PR 5、設計 第3版 5章、反証 T18〜T20、設計審査 MD-06・09・10・14・15、中間審査 MI-13・14）。
// 完了審査の補修 1（12/6、MC-02・03、MF-02・03・06・07、渡辺さんの条件）：用途・地点・取得の仕様を入力の事実から導く。
import { describe, expect, it } from "vitest";
import { type Asset, type AssetMeta, assetsOf } from "../../shared/wpe/assets";
import { checkUse, dataUseOf, frameProblem, type UseRequest } from "../../shared/wpe/gate";
import { runPublic } from "../../shared/wpe/registry";
import { opName, run } from "../../shared/wpe/op";
import { OPS } from "../../shared/wpe/registry";
import type { Series, Val } from "../../shared/wpe/types";
import { opUsers } from "./opSources";
import { hourly } from "./parity";

/** 高知の気象庁の時別の観測（2026-12-02 の 24 時間）。 */
const temp = (over: Partial<Series> = {}): Series => ({ ...hourly("hour.temp", "temp", "℃", Array.from({ length: 24 }, (_, i) => 10 + (i % 5))), source: "jma.hourly", ...over });
/** 実行の時刻：対象の日（12/2）より後。 */
const NOW = "2026-12-06T10:00";
/** その時刻までの点だけ（今日の途中の系列：取得の時刻より後の観測の点は持たない）。 */
const upTo = (iso: string, over: Partial<Series> = {}): Series => {
  const s = temp(over);
  return { ...s, points: s.points.filter((p) => p.t <= iso) };
};
const pub = (r: Partial<UseRequest> = {}): UseRequest => ({ channel: "public", dataUse: "past-observed", claimUse: "fact", inputs: [temp()], now: NOW, ...r });
const internal = (r: Partial<UseRequest> = {}): UseRequest => pub({ channel: "internal", ...r });
/** 試験のために、台帳の情報を書き換えたもの（本物の登録は変えない）。 */
const withMeta = (patch: Record<string, Partial<AssetMeta>>): Asset[] => assetsOf().map((a) => (patch[a.name] && a.meta ? { ...a, meta: { ...a.meta, ...patch[a.name] } } : a));
const publishing = (names: string[]): Asset[] => withMeta(Object.fromEntries(names.map((n) => [n, { published: true }])));

describe("用途は入力から導く（渡辺さんの条件、MC-02・MF-02）", () => {
  it("予報・推定・出どころ不明の系列を「過去の観測」として渡すと、計算の前に断り、結果を返さない", () => {
    for (const origin of ["fc", "est", undefined] as const) {
      const s = temp({ origin });
      expect(checkUse("hour.mean@4", pub({ inputs: [s] })), String(origin)).toMatchObject({ ok: false, refused: "data-use" });
      expect(runPublic("hour.mean@4", s, { dataUse: "past-observed", claimUse: "fact", now: NOW }), String(origin)).toEqual({ answer: expect.objectContaining({ ok: false, refused: "data-use" }) });
    }
    // 内部の経路でも同じ（入力の事実は経路によらない）
    expect(checkUse("hour.mean@4", internal({ inputs: [temp({ origin: "fc" })] }))).toMatchObject({ ok: false, refused: "data-use" });
  });

  it("観測と予報の混ざり・期間の分からない系列は、どの用途にもしない", () => {
    expect(dataUseOf([temp(), temp({ origin: "fc" })], undefined, NOW)).toEqual({ why: expect.stringContaining("混ざ") });
    expect(dataUseOf([temp({ frame: undefined, points: [] })], undefined, NOW)).toEqual({ why: expect.stringContaining("期間") });
    expect(dataUseOf([temp({ origin: "fc" })], undefined, NOW)).toEqual({ use: "forecast" });
  });

  it("確定日か今日の途中かを、対象の期間の終わりと取得の時刻で決める。呼ぶ側の指定と違えば断る", () => {
    // 対象の期間（12/2 0時〜12/3 0時）が終わる前の実行 → 今日の途中
    expect(dataUseOf([upTo("2026-12-02T15:00")], undefined, "2026-12-02T15:00")).toEqual({ use: "today-partial" });
    expect(dataUseOf([temp()], undefined, "2026-12-03T00:00")).toEqual({ use: "past-observed" });
    // 実行は後でも、取得が期間の途中なら今日の途中（遅い時刻を言われても確定日に広げない）
    expect(dataUseOf([upTo("2026-12-02T15:00")], "2026-12-02T15:00", NOW)).toEqual({ use: "today-partial" });
    expect(dataUseOf([upTo("2026-12-02T20:00", { asOf: { cutoff: "2026-12-02T20:00" } })], undefined, NOW)).toEqual({ use: "today-partial" });
    // 「過去の観測」と言っても、途中の日なら断る
    expect(checkUse("hour.mean@4", pub({ inputs: [upTo("2026-12-02T15:00")], now: "2026-12-02T15:00" }))).toMatchObject({ ok: false, refused: "data-use", why: expect.stringContaining("today-partial") });
    // 日の番号の点（t が日）は、その日の終わり（翌日 0 時）で決める
    const days: Series = { ...temp(), frame: undefined, points: [{ t: "2026-12-05", val: { v: 1, unit: "℃", q: "normal", src: "JMA" } }] };
    expect(dataUseOf([days], undefined, "2026-12-05T23:00")).toEqual({ use: "today-partial" });
    expect(dataUseOf([days], undefined, "2026-12-06T00:00")).toEqual({ use: "past-observed" });
  });

  it("MR-03（12/7 限定の確認）：取得の時刻より後の観測の点があれば断る。予報は取得の後の時刻を持ってよい", () => {
    // 12/2 15時に取った（実行も 15時）のに、16時以降の観測の点がある
    expect(dataUseOf([temp()], undefined, "2026-12-02T15:00")).toEqual({ why: expect.stringMatching(/取得の時刻.*より後/) });
    expect(dataUseOf([temp()], "2026-12-02T15:00", NOW)).toEqual({ why: expect.stringMatching(/取得の時刻.*より後/) });
    expect(dataUseOf([temp({ asOf: { cutoff: "2026-12-02T20:00" } })], undefined, NOW)).toEqual({ why: expect.stringContaining("2026-12-02T21:00") });
    expect(checkUse("hour.mean@4", pub({ now: "2026-12-02T15:00" }))).toMatchObject({ ok: false, refused: "data-use" });
    expect(runPublic("hour.mean@4", temp(), { dataUse: "today-partial", claimUse: "fact", now: "2026-12-02T15:00" })).toEqual({ answer: expect.objectContaining({ ok: false, refused: "data-use" }) });
    // ちょうど取得の時刻の点（15時＝14〜15時の値）はよい
    expect(dataUseOf([upTo("2026-12-02T15:00")], undefined, "2026-12-02T15:00")).toEqual({ use: "today-partial" });
    // 日の点：取得の時刻までに始まっている日はよい（今日の途中）、まだ始まっていない日は断る
    const day = (t: string): Series => ({ ...temp(), frame: undefined, points: [{ t, val: { v: 1, unit: "℃", q: "normal", src: "JMA" } }] });
    expect(dataUseOf([day("2026-12-05")], undefined, "2026-12-05T08:00")).toEqual({ use: "today-partial" });
    expect(dataUseOf([day("2026-12-06")], undefined, "2026-12-05T23:00")).toEqual({ why: expect.stringMatching(/取得の時刻.*より後/) });
    // 予報は先の時刻の点を持つもの
    expect(dataUseOf([temp({ origin: "fc" })], undefined, "2026-12-01T12:00")).toEqual({ use: "forecast" });
  });

  it("MR-03：出どころは obs・fc・est だけ。知らない文字・無しは、型をすり抜けても断る", () => {
    for (const origin of ["observed", "OBS", "", "past"] as const) {
      expect(dataUseOf([temp({ origin: origin as never })], undefined, NOW), origin).toEqual({ why: expect.stringContaining("出どころ") });
      expect(checkUse("hour.mean@4", pub({ inputs: [temp({ origin: origin as never })] })), origin).toMatchObject({ ok: false, refused: "data-use" });
    }
  });

  it("入力の無い呼び出し・登録に無い資産・知らない経路は、呼ぶ側の誤りとして投げる", () => {
    expect(() => checkUse("hour.mean@4", pub({ inputs: [] }))).toThrow(/入力/);
    expect(() => checkUse("hour.mean@99", pub())).toThrow(/登録に無い/);
    expect(() => checkUse("hour.mean@4", { ...pub(), channel: "mcp" as never })).toThrow(/経路/);
  });

  it("許していない主張の用途（珍しさ・原因）を断る", () => {
    expect(checkUse("hour.mean@4", pub({ claimUse: "rarity" }))).toMatchObject({ ok: false, refused: "claim-use" });
    expect(checkUse("hour.mean@4", pub())).toMatchObject({ ok: true, effective: "no-research" });
  });
});

describe("言った期間と、実際に計算する点が同じ（12/6 22:16 渡辺さんの指摘）", () => {
  const val = (v: number): Val => ({ v, unit: "℃", q: "normal", src: "JMA" });
  /** 架空の日の観測：12/1〜3 が 10℃、12/6 が 30℃。期間の終わりだけを 12/4 0時と書いた系列。 */
  const days = (withLate: boolean): Series => ({
    var: "day.temp",
    key: "temp",
    unit: "℃",
    grain: "1d",
    source: "jma.daily",
    where: "47893",
    origin: "obs",
    frame: { from: "2026-12-01T00:00", to: "2026-12-04T00:00" },
    points: [
      { t: "2026-12-01", val: val(10) },
      { t: "2026-12-02", val: val(10) },
      { t: "2026-12-03", val: val(10) },
      ...(withLate ? [{ t: "2026-12-06", val: val(30) }] : []),
    ],
  });
  const req = { dataUse: "past-observed" as const, claimUse: "fact" as const, fetchedAt: "2026-12-05T14:00", now: NOW };

  it("期間の外の点（12/6）があれば、計算の前に断り、結果を返さない（前は「過去の観測」と判定し、平均は 15℃ になっていた）", () => {
    expect(frameProblem(days(true))).toContain("2026-12-06");
    expect(checkUse("standing.stats@2", pub({ inputs: [days(true)], fetchedAt: "2026-12-05T14:00" }))).toMatchObject({ ok: false, refused: "frame" });
    expect(checkUse("standing.stats@2", internal({ inputs: [days(true)] }))).toMatchObject({ ok: false, refused: "frame" });
    expect(runPublic("standing.stats@2", days(true), req)).toEqual({ answer: expect.objectContaining({ ok: false, refused: "frame" }) });
  });

  it("期間の中の点だけなら使え、平均は期間の中の 10℃", () => {
    const r = runPublic("standing.stats@2", days(false), req);
    expect(r.answer.ok).toBe(true);
    expect((r.result as { finding?: { claim: { mean: number; n: number } } }).finding?.claim).toMatchObject({ n: 3, mean: 10 });
  });

  it("1時間の積算を区間の終わりに記録した正しい点は落とさない：期間の最後（to ちょうど＝23〜24時）は中、始まり ちょうど（前の時間の値）は外", () => {
    const rain = { ...hourly("hour.rain", "rain", "mm", Array<number>(24).fill(0.5), "2026-12-03T00:00"), source: "jma.hourly" } as Series;
    expect(rain.points.at(-1)?.t).toBe("2026-12-04T00:00");
    expect(frameProblem(rain)).toBeNull();
    expect(checkUse("hour.mean@4", pub({ inputs: [rain], fetchedAt: "2026-12-05T14:00" }))).toMatchObject({ ok: true });
    const early = { ...rain, points: [{ t: "2026-12-03T00:00", val: { v: 0.5, unit: "mm", q: "normal", src: "JMA" } as Val }, ...rain.points] };
    expect(frameProblem(early)).toContain("2026-12-03T00:00");
    const late = { ...rain, points: [...rain.points, { t: "2026-12-04T01:00", val: { v: 0.5, unit: "mm", q: "normal", src: "JMA" } as Val }] };
    expect(frameProblem(late)).toContain("2026-12-04T01:00");
  });

  it("日の点は、その日の 0時〜翌日 0時が期間に収まるときだけ中", () => {
    const one = (t: string, frame: { from: string; to: string }) => frameProblem({ ...days(false), frame, points: [{ t, val: val(10) }] });
    expect(one("2026-12-03", { from: "2026-12-03T00:00", to: "2026-12-04T00:00" })).toBeNull();
    expect(one("2026-12-03", { from: "2026-12-03T00:00", to: "2026-12-03T23:00" })).toContain("外");
    expect(one("2026-12-02", { from: "2026-12-03T00:00", to: "2026-12-04T00:00" })).toContain("外");
    expect(frameProblem({ ...days(false), frame: { from: "2026-12-04T00:00", to: "2026-12-04T00:00" } })).toContain("前でない");
  });
});

describe("公開・段・状態・依存（MD-15、MC-03・MF-03・MF-07）", () => {
  it("公開の経路で、未公開の資産を断る。内部の経路（研究・試験）では使える", () => {
    // temp.fallSharp@2 は 12/8 に公開した（M3b）。未公開の研究済みの型の例は temp.riseUnusual@2
    expect(checkUse("temp.riseUnusual@2", pub())).toMatchObject({ ok: false, refused: "unpublished" });
    expect(checkUse("temp.riseUnusual@2", internal())).toMatchObject({ ok: true, verification: "validated" });
    // 公開を外せば、temp.fallSharp@2 も同じく断る（公開の印で決まる）
    expect(checkUse("temp.fallSharp@2", pub(), withMeta({ "temp.fallSharp@2": { published: false } }))).toMatchObject({ ok: false, refused: "unpublished" });
  });

  it("段 2 の演算は、公開の印があっても直接は公開しない（印と独立の決まり）", () => {
    expect(checkUse("temp.change@2", pub(), publishing(["temp.change@2"]))).toMatchObject({ ok: false, refused: "stage" });
    expect(runPublic("series.features@4", temp(), { dataUse: "past-observed", claimUse: "fact", now: NOW })).toEqual({ answer: expect.objectContaining({ ok: false, refused: "stage" }) });
  });

  it("依存は「公開」か「その資産の中でだけ使ってよい（componentOf）」。段 2 の依存は公開の印では通らない", () => {
    // 材料の利用の許可（componentOf）から temp.fallSharp@2 を外すと、公開の型でも断る（12/8 M3b：許可は登録にだけある）
    const noPermit = { "temp.fallSharp@2": { published: true }, "temp.change@2": { componentOf: ["recipe.rainCool@1"] } };
    expect(checkUse("temp.fallSharp@2", pub(), withMeta(noPermit))).toMatchObject({ ok: false, refused: "unpublished-dependency", why: expect.stringContaining("temp.change@2") });
    expect(checkUse("temp.fallSharp@2", pub(), withMeta({ ...noPermit, "temp.change@2": { componentOf: ["recipe.rainCool@1"], published: true } }))).toMatchObject({ ok: false, refused: "unpublished-dependency" });
    const component = withMeta({ "temp.fallSharp@2": { published: true }, "temp.change@2": { componentOf: ["temp.fallSharp@2"] } });
    expect(checkUse("temp.fallSharp@2", pub(), component)).toMatchObject({ ok: true });
    // componentOf は書いた資産の中だけ：別の資産（temp.riseUnusual）の材料としては通らない
    const other = withMeta({ "temp.riseUnusual@2": { published: true }, "temp.change@2": { componentOf: ["temp.fallSharp@2"] } });
    expect(checkUse("temp.riseUnusual@2", pub(), other)).toMatchObject({ ok: false, refused: "unpublished-dependency" });
  });

  it("研究の状態が failed・on-hold・superseded の資産は、公開の印があっても公開の経路で使わない。依存にあっても断る", () => {
    for (const v of ["failed", "on-hold", "superseded"] as const) {
      expect(checkUse("hour.mean@4", pub(), withMeta({ "hour.mean@4": { verification: v } })), v).toMatchObject({ ok: false, refused: "status" });
      const dep = withMeta({ "temp.fallSharp@2": { published: true }, "temp.change@2": { componentOf: ["temp.fallSharp@2"], verification: v } });
      expect(checkUse("temp.fallSharp@2", pub(), dep), v).toMatchObject({ ok: false, refused: "unpublished-dependency" });
    }
  });

  it("画面で今使っている演算は、公開の入口でも同じ答え（使ってよい）になる（静かな見張りと入口の答えがそろう）", () => {
    for (const name of Object.keys(opUsers())) expect(checkUse(name, pub()), name).toMatchObject({ ok: true });
  });
});

describe("確かめた範囲と研究の値（MD-09・10、MI-13、MF-06、反証 T18・T19）", () => {
  const list = withMeta({ "temp.fallSharp@2": { published: true }, "temp.change@2": { componentOf: ["temp.fallSharp@2", "recipe.rainCool@1"] } });

  it("T19：研究済みの資産を、確かめた地点・取得の仕様の外で公開に使うと断る（地点と取得の仕様は入力から読む）。内部では使えるが provisional", () => {
    expect(checkUse("temp.fallSharp@2", pub({ inputs: [temp({ where: "47898" })] }), list)).toMatchObject({ ok: false, refused: "out-of-scope", why: expect.stringContaining("47898") });
    expect(checkUse("temp.fallSharp@2", pub({ inputs: [temp({ source: "jma.amedas" })] }), list)).toMatchObject({ ok: false, refused: "out-of-scope" });
    expect(checkUse("temp.fallSharp@2", pub({ inputs: [temp({ where: undefined })] }), list)).toMatchObject({ ok: false, refused: "out-of-scope" });
    expect(checkUse("temp.fallSharp@2", internal({ inputs: [temp({ where: "47898" })] }), list)).toMatchObject({ ok: true, verification: "validated", effective: "provisional" });
  });

  it("MF-06：依存の資産（組み合わせが借りる研究済みのパターン）の確かめた範囲も照らす", () => {
    const rain = { ...hourly("hour.rain", "rain", "mm", Array<number>(24).fill(0)), source: "jma.hourly" } as Series;
    const both = withMeta({
      "recipe.rainCool@1": { published: true },
      "temp.fallSharp@2": { componentOf: ["recipe.rainCool@1"] },
      "temp.change@2": { componentOf: ["recipe.rainCool@1"] },
      "series.features@4": { componentOf: ["recipe.rainCool@1"] },
    });
    const cp = { "temp.fallSharp@2": { win: 2, maxFall: 3.5 }, "temp.change@2": { win: 2 } };
    expect(checkUse("recipe.rainCool@1", pub({ inputs: [rain, temp()], componentParams: cp }), both)).toMatchObject({ ok: true, verification: "provisional" });
    expect(checkUse("recipe.rainCool@1", pub({ inputs: [{ ...rain, where: "47898" }, temp({ where: "47898" })], componentParams: cp }), both)).toMatchObject({ ok: false, refused: "out-of-scope", why: expect.stringContaining("temp.fallSharp@2") });
    expect(checkUse("recipe.rainCool@1", internal({ inputs: [{ ...rain, where: "47898" }, temp({ where: "47898" })], componentParams: cp }), both)).toMatchObject({ ok: true, notes: [expect.stringContaining("temp.fallSharp@2")] });
  });

  it("MF-06（M3a で閉じる）：構成資産の研究済みの値も照らす。公開の経路で実際の値を書かなければ断る。違えば使えるが理由つき（内部は注記だけ）", () => {
    const rain = { ...hourly("hour.rain", "rain", "mm", Array<number>(24).fill(0)), source: "jma.hourly" } as Series;
    const inputs = [rain, temp()];
    // 実際の値を書かない（既定で通さない）
    expect(checkUse("recipe.rainCool@1", pub({ inputs }))).toMatchObject({ ok: false, refused: "component-params", why: expect.stringContaining("temp.fallSharp@2") });
    expect(checkUse("recipe.rainCool@1", pub({ inputs, componentParams: { "temp.change@2": { win: 2 } } }))).toMatchObject({ ok: false, refused: "component-params" });
    // 研究の値と違う：使えるが、どの値が違うかを残す
    expect(checkUse("recipe.rainCool@1", pub({ inputs, componentParams: { "temp.fallSharp@2": { win: 2, maxFall: 3 } } }))).toMatchObject({ ok: true, notes: [expect.stringContaining("maxFall=3")] });
    // 一部の値だけ・空・数でない：値が違うのではなく「分からない」ので断る（R01）
    for (const fs of [{ win: 2 }, {}, { win: 2, maxFall: Number.NaN }, { win: 2, maxFall: Number.POSITIVE_INFINITY }, { win: 3 }])
      expect(checkUse("recipe.rainCool@1", pub({ inputs, componentParams: { "temp.fallSharp@2": fs as Record<string, number> } })), JSON.stringify(fs)).toMatchObject({
        ok: false,
        refused: "component-params",
        why: expect.stringMatching(/temp\.fallSharp@2（(win・)?maxFall）|temp\.fallSharp@2（win・maxFall）/),
      });
    expect(checkUse("recipe.rainCool@1", pub({ inputs, componentParams: { "temp.fallSharp@2": { win: 2, maxFall: 3.5 } } }))).toMatchObject({ ok: true, notes: [] });
    // 内部の経路は断らず、照らしていないことを注記する
    expect(checkUse("recipe.rainCool@1", internal({ inputs }))).toMatchObject({ ok: true, notes: [expect.stringContaining("照らしていない")] });
  });

  it("取得の仕様の版が、研究で確かめた版から変わったら、範囲の外", () => {
    const bumped = list.map((a) => (a.name === "temp.fallSharp@2" && a.meta?.scope ? { ...a, meta: { ...a.meta, scope: { ...a.meta.scope, spec: 99 } } } : a));
    expect(checkUse("temp.fallSharp@2", pub(), bumped)).toMatchObject({ ok: false, refused: "out-of-scope", why: expect.stringContaining("版") });
  });

  it("T18：研究で選んだ閾値を上書きした結果は、研究済みとして扱わない（使えるが provisional に下がる、理由つき）。同じ値なら研究済みのまま", () => {
    expect(checkUse("temp.fallSharp@2", pub({ params: { maxFall: 3 } }), list)).toMatchObject({ ok: true, verification: "validated", effective: "provisional", notes: [expect.stringContaining("maxFall=3")] });
    expect(checkUse("temp.fallSharp@2", pub({ params: { maxFall: 3.5, win: 2 } }), list)).toMatchObject({ ok: true, effective: "validated", notes: [] });
  });
});

describe("名前での公開の実行（runPublic、反証 T20）", () => {
  it("T20：名前で、公開していない演算・段 2 の演算を実行しようとすると断り、結果を返さない", () => {
    expect(runPublic("temp.change@2", temp(), { dataUse: "past-observed", claimUse: "fact", now: NOW }).result).toBeUndefined();
    expect(runPublic("temp.change@2", temp(), { dataUse: "past-observed", claimUse: "fact", now: NOW })).toEqual({ answer: expect.objectContaining({ ok: false, refused: "stage" }) });
  });

  it("公開した演算は、run と同じ結果を返す。登録に無い名前は投げる", () => {
    const op = OPS.find((o) => opName(o) === "hour.mean@4")!;
    const r = runPublic("hour.mean@4", temp(), { dataUse: "past-observed", claimUse: "fact", now: NOW });
    expect(r.answer.ok).toBe(true);
    expect(r.result).toEqual(run(op, temp()));
    expect(() => runPublic("hour.mean@99", temp(), { dataUse: "past-observed", claimUse: "fact", now: NOW })).toThrow(/登録に無い/);
  });
});
