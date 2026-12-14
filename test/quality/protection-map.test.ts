import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs（scripts は Node でも直に動かすため）
import { AREAS, areaScore, buildMap, reached, score, weightedMedian } from "../../scripts/protection-map.mjs";

// 守られ方の地図（段1-M8、工程表 rd-1m）。今の木を数えて、記録（protection-map.json）と比べる。
// 止める見張りは 1 つ：守りの無い大きなファイル（守られ方 0・200 行以上）が増えない（点ではなく「守りが 0 か」を見る）。
// 所の点は記録するだけ（下がっても落とさず、知らせに出す）。12/14 段2 の試験の見直し F、渡辺さんの OK：点は試験の数から作るので、
// 意味の無い試験を消すと下がり、整理を止めていた。決まり「守られ方の点は合格の基準にしない」（docs/test-quality.md 1 章）と合わせた。
// 記録を書き直すのは PROTECT_WRITE=1。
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

  // この試験は道具の計算（reached）の確かめで、今の木の点で CI を止めてはいない（作った例の行だけを見る）。残すのは後ろ半分のため：
  // 守られ方 0 のファイルがあれば、平均の点が高くても「届いた」にしない（平均で 0 を打ち消さない）。「届いた」は地図の参考の欄で、
  // 段1 の目印からは 12/12 に外した。点そのものは合格の基準にしない（12/14 試験の見直し F）。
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

  it("所の点は記録するだけ（下がっても落とさない。下がった所は知らせに出す）", () => {
    const down = Object.entries(map.areas)
      .filter(([k, a]) => a.score != null && a.score < (saved.areas[k].score ?? 0) - 0.001)
      .map(([k, a]) => `${k}：${saved.areas[k].score} → ${a.score}`);
    if (down.length) console.warn(`守られ方の点が記録より下がった所（参考。止めない）：\n${down.join("\n")}`);
    expect(Object.keys(map.areas).length).toBeGreaterThan(0);
  });

  it("守りの無い大きなファイル（守られ方 0・200 行以上）が増えない", () => {
    const added = map.bigUnprotected.filter((f) => !saved.bigUnprotected.includes(f));
    expect(added, "守りの無い大きなファイルが増えた。直に読む試験を足すか、決める所を外へ出す").toEqual([]);
  });
});
