// 予報がこの先動きそうか（shared/claims/forecastMove.ts）：線のちょうど・欠け・段・くせの引き方。値は手で作った物。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { biasOf, MOVE_LEADS, MOVE_MODELS, type MoveInput, moveLookOf, moveOutcomeOf, rangeOfHours } from "../shared/claims/forecastMove";
import { MOVE_GROUNDS } from "../shared/claims/moveGrounds";

const models = (...v: (number | null)[]): MoveInput["models"] => Object.fromEntries(MOVE_MODELS.map((m, i) => [m, { value: v[i], bias: 0 }]));
/** 手がかりが 1 つも無い日（最高 15℃、3 日前）。 */
const quiet: MoveInput = { item: "max", lead: 3, issue: 15, before: 15, pop: 20, models: models(15, 15, 15, 15) };
const look = (o: Partial<MoveInput>) => moveLookOf({ ...quiet, ...o });
const on = (o: Partial<MoveInput>) => {
  const r = look(o);
  return r.status === "ok" ? { level: r.level, on: r.clues.filter((c) => c.on).map((c) => c.id) } : r;
};

describe("手がかりと段", () => {
  it("何も無ければ none。見た手がかりは全部、値つきで返す", () => {
    expect(look({})).toEqual({
      status: "ok",
      item: "max",
      lead: 3,
      level: "none",
      clues: [
        { id: "models", on: false, gap: 0, side: null },
        { id: "issue", on: false, step: 0 },
        { id: "rain", on: false, pop: 20 },
      ],
      groundsIds: ["move.clue.models", "move.clue.issue", "move.clue.rain"],
    });
  });
  it("モデル：真ん中の離れが 1℃ ちょうどから。向きも返す", () => {
    expect(look({ models: models(16, 16, 16, 16) })).toMatchObject({ level: "some", clues: [{ on: true, gap: 1, side: "higher" }, {}, {}] });
    expect(look({ models: models(14, 14, 14, 14) })).toMatchObject({ level: "some", clues: [{ on: true, gap: -1, side: "lower" }, {}, {}] });
    expect(on({ models: models(15.9, 15.9, 15.9, 15.9) })).toEqual({ level: "none", on: [] });
  });
  it("モデル：1 つだけ大きく離れても、真ん中が近ければ手がかりにしない", () => {
    expect(on({ models: models(15, 15.2, 15.4, 25) })).toEqual({ level: "none", on: [] });
  });
  it("モデル：場所のくせを引いてから比べる（いつも 2℃ 高いモデルの 17℃ は 15℃）", () => {
    const biased = Object.fromEntries(MOVE_MODELS.map((m) => [m, { value: 17, bias: 2 }]));
    expect(on({ models: biased })).toEqual({ level: "none", on: [] });
  });
  it("気象庁の予報：1 日前から 2℃ ちょうどから（上がりも下がりも）", () => {
    expect(on({ before: 13 })).toEqual({ level: "some", on: ["issue"] });
    expect(on({ before: 17 })).toEqual({ level: "some", on: ["issue"] });
    expect(on({ before: 14 })).toEqual({ level: "none", on: [] });
  });
  it("降水確率：50% ちょうどから、最高だけ", () => {
    expect(on({ pop: 50 })).toEqual({ level: "some", on: ["rain"] });
    expect(on({ pop: 40 })).toEqual({ level: "none", on: [] });
    const min = look({ item: "min", pop: 90 });
    expect(min).toMatchObject({ level: "none" });
    expect(min.status === "ok" && min.clues.map((c) => c.id)).toEqual(["models", "issue"]);
  });
  it("2 つ以上：最高は many、最低は some のまま（件数が足りず分けて言えない）", () => {
    expect(on({ before: 13, pop: 60 })).toEqual({ level: "many", on: ["issue", "rain"] });
    expect(on({ item: "min", before: 13, models: models(17, 17, 17, 17) })).toEqual({ level: "some", on: ["models", "issue"] });
  });
});

describe("決めない場合", () => {
  it("材料が欠けたら unknown とわけ（ほかの手がかりがあっても、欠けを「無し」に数えない）", () => {
    expect(look({ pop: null, before: 13 })).toEqual({ status: "unknown", item: "max", lead: 3, missing: ["pop"] });
    expect(look({ issue: null, before: null })).toMatchObject({ missing: ["issue", "before"] });
    expect(look({ models: models(15, 15, 15, null) })).toMatchObject({ missing: ["models"] });
    expect(look({ models: {} })).toMatchObject({ missing: ["models"] });
    expect(look({ issue: Number.NaN })).toMatchObject({ missing: ["issue"] });
  });
  it("くせが分からないモデルがあれば、くせ 0 とみなさず unknown", () => {
    expect(look({ models: { ...quiet.models, icon_global: { value: 15, bias: null } } })).toMatchObject({ status: "unknown", missing: ["bias"] });
  });
  it("最低は、降水確率が無くても決める", () => {
    expect(look({ item: "min", pop: null })).toMatchObject({ status: "ok" });
  });
  it("数えていない日数（1・2・4・6・7 日前）は断る", () => {
    for (const lead of [1, 2, 4, 6, 7]) expect(look({ lead })).toMatchObject({ status: "refused", reason: "lead" });
    for (const lead of MOVE_LEADS) expect(look({ lead })).toMatchObject({ status: "ok" });
  });
});

describe("材料の作り方", () => {
  it("日の最高・最低は 24 時間そろったときだけ", () => {
    const h = Array.from({ length: 24 }, (_, i) => i);
    expect(rangeOfHours(h)).toEqual({ max: 23, min: 0 });
    expect(rangeOfHours(h.slice(1))).toBeNull();
    expect(rangeOfHours([...h.slice(0, 23), null])).toBeNull();
  });
  it("くせ：40 日そろってから、直前 60 日だけで平均する", () => {
    const n = (k: number, v: number | null) => Array.from({ length: k }, () => v);
    expect(biasOf(n(39, 1))).toBeNull();
    expect(biasOf(n(40, 1))).toBe(1);
    expect(biasOf([...n(21, null), ...n(39, 1)])).toBeNull();
    // 61 日より前は見ない（見れば 40 日そろうが、直前 60 日では 39 日）
    expect(biasOf([...n(21, null), ...n(39, 1), ...n(10, 1)])).toBeNull();
    expect(biasOf([...n(60, 1), ...n(60, 100)])).toBe(1);
  });
  it("答え合わせ：前日の予報まで 2℃ ちょうどから「動いた」。片方が無ければ決めない", () => {
    expect(moveOutcomeOf(15, 17)).toEqual({ moved: true, by: 2 });
    expect(moveOutcomeOf(15, 13)).toEqual({ moved: true, by: -2 });
    expect(moveOutcomeOf(15, 16)).toEqual({ moved: false, by: 1 });
    expect(moveOutcomeOf(15, null)).toBeNull();
  });
});

it("根拠の台帳：値か確かさだけを変えて版を上げなければ落ちる。根拠の場所は実在する", () => {
  const FROZEN: Record<string, Record<number, string>> = {
    "move.clue.models": { 1: '{"gap":1,"biasDays":60,"biasMin":40}|provisional' },
    "move.clue.issue": { 1: '{"step":2}|provisional' },
    "move.clue.rain": { 1: '{"pop":50}|provisional' },
    "move.usual": { 1: '{"near":1,"dots":10}|provisional' },
  };
  for (const [id, g] of Object.entries(MOVE_GROUNDS)) {
    expect(FROZEN[id]?.[g.version], id).toBe(`${JSON.stringify(g.value)}|${g.grounds}`);
    expect(readFileSync(g.ref, "utf8").length).toBeGreaterThan(0);
  }
});
