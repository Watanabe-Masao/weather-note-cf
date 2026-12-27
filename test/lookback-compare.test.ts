// 記事を見直すための下ごしらえ（scripts/lookback-compare.mjs）：雨雲の文と機械の読みを並べる／材料が変わったら知らせる
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い道具
import { changedOf, radarSide, staleOf } from "../scripts/lookback-compare.mjs";

const hour = (h: number, at: number, km: number | null, share = 0) => ({ hour: h, at, near: km == null ? null : { km, dir: "東", level: 0 }, near1: null, unread: 0, share, shikoku: share ? [{}] : [], small: 0 });
// 11/20 の形：2 時と 7 時は輪だけ、3 時は輪のすぐ外、9 時は真上、10 時は絵が無い
const radar = { bands: [], hours: [hour(1, -1, null), hour(2, -1, 4.7, 49), hour(3, -1, 8.3, 40), ...[4, 5, 6].map((h) => hour(h, -1, 15, 5)), hour(7, -1, 0.4, 31), hour(8, -1, 11), hour(9, 0, 0, 20), { hour: 10, none: true }] };
const article = (p: string, extra: object = {}) => ({ form: 2, flow: [{ h: "見出し", p }], ...extra });
const rows = (p: string) => radarSide(article(p), radar)?.rows.map((r: { reads: string[] }) => r.reads);

describe("雨雲の文と機械の読みを並べる", () => {
  it("文の時刻の読みと、一日のまとめを出す（「7時だけ」は、まとめの 2 時で見直せる）", () => {
    const got = radarSide(article("高知に雨の域がかかる絵は、7時だけです。晴れました。"), radar);
    expect(got.day).toBe("真上にかかる時刻 9／輪だけにかかる時刻 2・7／絵が無い時刻 10");
    expect(got.rows).toEqual([{ where: "flow[0].p", text: "高知に雨の域がかかる絵は、7時だけです", reads: ["7時 真上に無い・輪にかかる、いちばん近い域は東へ0.4km、四国の約31%"] }]);
  });
  it("雨の無い時刻・絵の無い時刻・読みの無い時刻を、分けて言う", () => {
    expect(rows("雨雲は1時、10時、12時を見た")).toEqual([["1時 真上にも輪にも無い、絵の中に雨の域が無い、四国に無い", "10時 絵が無い", "12時 毎正時の読みが無い"]]);
  });
  it("時刻の多い文は、まとめて 1 行", () => {
    expect(rows("雨雲は1時から8時まで近くにあった")).toEqual([[expect.stringMatching(/^8こまのうち 真上にかかる時刻 無し／輪だけにかかる時刻 2・7／絵が無い時刻 無し／いちばん近かったのは 7時/)]]);
  });
  it("見た物の並び・控え・雨雲に触れない記事・前の構成・読みの無い材料には出さない", () => {
    expect(rows("調べたのは9時の天気図と雨雲の絵")).toBeUndefined();
    expect(radarSide(article("晴れ", { memo: ["雨雲の絵は7時"] }), radar)).toBeNull();
    expect(radarSide({ ...article("雨雲は7時"), form: 1 }, radar)).toBeNull();
    expect(radarSide(article("雨雲は7時"), null)).toBeNull();
  });
});

describe("材料が変わったら知らせる", () => {
  const old = { madeAt: "前", day: { max: 20 }, after: null, sources: ["a"], facts: [{ type: "t", of: "続き", claim: 1 }], radar };
  const text = '{"date":"2026-12-01"}';
  it("値が変わった物の名前を言い、記事を直すと消える", () => {
    const changed = changedOf(old, { ...old, day: { max: 21 }, facts: [{ type: "t", of: "続き", claim: 2 }], radar: { ...radar, hours: radar.hours.map((r) => (r.hour === 10 ? hour(10, -1, 40) : r)) } }, text);
    expect(changed).toMatchObject({ from: "前", what: ["一日の値", "雨雲の機械の読み（10時）", "型の事実「続き」"] });
    expect(staleOf({ changed }, text)).toContain("一日の値・雨雲の機械の読み（10時）");
    expect(staleOf({ changed }, `${text} `)).toBeNull();
  });
  it("作った時刻・出どころ・増えた欄・あとから入る次の日・読みの欄の形だけの違いでは、知らせない", () => {
    const next = { ...old, madeAt: "後", sources: ["b"], after: { max: 1 }, ten: {}, radar: { ...radar, hours: radar.hours.map((r) => ({ ...r, more: 1 })) } };
    expect(changedOf(old, next, text)).toBeNull();
    expect(changedOf(null, old, text)).toBeNull();
    expect(changedOf(old, { ...old, day: { max: 21 } }, null)).toBeNull();
    expect(staleOf(old, text)).toBeNull();
  });
  it("記事が直されないまま、もう一度作り直しても、前の知らせが残る", () => {
    const first = { ...old, madeAt: "後", day: { max: 21 } };
    const changed = changedOf(old, first, text);
    expect(changedOf({ ...first, changed }, first, text)).toEqual(changed);
    expect(changedOf({ ...first, changed }, first, `${text} `)).toBeNull();
  });
});
