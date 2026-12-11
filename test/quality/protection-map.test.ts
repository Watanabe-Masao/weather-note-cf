import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs（scripts は Node でも直に動かすため）
import { AREAS, areaScore, buildMap, reached, score, weightedMedian } from "../../scripts/protection-map.mjs";

// 守られ方の地図（段1-M8、工程表 rd-1m）。今の木を数えて、記録（protection-map.json）と比べる。
// 見張るのは 2 つ：所の点が下がらない／守りの無い大きなファイル（守られ方 0・200 行以上）が増えない。
// 減らすこと・上げることを目標にはしない（ラチェットの決まり）。上がったら PROTECT_WRITE=1 で記録を締める。
// 記録をゆるめる（下げる）ときは、理由を PR に書き、渡辺さんの OK をもらう。
const FILE = "test/quality/protection-map.json";

type Row = { file: string; lines: number; tests: number; variant: number; watch: number; e2e: number; wpe: boolean; score: number };
type Area = { score: number | null; lines: number; zero: string[]; missing: string[]; reached: boolean };
type MapOut = { version: number; files: number; median: number; areas: Record<string, Area>; bigUnprotected: string[]; rows: Row[] };

const map = buildMap(".") as MapOut;
const snapshot = () => ({
  version: map.version,
  note: "守られ方の地図（段1-M8）。作り直し：PROTECT_WRITE=1 npx vitest run test/quality/protection-map.test.ts。変種の試験は言葉で拾ったおおよその数。e2e は名前の一致（12/9 と同じ数え方で、名前の似たファイルは多めに出る）",
  files: map.files,
  median: map.median,
  areas: Object.fromEntries(Object.entries(map.areas).map(([k, a]) => [k, { score: a.score, lines: a.lines, zero: a.zero, reached: a.reached }])),
  bigUnprotected: map.bigUnprotected,
});

if (process.env.PROTECT_WRITE) writeFileSync(FILE, `${JSON.stringify(snapshot(), null, 1)}\n`);
const saved = JSON.parse(readFileSync(FILE, "utf8")) as ReturnType<typeof snapshot>;

describe("守られ方の地図（段1-M8）", () => {
  it("重み：直の試験と変種は 2·log2(1+n)、見張りの一覧は数、e2e は log2(1+行)、WPE の入口は 1", () => {
    const base = { tests: 0, variant: 0, watch: 0, e2e: 0, wpe: false };
    expect(score(base)).toBe(0);
    expect(score({ ...base, tests: 1 })).toBe(2);
    expect(score({ ...base, variant: 3 })).toBe(4);
    expect(score({ ...base, watch: 3 })).toBe(3);
    expect(score({ ...base, e2e: 1 })).toBe(1);
    expect(score({ ...base, wpe: true })).toBe(1);
  });

  it("中央値は行数で重み付け（1 行ごと）、所の点は行数で重み付けした平均", () => {
    const rows = [
      { file: "a", lines: 10, score: 0 },
      { file: "b", lines: 10, score: 5 },
      { file: "c", lines: 100, score: 9 },
    ];
    expect(weightedMedian(rows)).toBe(9); // 1 ファイルずつなら 5、行で数えると 9
    const a = areaScore(rows, ["a", "c", "x"]);
    expect(a.score).toBeCloseTo(900 / 110, 3);
    expect(a.zero).toEqual(["a"]);
    expect(a.missing).toEqual(["x"]);
  });

  it("所が届いた：点が中央値以上で、守られ方 0 のファイルが無い（平均で 0 を打ち消さない）", () => {
    const rows = [
      { file: "a", lines: 10, score: 0 },
      { file: "c", lines: 100, score: 20 },
    ];
    const a = areaScore(rows, ["a", "c"]);
    expect(a.score! >= 9).toBe(true);
    expect(reached(a, 9)).toBe(false);
    expect(reached(areaScore(rows, ["c"]), 9)).toBe(true);
  });

  it("所の一覧のファイルは、どれも今の木にある（移したら一覧も直す）", () => {
    for (const [k, files] of Object.entries(AREAS as Record<string, string[]>)) expect(map.areas[k].missing, k).toEqual([]);
  });

  it("記録と同じ所を持つ", () => {
    expect(Object.keys(saved.areas).sort()).toEqual(Object.keys(map.areas).sort());
  });

  it("所の点が記録より下がらない（下げるなら理由と渡辺さんの OK）", () => {
    for (const [k, a] of Object.entries(map.areas)) expect(a.score!, k).toBeGreaterThanOrEqual((saved.areas[k].score ?? 0) - 0.001);
  });

  it("守りの無い大きなファイル（守られ方 0・200 行以上）が増えない", () => {
    const added = map.bigUnprotected.filter((f) => !saved.bigUnprotected.includes(f));
    expect(added, "守りの無い大きなファイルが増えた。直に読む試験を足すか、決める所を外へ出す").toEqual([]);
  });
});
