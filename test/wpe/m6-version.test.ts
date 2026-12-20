// WPE M6 試験 C（研究成果を更新する、準備審査 3 章・2026-12-08）：試験用に作った版（本物の登録は変えない）で、
// 研究の結果が変わって新しい版を作るときの約束を確かめる。
//   C-01 版は名前（id@版）で明示して選ぶ。版の無い名前で「いちばん新しい版」を選ばない
//   C-02 新しい版（閾値を変えた @3）に、旧版の研究済み（validated）を写しただけでは、研究済みにならない（研究記録・確かめた範囲が要る）
//   C-03 旧版を旧版（superseded）にしたら、公開には出さない。過去の結果の再現（内部）にだけ使える。研究記録も同じ PR で変える
//   C-04 同じ版のまま閾値だけ変えると、研究で選んだ値と定義が違うことを見つける（版の上げ忘れ）
//   C-05 結果には資産の名前（id@版）が付き、画面は「判定方法：第N版」をそこから出す（旧版の結果を新版と取り違えない）
// 既にある試験との対応（新しくは書かない）：
//   - 演算の中身を変えて版を上げ忘れる → 指紋（test/wpe/wpe-map.test.ts、test/wpe/op-versions.json）。わざと壊す：breaks.json C-06
//   - 演算の結果を変えて版を上げ忘れる → golden（test/wpe/op-golden.json・recipe-golden.json）。わざと壊す：breaks.json C-04・C-07
//   - 研究で選んだ閾値を上書きした結果は研究済みにしない → test/wpe/gate.test.ts T18
//   - 解析の意味の版と結果の形の互換を分ける（足した欄だけの変更は版を保つ） → test/wpe/recipe-golden.test.ts（WPE_GOLDEN_ADDED）
//   - 保存した旧版の結果の再現は、記録した指紋 = 今の実行コードの指紋のときだけ。完全な由来が無い結果は「再現できる」と言わない → test/wpe/provenance.test.ts
import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type Asset, type AssetMeta, assetsOf } from "../../shared/wpe/assets";
import { checkUse, type UseRequest } from "../../shared/wpe/gate";
import { tempFallOfDay } from "../../shared/wpe/public";
import type { Series } from "../../shared/wpe/types";
import { relative } from "node:path";
import { closureOf } from "../../research/wpe-common/opPrints";
import { metaProblems } from "./assetChecks";
import { hourly } from "./parity";

const temp = (over: Partial<Series> = {}): Series => ({ ...hourly("hour.temp", "temp", "℃", Array.from({ length: 24 }, (_, i) => 10 + (i % 5))), source: "jma.hourly", ...over });
const NOW = "2026-12-06T10:00";
const pub = (r: Partial<UseRequest> = {}): UseRequest => ({ channel: "public", dataUse: "past-observed", claimUse: "fact", inputs: [temp()], now: NOW, ...r });
const OLD = "temp.fallSharp@2";
const NEW = "temp.fallSharp@3";
/** 試験用の登録：本物の @2 をもとに、閾値を変えた @3 を足す（本物の登録は変えない）。 */
const withNew = (meta: Partial<AssetMeta>, old: Partial<AssetMeta> = {}): Asset[] => {
  const list = assetsOf();
  const o = list.find((a) => a.name === OLD)!;
  return [...list.map((a) => (a.name === OLD ? { ...a, meta: { ...a.meta!, ...old } } : a)), { ...o, name: NEW, meta: { ...o.meta!, ...meta } }];
};

describe("試験 C：研究成果の更新（試験用の版で）", () => {
  it("C-01 版は名前（id@版）で明示して選ぶ。版の無い名前・登録に無い版は投げる（いちばん新しい版を黙って選ばない）", () => {
    expect(() => checkUse("temp.fallSharp", pub())).toThrow(/登録に無い資産/);
    expect(() => checkUse(NEW, pub())).toThrow(/登録に無い資産/);
    expect(checkUse(OLD, pub(), withNew({ verification: "provisional", published: false }))).toMatchObject({ ok: true, asset: OLD });
  });

  it("C-02 新しい版に旧版の研究済みを写しただけでは、研究済みにならない（研究記録・確かめた範囲・定義の値が要る）", () => {
    const copied = metaProblems(withNew({ researchParams: { win: 2, maxFall: 4 } }).filter((a) => a.name === NEW));
    expect(copied.join("\n")).toMatch(/temp\.fallSharp@3：研究で確かめた範囲（RESEARCH_SCOPE）が無い/);
    expect(copied.join("\n")).toMatch(/temp\.fallSharp@3：研究で選んだ maxFall=4 が定義の値/);
    // 暫定で足すのはよい（研究が済むまで、公開の入口は研究済みとして出さない）
    expect(metaProblems(withNew({ verification: "provisional", published: false, scope: undefined, researchParams: undefined, evidence: undefined }).filter((a) => a.name === NEW))).toEqual([]);
  });

  it("C-03 旧版を旧版（superseded）にしたら公開には出さない。内部（過去の結果の再現）には使える。研究記録と食い違えば見つける", () => {
    const list = withNew({ verification: "provisional", published: false }, { verification: "superseded", published: false });
    expect(checkUse(OLD, pub(), list)).toMatchObject({ ok: false, refused: "status" });
    expect(checkUse(OLD, pub({ channel: "internal" }), list)).toMatchObject({ ok: true, verification: "superseded", effective: "superseded" });
    expect(metaProblems(list.filter((a) => a.name === OLD)).join("\n")).toMatch(/研究記録は validated、登録は superseded/);
  });

  it("C-04 同じ版のまま研究で選んだ値だけを変えると、定義と違うことを見つける（版の上げ忘れ）", () => {
    const list = assetsOf().map((a) => (a.name === OLD ? { ...a, meta: { ...a.meta!, researchParams: { win: 2, maxFall: 4 } } } : a));
    expect(metaProblems(list.filter((a) => a.name === OLD)).join("\n")).toMatch(/maxFall=4 が定義の値（3.5）と違う/);
  });

  it("C-05 結果には資産の名前（id@版）が付く（画面の「判定方法：第N版」はここから。src/ui/TempFallNote.tsx）", () => {
    const day = (d: string) => ({ rows: Array.from({ length: 24 }, (_, i) => ({ date: d, n: i + 1, type: "actual" as const, provider: "JMA", raw: {}, quality: {}, temp: 15 })), fixed: true, fetchedAt: Date.parse("2026-12-07T00:00:00Z") });
    const r = tempFallOfDay("47893", "2026-12-05", { prev: day("2026-12-04"), day: day("2026-12-05") }, { now: "2026-12-07T10:00" });
    expect(r.answer).toMatchObject({ ok: true, asset: OLD });
  });

  it("C-08 演算の指紋に、値が無いわけの文のファイル（shared/availability.ts）は入らない（#872 で、そこを直すだけで全部の指紋と保存した証拠が変わった。入口は WPE の結果の型が読む NoValueWhy の型だけだったので、型を shared/types.ts へ移した：#874）", () => {
    for (const f of readdirSync("shared/wpe/ops")) {
      const files = closureOf(`shared/wpe/ops/${f}`).map((p) => relative(".", p));
      expect(files, f).not.toContain("shared/availability.ts");
    }
  });

  // 設計審査 M6-P7D-01・決まり（engineering-principles 8章「WPE の演算が読むのは、意味に関わる小さなファイルだけ」）：
  // 演算が読んでよい WPE の外のファイルを並べて書く（許すものを書く）。足すときは、そのファイルが小さく、演算の意味に関わるかを PR で確かめる。
  const ALLOWED_OUTSIDE = [
    "shared/types.ts", // 行と値が無いわけの型
    "shared/timeBands.ts", // 一日の中の区切り（演算の意味に関わる）
    "shared/sunTimes.ts", // 区切りが使う太陽の計算
    "shared/dayParts.ts", // 区切りが使う昼と夜の端
    "shared/stations.json", // 区切りが使う地点の緯度経度
    "shared/numbers.ts", // 丸めの正本 roundJma（day.delta が N9：0.1 に丸めてから引く。12/20）
    "shared/closing.ts", // 0 時の締めの前の速報と、その値の保証の向き（agg.extreme が読む。R4-01 の恒久、12/18）
  ];
  it("C-08b 演算が読む WPE の外のファイルは、許した一覧の中だけ（一覧に無いファイルを読むと落ちる）", () => {
    for (const f of readdirSync("shared/wpe/ops")) {
      const outside = closureOf(`shared/wpe/ops/${f}`)
        .map((p) => relative(".", p))
        .filter((p) => !p.startsWith("shared/wpe/"));
      expect(outside.filter((p) => !ALLOWED_OUTSIDE.includes(p)), f).toEqual([]);
    }
  });
});
