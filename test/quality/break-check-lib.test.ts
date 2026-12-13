// break-check の判定の部品（scripts/break-check-lib.mjs）：落ちた知らせの「受け取った側」だけを返す（12/13 完了審査 T-01・Q1）。
// 穴の状態・所の 4 段階の判定・検査の理由（12/13 再審査 A-R2-03・B-R2-03・B-R2-06、渡辺さん J8）。
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { areaVerdictOf, catchReasonOf, holeStateOf, receivedOf, refCheckOf } from "../../scripts/break-check-lib.mjs";

describe("受け取った側だけを返す", () => {
  it("文字の toMatch：期待の正規表現の中の文字は返さない（板 B の実演の形）", () => {
    expect(receivedOf(["AssertionError: expected '月 12.00 （5日中4日）' to match /月 \\S* ?1[0-6]\\.0 （5日中4日）/"])).toEqual(["月 12.00 （5日中4日）"]);
  });
  it("toBe・not.toMatch・数・undefined", () => {
    expect(receivedOf(["AssertionError: expected '12.0' to be '12.0（4日中3日）' // Object.is equality"])).toEqual(["12.0"]);
    expect(receivedOf(["AssertionError: expected '12.0（5日中4日）' not to match /\\d+\\.\\d/"])).toEqual(["12.0（5日中4日）"]);
    expect(receivedOf(["AssertionError: expected 365 to be close to 385, received difference is 20"])).toEqual(["365"]);
    expect(receivedOf(["AssertionError: expected undefined to be '…'"])).toEqual(["undefined"]);
  });
  it("自分で投げた知らせは全文（呼び出しの跡を除く）", () => {
    expect(receivedOf(["Error: 最高は資料不足のはずが 12.3\n    at foo (x.ts:1:1)"])).toEqual(["Error: 最高は資料不足のはずが 12.3"]);
  });
});

const ok = { mutation: "X-a", verdict: "守られている" };
const base = { only: false, results: [ok], restoredAndGreen: true, noMutation: [], holes: [] as unknown[] };
const hole = (state: string, o = {}) => ({ hole: "穴", must: true, state, to: "段2", items: ["RS06", "RS07"], ...o });

describe("穴の状態", () => {
  const h = { hole: "穴", filledBy: [] };
  it("埋まっていれば、引き継ぎがあっても「埋まっている」", () => expect(holeStateOf(h, { filled: true, handed: { kind: "unverified" } }).state).toBe("埋まっている"));
  it("確かめ済みの引き継ぎは、根拠が要る", () => {
    expect(holeStateOf(h, { filled: false, handed: { kind: "verified", to: "状態", evidence: "S2 守られている" } }).state).toBe("引き継ぎ済み");
    expect(holeStateOf(h, { filled: false, handed: { kind: "verified", to: "状態" } }).state).toBe("引き継ぎの根拠が無い");
  });
  it("未確認の引き継ぎは、承認が要る", () => {
    expect(holeStateOf(h, { filled: false, handed: { kind: "unverified", to: "段2", approved: "12/13 J1", items: ["RS06"] } }).state).toBe("未確認として引き継いだ");
    expect(holeStateOf(h, { filled: false, handed: { kind: "unverified", to: "段2" } }).state).toBe("未確認の引き継ぎが承認されていない");
  });
  it("種類の無い引き継ぎは、どちらにも数えない", () => expect(holeStateOf(h, { filled: false, handed: { to: "段2" } }).state).toBe("引き継ぎの種類が無い"));
});

describe("所の 4 段階の判定", () => {
  const v = (o: object) => areaVerdictOf({ ...base, ...o }).verdict;
  it("判定できない：一部だけ・結果が無い・戻したあと正常に通らない", () => {
    expect([v({ only: true }), v({ results: [] }), v({ restoredAndGreen: false })]).toEqual(["判定できない", "判定できない", "判定できない"]);
  });
  it("済んでいない：守られていない壊し方・壊し方 0 の必須・空いた必須の穴・承認の無い未確認・根拠の無い引き継ぎ", () => {
    expect([v({ results: [ok, { mutation: "X-b", verdict: "無効な検出" }] }), v({ noMutation: ["X1"] }), v({ holes: [hole("一部")] }), v({ holes: [hole("未確認の引き継ぎが承認されていない")] }), v({ holes: [hole("引き継ぎの根拠が無い", { must: false })] })]).toEqual(["済んでいない", "済んでいない", "済んでいない", "済んでいない", "済んでいない"]);
  });
  it("範囲の中で済み：承認された未確認の引き継ぎだけが残る。項目と件の数を出す", () => {
    const r = areaVerdictOf({ ...base, holes: [hole("埋まっている"), hole("未確認として引き継いだ")] });
    expect(`${r.verdict}｜${r.why}`).toBe("範囲の中で済み｜段2 へ未確認 1 項目・2 件");
  });
  it("済み：確かめ済みの引き継ぎは残ってよい", () => expect(v({ holes: [hole("引き継ぎ済み")] })).toBe("済み"));
});

describe("検査の理由", () => {
  const c = { found: 1, failed: 1, broken: false, got: ["12.00（5日中4日）"], want: "5日中4日", exact: false, echo: false };
  it("狙った誤答", () => expect(catchReasonOf(c)).toBe("狙った誤答で落ちた"));
  it("誤答の文字が試験のファイルにもあり、exact でも理由でもなければ無効（板 B の DEMO-b）", () => {
    expect(catchReasonOf({ ...c, echo: true })).toBe("無効（誤答の文字が試験のファイルにもある。exact にするか、echoOk に理由を書く）");
    expect(catchReasonOf({ ...c, echo: true, echoOk: "受け取った側の全体が誤答" })).toBe("狙った誤答で落ちた");
  });
  it("名前が 2 つに当たる・通った・構文の誤り・誤答を含まない", () => {
    expect([catchReasonOf({ ...c, found: 2 }), catchReasonOf({ ...c, failed: 0 }), catchReasonOf({ ...c, broken: true }), catchReasonOf({ ...c, got: ["12.0"] })]).toEqual(["無効（試験の名前が 2 件に当たる）", "通った", "無効（構文・型・読み込み）", "誤答を含まない失敗"]);
  });
});

// 12/13 試験の在り方の外の審査 T2-03・T2-08：板の判定の実験を、そのまま固定の入力にした。
describe("板の実験：狙った検査の印と、引き継ぎの参照先", () => {
  it("T2-03：誤答の値が合っても、狙った検査の印で落ちていなければ無効", () => {
    const got = receivedOf(["AssertionError: 当年: expected '12.0' to be '13.0'"]);
    expect(catchReasonOf({ found: 1, failed: 1, broken: false, got, want: "12.0", exact: true, echo: true, checkHit: false })).toBe("無効（誤答は合うが、狙った検査の印で落ちていない）");
    expect(catchReasonOf({ found: 1, failed: 1, broken: false, got, want: "12.0", exact: true, echo: true, checkHit: true })).toBe("狙った誤答で落ちた");
  });
  it("T2-08：根拠の文だけで参照先が無い・古い引き継ぎは「引き継ぎの根拠が無い」、所は「済んでいない」", () => {
    const resolve = (ref?: { ledger: string; rule: string }) => (ref ? { ok: false, why: `${ref.ledger} に決まり ${ref.rule} が無い` } : { ok: false, why: "参照先（ref の ledger・rule）が書いていない" });
    const h = holeStateOf({}, { filled: false, handed: { kind: "verified", to: "B", evidence: "B/old" }, resolve });
    expect(`${h.state}｜${h.why}`).toBe("引き継ぎの根拠が無い｜参照先（ref の ledger・rule）が書いていない");
    expect(areaVerdictOf({ results: [{ mutation: "X-a", verdict: "守られている" }], restoredAndGreen: true, noMutation: [], holes: [{ hole: "穴", must: true, ...h }] }).verdict).toBe("済んでいない");
    const ok = holeStateOf({}, { filled: false, handed: { kind: "verified", to: "B", evidence: "B の S2", ref: { ledger: "state", rule: "S2" } }, resolve: () => ({ ok: true }) });
    expect(ok.state).toBe("引き継ぎ済み");
  });
});

// 確かめ済みの引き継ぎの参照先（12/13 段2 の設計 5 章、正しさの板 SA-08）：空・重なり・期待との違い・一部だけ・回していないを通さない
describe("参照先の決まりの確かめ（refCheckOf）", () => {
  const ok = (id: string) => ({ rule: "R", mutation: id, verdict: "守られている" });
  const rule = (ids: string[], expect?: string[]) => ({ id: "R", mutations: ids.map((id) => ({ id })), ...(expect ? { expect } : {}) });
  it("全部守られていて、期待する id と同じなら確かめ済み", () => {
    expect(refCheckOf(rule(["A", "B"], ["A", "B"]), [ok("A"), ok("B")]).ok).toBe(true);
  });
  it("壊し方が 0 の決まりは通さない（前は id が空のまま通りえた）", () => {
    expect(refCheckOf(rule([]), []).why).toBe("R に壊し方が無い");
  });
  it("壊し方の id が重なれば通さない", () => {
    expect(refCheckOf(rule(["A", "A"]), [ok("A")]).why).toBe("R の壊し方の id が重なる：A");
  });
  it("期待する id が欠けていれば通さない（壊し方が消えた）", () => {
    expect(refCheckOf(rule(["A"], ["A", "B"]), [ok("A")]).why).toBe("R の壊し方が期待する id と違う（欠け：B、余り：なし）");
  });
  it("一部だけ回した結果は通さない", () => {
    expect(refCheckOf(rule(["A"]), [ok("A")], { only: true }).why).toBe("参照先の結果が一部だけ回したもの（--only）");
  });
  it("守られていない・回していない壊し方があれば通さない", () => {
    expect(refCheckOf(rule(["A", "B"]), [ok("A"), { rule: "R", mutation: "B", verdict: "生き残った" }]).why).toBe("R で、守られていない・回していない壊し方：B");
  });
});
