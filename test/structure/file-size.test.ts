// 1つのファイルを大きくしすぎない（改善レビュー 12/10「今やっておくべきこと 2」）。
// 構造の計測（structure.test.ts、段階 S1）は行数も測るが、警告だけで落とさない。ここは行数だけを落とす。
//   - 上限（LIMIT 行）を超える新しいファイルは作らない
//   - 今すでに超えているファイルは file-size.json に載せ、載せた行数 + SLACK 行 までは許す（不具合の直しで少し増えるのは止めない）。
//     それを超えたら、先に分ける（答えを変えずに移す PR：engineering-principles 8章「移すだけの変更と意味を変える変更を混ぜない」）
//   - 上限を下回ったら一覧から外す（一覧がいつも本当の数であるため）
// 作り直す：FILESIZE_WRITE=1 npx vitest run test/structure/file-size.test.ts（書いた why は残す）
// 上限と SLACK の値は案（渡辺さんの判断）。styles.css と e2e.py も数える（どちらも 1 つで数千行ある）。
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { mayWrite } from "../support/golden";
import { GROWN_MARK, unexplainedGrowth, whyAfterWrite } from "../support/ratchetWhy";

export const LIMIT = 800;
export const SLACK = 30;
const LIST = join(__dirname, "file-size.json");
const ROOTS = ["src", "shared", "worker/src", "e2e", "scripts"];
const EXT = /\.(ts|tsx|css|py|mjs|js)$/;

const walk = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir).flatMap((n) => {
        const p = `${dir}/${n}`;
        if (n === "node_modules" || n === "shots") return [];
        return statSync(p).isDirectory() ? walk(p) : EXT.test(n) && !/\.d\.ts$/.test(n) ? [p] : [];
      })
    : [];
// 行数は wc -l と同じ数え方（最後の改行の後ろを 1 行と数えない。独立レビュー 12/10：800 行のファイルを 801 行と数えていた）
export const countLines = (text: string) => (text === "" ? 0 : text.split("\n").length - (text.endsWith("\n") ? 1 : 0));
const linesOf = (p: string) => countLines(readFileSync(p, "utf8"));

type Listed = { lines: number; why?: string };

/** 書き直すときの 1 行：余白の中の増減では数を動かさない（回すたびに上限が少しずつ上がらないように）。余白を超えて増えたら、わけに印を付ける。 */
export function rewritten(prev: Listed | undefined, now: number, slack = SLACK): Listed {
  if (!prev) return { lines: now };
  if (Math.abs(now - prev.lines) <= slack) return prev;
  const why = whyAfterWrite({ n: prev.lines, why: prev.why }, now);
  return { lines: now, ...(why ? { why } : {}) };
}

/** 一覧と今の行数を比べる（試験の外からも使えるよう、比べ方だけを取り出す）。 */
export function judge(listed: Record<string, Listed>, now: Record<string, number>, limit = LIMIT, slack = SLACK) {
  const over = Object.keys(now).filter((p) => now[p] > limit);
  return {
    newOver: over.filter((p) => !(p in listed)).map((p) => `${p}：${now[p]} 行（上限 ${limit}）`),
    grown: over.filter((p) => p in listed && now[p] > listed[p].lines + slack).map((p) => `${p}：${listed[p].lines} → ${now[p]} 行`),
    underLimit: Object.keys(listed).filter((p) => (now[p] ?? 0) <= limit),
    // 余白より多く縮んだら一覧も下げる（縮めた分を後で黙って戻せないように）
    shrunk: over.filter((p) => p in listed && now[p] < listed[p].lines - slack).map((p) => `${p}：${listed[p].lines} → ${now[p]} 行`),
  };
}

describe("行数の見張りの比べ方（反証の試験）", () => {
  it("新しく上限を超えた・余白を超えて増えた・上限を下回った を分ける", () => {
    const r = judge({ "a.ts": { lines: 900 }, "b.ts": { lines: 1000 }, "c.ts": { lines: 850 } }, { "a.ts": 920, "b.ts": 1040, "c.ts": 700, "d.ts": 801 }, 800, 30);
    expect(r).toEqual({ newOver: ["d.ts：801 行（上限 800）"], grown: ["b.ts：1000 → 1040 行"], underLimit: ["c.ts"], shrunk: [] });
    expect(judge({ "a.ts": { lines: 900 } }, { "a.ts": 860 }, 800, 30).shrunk).toEqual(["a.ts：900 → 860 行"]);
  });
  it("書き直しは、余白の中では数を動かさず、超えた増え方には印を付ける", () => {
    const why = "前からある";
    expect(rewritten({ lines: 900, why }, 930, 30)).toEqual({ lines: 900, why });
    expect(rewritten({ lines: 900, why }, 860, 30)).toEqual({ lines: 860, why });
    expect(rewritten({ lines: 900, why }, 931, 30).why?.startsWith(GROWN_MARK)).toBe(true);
    expect(rewritten(undefined, 801)).toEqual({ lines: 801 });
  });
  it("行数は wc -l と同じに数える", () => {
    expect(countLines("a\nb\n")).toBe(2);
    expect(countLines("a\nb")).toBe(2);
    expect(countLines("")).toBe(0);
  });
});

describe(`1つのファイルの行数（上限 ${LIMIT} 行）`, () => {
  const now = Object.fromEntries(ROOTS.flatMap(walk).map((p) => [p, linesOf(p)]));
  if (mayWrite(LIST, "FILESIZE_WRITE")) {
    const prev: Record<string, Listed> = existsSync(LIST) ? JSON.parse(readFileSync(LIST, "utf8")) : {};
    const over = Object.keys(now).filter((p) => now[p] > LIMIT).sort();
    writeFileSync(LIST, JSON.stringify(Object.fromEntries(over.map((p) => [p, rewritten(prev[p], now[p])])), null, 2) + "\n");
  }
  const listed: Record<string, Listed> = JSON.parse(readFileSync(LIST, "utf8"));
  const r = judge(listed, now);
  it("上限を超える新しいファイルを作らない", () => expect(r.newOver).toEqual([]));
  it(`一覧のファイルは、載せた行数 + ${SLACK} 行まで（超えたら先に分ける）`, () => expect(r.grown).toEqual([]));
  it("上限を下回ったら一覧から外す（FILESIZE_WRITE=1）", () => expect(r.underLimit).toEqual([]));
  it(`${SLACK} 行より多く縮んだら一覧も下げる（FILESIZE_WRITE=1）`, () => expect(r.shrunk).toEqual([]));
  it("増えた項目には新しいわけを書く（前のわけのまま通さない）", () => expect(unexplainedGrowth(listed)).toEqual([]));
  it("一覧のどの項目にも why がある（作り直しで黙って足さない）", () => expect(Object.keys(listed).filter((p) => !listed[p].why)).toEqual([]));
});
