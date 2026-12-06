// 公開の入口と用途の制御の試験（WPE M1a PR 5、設計 第3版 5章、反証 T18〜T20、設計審査 MD-06・09・10・14・15、中間審査 MI-13・14）。
import { describe, expect, it } from "vitest";
import { type Asset, assetsOf } from "../../shared/wpe/assets";
import { checkUse, runPublic, type UseRequest } from "../../shared/wpe/gate";
import { opName, run } from "../../shared/wpe/op";
import { OPS } from "../../shared/wpe/registry";
import { opUsers } from "./opSources";
import { hourly } from "./parity";

const PAST: Omit<UseRequest, "channel"> = { dataUse: "past-observed", claimUse: "fact", where: "47893", source: "jma.hourly" };
const pub = (r: Partial<UseRequest> = {}): UseRequest => ({ channel: "public", ...PAST, ...r });
const internal = (r: Partial<UseRequest> = {}): UseRequest => ({ channel: "internal", ...PAST, ...r });
/** 試験のために、ある資産を公開したことにした台帳（本物の登録は変えない）。 */
const publishing = (names: string[]): Asset[] => assetsOf().map((a) => (names.includes(a.name) && a.meta ? { ...a, meta: { ...a.meta, published: true } } : a));

describe("用途（MD-14：データの条件と主張の条件を両方）", () => {
  it("許していないデータの用途（予報）・主張の用途（珍しさ・原因）を断る。両方が合って初めて使える", () => {
    expect(checkUse("hour.mean@4", pub({ dataUse: "forecast" }))).toMatchObject({ ok: false, refused: "data-use" });
    expect(checkUse("hour.mean@4", pub({ claimUse: "rarity" }))).toMatchObject({ ok: false, refused: "claim-use" });
    expect(checkUse("hour.mean@4", pub({ dataUse: "forecast", claimUse: "cause" }))).toMatchObject({ ok: false, refused: "data-use" });
    expect(checkUse("hour.mean@4", pub())).toMatchObject({ ok: true, effective: "no-research" });
  });

  it("登録に無い資産・知らない経路は、呼ぶ側の誤りとして投げる", () => {
    expect(() => checkUse("hour.mean@99", pub())).toThrow(/登録に無い/);
    expect(() => checkUse("hour.mean@4", { ...pub(), channel: "mcp" as never })).toThrow(/経路/);
  });
});

describe("公開と依存（MD-15）", () => {
  it("公開の経路で、未公開の資産を断る。内部の経路（研究・試験）では使える", () => {
    expect(checkUse("temp.fallSharp@2", pub())).toMatchObject({ ok: false, refused: "unpublished" });
    expect(checkUse("temp.fallSharp@2", internal())).toMatchObject({ ok: true, verification: "validated", effective: "validated" });
  });

  it("公開した資産でも、未公開の資産（段 2 の演算）を使っていれば断る", () => {
    const list = publishing(["temp.fallSharp@2"]);
    expect(checkUse("temp.fallSharp@2", pub(), list)).toMatchObject({ ok: false, refused: "unpublished-dependency", why: expect.stringContaining("temp.change@2") });
    expect(checkUse("temp.fallSharp@2", pub(), publishing(["temp.fallSharp@2", "temp.change@2"]))).toMatchObject({ ok: true });
  });

  it("画面で今使っている演算は、公開の入口でも同じ答え（使ってよい）になる（静かな見張りと入口の答えがそろう）", () => {
    for (const name of Object.keys(opUsers())) expect(checkUse(name, pub()), name).toMatchObject({ ok: true });
  });
});

describe("確かめた範囲と研究の値（MD-09・10、中間審査 MI-13、反証 T18・T19）", () => {
  const list = publishing(["temp.fallSharp@2", "temp.change@2"]);

  it("T19：研究済みの資産を、確かめた地点・取得の仕様の外で公開に使うと断る。内部では使えるが、研究済みとは扱わない", () => {
    expect(checkUse("temp.fallSharp@2", pub({ where: "47898" }), list)).toMatchObject({ ok: false, refused: "out-of-scope", why: expect.stringContaining("47898") });
    expect(checkUse("temp.fallSharp@2", pub({ source: "amedas.10min" }), list)).toMatchObject({ ok: false, refused: "out-of-scope" });
    expect(checkUse("temp.fallSharp@2", pub({ where: undefined }), list)).toMatchObject({ ok: false, refused: "out-of-scope" });
    expect(checkUse("temp.fallSharp@2", internal({ where: "47898" }), list)).toMatchObject({ ok: true, verification: "validated", effective: "provisional" });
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
  const temp = hourly("hour.temp", "temp", "℃", Array.from({ length: 24 }, (_, i) => 10 + (i % 5)));

  it("T20：名前で、公開していない演算（段 2）を実行しようとすると断り、結果を返さない（気象の答えにしない）", () => {
    const r = runPublic("series.features@4", temp, { dataUse: "past-observed", claimUse: "fact" });
    expect(r).toEqual({ answer: expect.objectContaining({ ok: false, refused: "unpublished" }) });
    expect(runPublic("temp.change@2", temp, { dataUse: "past-observed", claimUse: "fact" }).result).toBeUndefined();
  });

  it("公開した演算は、run と同じ結果を返す。登録に無い名前は投げる", () => {
    const op = OPS.find((o) => opName(o) === "hour.mean@4")!;
    const r = runPublic("hour.mean@4", temp, { dataUse: "past-observed", claimUse: "fact" });
    expect(r.answer.ok).toBe(true);
    expect(r.result).toEqual(run(op, temp));
    expect(() => runPublic("hour.mean@99", temp, { dataUse: "past-observed", claimUse: "fact" })).toThrow(/登録に無い/);
  });
});
