// 公開の入口と用途の制御の試験（WPE M1a PR 5、設計 第3版 5章、反証 T18〜T20、設計審査 MD-06・09・10・14・15、中間審査 MI-13・14）。
// 完了審査の補修 1（12/6、MC-02・03、MF-02・03・06・07、渡辺さんの条件）：用途・地点・取得の仕様を入力の事実から導く。
import { describe, expect, it } from "vitest";
import { type Asset, type AssetMeta, assetsOf } from "../../shared/wpe/assets";
import { checkUse, dataUseOf, runPublic, type UseRequest } from "../../shared/wpe/gate";
import { opName, run } from "../../shared/wpe/op";
import { OPS } from "../../shared/wpe/registry";
import type { Series } from "../../shared/wpe/types";
import { opUsers } from "./opSources";
import { hourly } from "./parity";

/** 高知の気象庁の時別の観測（2026-12-02 の 24 時間）。 */
const temp = (over: Partial<Series> = {}): Series => ({ ...hourly("hour.temp", "temp", "℃", Array.from({ length: 24 }, (_, i) => 10 + (i % 5))), source: "jma.hourly", ...over });
/** 実行の時刻：対象の日（12/2）より後。 */
const NOW = "2026-12-06T10:00";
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
    expect(dataUseOf([temp()], undefined, "2026-12-02T15:00")).toEqual({ use: "today-partial" });
    expect(dataUseOf([temp()], undefined, "2026-12-03T00:00")).toEqual({ use: "past-observed" });
    // 実行は後でも、取得が期間の途中なら今日の途中（遅い時刻を言われても確定日に広げない）
    expect(dataUseOf([temp()], "2026-12-02T15:00", NOW)).toEqual({ use: "today-partial" });
    expect(dataUseOf([temp({ asOf: { cutoff: "2026-12-02T20:00" } })], undefined, NOW)).toEqual({ use: "today-partial" });
    // 「過去の観測」と言っても、途中の日なら断る
    expect(checkUse("hour.mean@4", pub({ now: "2026-12-02T15:00" }))).toMatchObject({ ok: false, refused: "data-use", why: expect.stringContaining("today-partial") });
    // 日の番号の点（t が日）は、その日の終わり（翌日 0 時）で決める
    const days: Series = { ...temp(), frame: undefined, points: [{ t: "2026-12-05", val: { v: 1, unit: "℃", q: "normal", src: "JMA" } }] };
    expect(dataUseOf([days], undefined, "2026-12-05T23:00")).toEqual({ use: "today-partial" });
    expect(dataUseOf([days], undefined, "2026-12-06T00:00")).toEqual({ use: "past-observed" });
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

describe("公開・段・状態・依存（MD-15、MC-03・MF-03・MF-07）", () => {
  it("公開の経路で、未公開の資産を断る。内部の経路（研究・試験）では使える", () => {
    expect(checkUse("temp.fallSharp@2", pub())).toMatchObject({ ok: false, refused: "unpublished" });
    expect(checkUse("temp.fallSharp@2", internal())).toMatchObject({ ok: true, verification: "validated", effective: "validated" });
  });

  it("段 2 の演算は、公開の印があっても直接は公開しない（印と独立の決まり）", () => {
    expect(checkUse("temp.change@2", pub(), publishing(["temp.change@2"]))).toMatchObject({ ok: false, refused: "stage" });
    expect(runPublic("series.features@4", temp(), { dataUse: "past-observed", claimUse: "fact", now: NOW })).toEqual({ answer: expect.objectContaining({ ok: false, refused: "stage" }) });
  });

  it("依存は「公開」か「その資産の中でだけ使ってよい（componentOf）」。段 2 の依存は公開の印では通らない", () => {
    const list = publishing(["temp.fallSharp@2"]);
    expect(checkUse("temp.fallSharp@2", pub(), list)).toMatchObject({ ok: false, refused: "unpublished-dependency", why: expect.stringContaining("temp.change@2") });
    expect(checkUse("temp.fallSharp@2", pub(), publishing(["temp.fallSharp@2", "temp.change@2"]))).toMatchObject({ ok: false, refused: "unpublished-dependency" });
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
    expect(checkUse("recipe.rainCool@1", pub({ inputs: [rain, temp()] }), both)).toMatchObject({ ok: true, verification: "provisional" });
    expect(checkUse("recipe.rainCool@1", pub({ inputs: [{ ...rain, where: "47898" }, temp({ where: "47898" })] }), both)).toMatchObject({ ok: false, refused: "out-of-scope", why: expect.stringContaining("temp.fallSharp@2") });
    expect(checkUse("recipe.rainCool@1", internal({ inputs: [{ ...rain, where: "47898" }, temp({ where: "47898" })] }), both)).toMatchObject({ ok: true, notes: [expect.stringContaining("temp.fallSharp@2")] });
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
