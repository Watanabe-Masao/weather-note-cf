// 演算の答えが Node と Worker の実行環境（workerd）で同じか（外部レビュー 12/1 ER-15・段階4）。
// wrangler の unstable_startWorker で、本番と同じ互換性の日付・フラグ（wrangler.jsonc）の workerd を起こし、parityCases() の JSON の文字を比べる。
// 設定は、束縛（D1・R2 など）を持たない最小の物を一時のディレクトリに書いて渡す（本番の設定を読むと束縛の準備で止まる）。
// 浮動小数点の計算・並べ替え・日時の扱いが環境で変わっても、ここで止まる。
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unstable_startWorker } from "wrangler";
import { parityCases } from "./parity";

/** 答えが違う（片方に無いものも）名前。 */
const differ = (a: Record<string, string>, b: Record<string, string>) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).sort();

const COMPAT = /"compatibility_date"\s*:\s*"([0-9-]+)"/.exec(readFileSync("wrangler.jsonc", "utf8"))?.[1];
const FLAGS = JSON.parse(/"compatibility_flags"\s*:\s*(\[[^\]]*\])/.exec(readFileSync("wrangler.jsonc", "utf8"))?.[1] ?? "[]") as string[];

describe("Node と Worker の実行環境で、演算の答えが同じ（ER-15）", () => {
  let worker: Awaited<ReturnType<typeof unstable_startWorker>> | undefined;
  let inWorker: Record<string, string> = {};
  const dir = mkdtempSync(join(tmpdir(), "wpe-parity-"));

  beforeAll(async () => {
    process.env.WRANGLER_SEND_METRICS = "false";
    const config = join(dir, "wrangler.json");
    writeFileSync(config, JSON.stringify({ name: "wpe-parity", main: join(__dirname, "parity-worker.ts"), compatibility_date: COMPAT, compatibility_flags: FLAGS }));
    worker = await unstable_startWorker({ config, dev: { server: { port: 0 }, inspector: false, logLevel: "none" } });
    const r = await worker.fetch("http://parity/");
    const text = await r.text();
    if (!r.ok) throw new Error(`Worker で走らせられなかった：${text}`);
    inWorker = JSON.parse(text) as Record<string, string>;
  }, 120_000);

  afterAll(async () => {
    await worker?.dispose();
    rmSync(dir, { recursive: true, force: true });
  });

  it("互換性の日付は wrangler.jsonc から読めている", () => {
    expect(COMPAT).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("どの演算・パターン・組み合わせも、Worker の答えが Node の答えと文字まで同じ", () => {
    const inNode = parityCases();
    expect(differ(inNode, inWorker)).toEqual([]);
    // 比べた物の数（演算ごとに2つ、降水の形6つ、組み合わせ2つ）
    expect(Object.keys(inNode).length).toBeGreaterThanOrEqual(10);
  });

  it("比べ方は、小数の最後の桁の違い・抜けた答えも見つける", () => {
    const a = { x: JSON.stringify({ v: 0.30000000000000004 }), y: "[]" };
    expect(differ(a, { ...a, x: JSON.stringify({ v: 0.3 }) })).toEqual(["x"]);
    expect(differ(a, { x: a.x })).toEqual(["y"]);
  });
});
