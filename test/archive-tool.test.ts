// 控えを読む道具（scripts/archive.mjs、docs/archive.md）：読むだけであること、確かめてから書くこと、出してはいけない所へ出さないこと。
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { args, filesOfTar, gapsOf, githubSource, KINDS, manifestOf, run, safeOut, timeOfKey } from "../scripts/archive.mjs";
// @ts-expect-error 型の無い .mjs
import { opens } from "../scripts/restore-drill-worker.mjs";
import { endOf } from "../shared/dataHoldings";
import { tar } from "../worker/src/offsite";
import { R2_TABLES } from "../worker/src/r2Tables";

const enc = new TextEncoder();
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const CHART = "wxchart/quick/2026-11/SPAS_COLOR_202611262100.png"; // 11/27 6時（日本時間）
const AMEDAS = "amedas/point/74182/2026-11/20261127_09.json.gz";
const PDF = "miss/tanki/2026-11/20261127T1540.pdf";
const LATE = "wxchart/quick/2026-11/SPAS_COLOR_202611271800.png"; // 11/28 3時（日本時間）
type F = { key: string; table: string; bytes: number; sha256: string; data: Uint8Array };
const file = (key: string, table: string, body: string): F => {
  const raw = enc.encode(body);
  const data = key.endsWith(".gz") ? new Uint8Array(gzipSync(raw)) : raw;
  return { key, table, bytes: data.length, sha256: sha(raw), data };
};
const FILES = [file(CHART, "wxchart_saved", "chart"), file(AMEDAS, "amedas_saved", '{"a":1}'), file(PDF, "miss_saved", "%PDF-1"), file(LATE, "wxchart_saved", "late")];
function tarOf(files: F[], { nameOf = (f: F) => f.key, note = "" } = {}) {
  const manifest = { v: 1, day: "2026-11-28", part: 1, parts: 1, note, files: files.map(({ data: _, ...f }) => f), missing: [] };
  return Buffer.from(tar([{ name: "manifest.json", data: enc.encode(JSON.stringify(manifest)) }, ...files.map((f) => ({ name: nameOf(f), data: f.data }))], 0));
}
function source(tars: Buffer[]) {
  const reads: string[] = [];
  return {
    reads,
    assets: async () => tars.map((t, i) => ({ id: i + 1, name: `2026-11-28_${i}.tar`, size: t.length })),
    head: async (a: { id: number }, n: number) => (reads.push(`head ${a.id} ${n}`), tars[a.id - 1].subarray(0, n)),
    whole: async (a: { id: number }) => (reads.push(`whole ${a.id}`), tars[a.id - 1]),
  };
}
const tmp = () => mkdtempSync(join(tmpdir(), "archive-tool-"));
async function go(line: string, tars = [tarOf(FILES)], src = source(tars), cache = tmp()) {
  const said: string[] = [];
  const result = await run(line.split(" "), { source: src, cache, log: (s: string) => said.push(s) });
  return { said, result, src, cache };
}

describe("目録", () => {
  it("種類は、控えに入る表（r2Tables.ts）と同じ顔ぶれ（表を足したら種類も足す）", () => {
    expect(new Set(KINDS.map((k: { table: string }) => k.table))).toEqual(new Set(R2_TABLES.map((t) => t.table)));
  });

  it("日は、しまった日でなく、物の日付（日本時間）で引く", () => {
    const at: Record<string, string> = {
      [CHART]: "2026-11-27T06:00",
      [LATE]: "2026-11-28T03:00",
      [AMEDAS]: "2026-11-27T09:00",
      [PDF]: "2026-11-27T15:40",
      "miss/wind/2026-12/47893-2026-12-24.json.gz": "2026-12-24T00:00",
      "miss/model/2026-12/20261225T1800.json.gz": "2026-12-25T18:00",
      "miss/ensemble/2026-12/20261227T1800.json.gz": "2026-12-27T18:00",
      "telegrams/forecast/2026-11/20261126200000_0_VPFD51_390000.xml.gz": "2026-11-27T05:00",
      "wxchart/forecast/2026-11/20261126185431_0_Z__C_010000_20261126120000_MET_CHT_JCIfsas24_x.png": "2026-11-27T03:54",
      "radar/rasrf/2026-11/20261126153000/immed/8/222/102.png": "2026-11-27T00:30",
      "satellite/ir/2026-12/20261227150000/6/55/25.jpg": "2026-12-28T00:00",
      "radar-fc/rasrf/2026-12/20261216150000/member/20261216180000/8/222/102.png": "2026-12-17T00:00",
    };
    for (const [key, t] of Object.entries(at)) expect(timeOfKey(key), key).toBe(t);
    expect(timeOfKey("unknown/x")).toBeNull();
  });

  it("tar の頭だけを読んで作り、2回目は読みに行かない。目録が長ければ、要る分だけ読み足す", async () => {
    const long = tarOf(FILES, { note: "x".repeat(200_000) });
    const first = await go("list", [tarOf(FILES), long]);
    expect(first.src.reads.map((r) => r.split(" ").slice(0, 2).join(" "))).toEqual(["head 1", "head 2", "head 2"]);
    const src = source([tarOf(FILES), long]);
    const second = await go("list", [], src, first.cache);
    expect(src.reads).toEqual([]);
    // 同じ物が2つの tar にあっても1つに数える
    expect(second.said).toEqual(["2026-11-27  chart:1 amedas:1 tanki:1", "2026-11-28  chart:1"]);
  });
});

describe("戻す練習", () => {
  // 2026-12-30：ひまわりの画像を控えに足したとき練習の道具に足し忘れ、2,184件が「知らない種類」になった。戻す手順は、練習が通らないと先へ進めない。
  it("控えの全部の種類を開ける（種類を足したら、ここに見本を足す）", async () => {
    const png = new Uint8Array(80);
    png.set([0x89, 0x50]);
    png.set([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82], 68);
    const jpg = new Uint8Array(200).fill(1);
    jpg.set([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 1, 0, 1, 0]);
    jpg.set([0xff, 0xd9], 198);
    const xml = new Uint8Array(gzipSync("<Report>"));
    const json = new Uint8Array(gzipSync("{}"));
    const pdf = enc.encode("%PDF-1");
    const samples: Record<string, [string, Uint8Array]> = {
      forecast: ["telegrams/forecast/2026-11/x.xml.gz", xml],
      warning: ["telegrams/warning/2026-11/x.xml.gz", xml],
      outlook: ["telegrams/warning-outlook/2026-12/x.xml.gz", xml],
      typhoon: ["telegrams/typhoon/2026-11/x.xml.gz", xml],
      longrange: ["telegrams/longrange/2026-11/x.xml.gz", xml],
      chart: [CHART, png],
      "chart-forecast": ["wxchart/forecast/2026-11/20261126185431_0_Z__C_010000_20261126120000_MET_CHT_JCIfsas24_x.png", png],
      radar: ["radar/hrpns/2026-11/20261126153000/8/222/102.png", png],
      rain: ["radar/rasrf/2026-11/20261126153000/immed/8/222/102.png", png],
      "rain-forecast": ["radar-fc/rasrf/2026-12/20261216150000/member/20261216180000/8/222/102.png", png],
      satellite: ["satellite/ir/2026-12/20261227150000/6/55/25.jpg", jpg],
      amedas: [AMEDAS, json],
      model: ["miss/model/2026-12/20261225T1800.json.gz", json],
      ensemble: ["miss/ensemble/2026-12/20261227T1800.json.gz", json],
      wind: ["miss/wind/2026-12/47893-2026-12-24.json.gz", json],
      tanki: [PDF, pdf],
      shukan: ["miss/shukan/2026-11/20261127T1540.pdf", pdf],
    };
    for (const { id } of KINDS as { id: string }[]) {
      const [key, data] = samples[id] ?? ["", new Uint8Array()];
      const why = (b: Uint8Array) => opens({ key, kind: id }, b, { get: async () => ({ body: b, arrayBuffer: async () => b.slice().buffer }) }).catch(String);
      expect(await why(data), id).toBeNull();
      expect(await why(data.slice(0, 4)), `${id}：切れた物`).not.toBeNull();
    }
  });
});

describe("取り出す", () => {
  it("その日の物だけを、置き場所の形で。解説資料は名指ししないと出さず、そう言う", async () => {
    const out = join(tmp(), "x");
    const { said } = await go(`get 2026-11-27 --out ${out}`);
    expect(readFileSync(join(out, CHART), "utf8")).toBe("chart");
    expect(existsSync(join(out, AMEDAS))).toBe(true);
    expect(existsSync(join(out, LATE))).toBe(false);
    expect(existsSync(join(out, PDF))).toBe(false);
    expect(said.join()).toContain("解説資料 1件は取り出していない");
    const named = join(tmp(), "x");
    const r = await go(`get 2026-11-27 --kind tanki --out ${named}`);
    expect(existsSync(join(named, PDF))).toBe(true);
    expect(r.said.join()).toContain("公開の場所に載せない");
  });

  it("tar の中の名前が切れていても、目録の正しい名前で書く（12/25 までの予想天気図）", () => {
    expect(filesOfTar(tarOf(FILES, { nameOf: (f) => f.key.slice(0, -1) })).map((f: F) => f.key)).toEqual(FILES.map((f) => f.key));
  });

  it("中身・数・大きさが目録と合わなければ止まる", async () => {
    const broken = FILES.map((f) => (f.key === CHART ? { ...f, data: enc.encode("chXrt") } : f));
    expect(() => filesOfTar(tarOf(broken))).toThrow("中身が目録とちがう");
    const t = tarOf(FILES);
    expect(() => filesOfTar(t.subarray(0, t.length - 1024 - 1024))).toThrow("ファイルの数が目録とちがう");
    const src = source([t]);
    src.whole = async () => t.subarray(0, 100);
    const out = join(tmp(), "x");
    await expect(go(`get 2026-11-27 --out ${out}`, [], src)).rejects.toThrow("大きさがちがう");
    expect(existsSync(out)).toBe(false);
  });

  it("目録の名前で、取り出す先の外へは書けない", () => {
    expect(() => filesOfTar(tarOf([file("wxchart/../../x.png", "wxchart_saved", "a")], { nameOf: () => "x" }))).toThrow("名前がおかしい");
    expect(() => filesOfTar(tarOf([file("/etc/x.png", "wxchart_saved", "a")], { nameOf: () => "x" }))).toThrow("名前がおかしい");
  });

  it("git の作業場所の中には取り出せない（記事の置き場や公開のリポジトリに紛れ込ませない）", async () => {
    const repo = tmp();
    mkdirSync(join(repo, ".git"));
    expect(() => safeOut(join(repo, "a", "b"))).toThrow("git の作業場所");
    await expect(go(`get 2026-11-27 --out ${join(repo, "a")}`)).rejects.toThrow("git の作業場所");
    // worktree では .git がファイル
    const tree = tmp();
    writeFileSync(join(tree, ".git"), "gitdir: x");
    expect(() => safeOut(tree)).toThrow("git の作業場所");
  });

  it("全部を戻すのは空の場所へだけ。解説資料も入り、一覧が付く", async () => {
    const out = tmp();
    await go(`restore --out ${out}`);
    expect(JSON.parse(readFileSync(join(out, "restore.json"), "utf8")).map((r: F) => r.key)).toEqual(FILES.map((f) => f.key).sort());
    expect(existsSync(join(out, PDF))).toBe(true);
    await expect(go(`restore --out ${out}`)).rejects.toThrow("空の場所");
    expect(readdirSync(out).length).toBeGreaterThan(0);
  });
});

describe("控えの読み方", () => {
  it("GitHub へは GET だけ（方法・送る中身を付けない）", async () => {
    const calls: string[][] = [];
    const src = githubSource(async (a: string[]) => {
      calls.push(a);
      if (a[0].includes("/assets?")) return JSON.stringify([{ id: 9, name: "b.tar", size: 1, state: "uploaded" }, { id: 8, name: "a.tar", size: 1, state: "uploaded" }, { id: 7, name: "c.tar", size: 1, state: "starter" }]);
      if (a[0].includes("/releases?")) return JSON.stringify([{ id: 1, tag_name: "archive-2026-11" }, { id: 2, tag_name: "other" }]);
      return Buffer.alloc(0);
    }, "o/r");
    const list = await src.assets();
    expect(list.map((a: { name: string }) => a.name)).toEqual(["a.tar", "b.tar"]); // 置きかけは入れない
    await src.head(list[0], 1024);
    await src.whole(list[0]);
    expect(calls.map((a) => a.at(-1))).toEqual(["repos/o/r/releases?per_page=100&page=1", "repos/o/r/releases/1/assets?per_page=100&page=1", "repos/o/r/releases/assets/8", "repos/o/r/releases/assets/8"]);
    expect(calls[2]).toContain("Range: bytes=0-1023");
    for (const flag of calls.flat().filter((x) => x.startsWith("-"))) expect(flag).toBe("-H");
  });

  it("控えの形でない tar と、分からない指定は断る", () => {
    expect(() => manifestOf(Buffer.from(tar([{ name: "x", data: enc.encode("a") }], 0)))).toThrow("控えの tar の形ではない");
    for (const bad of [["get", "2026-11-27"], ["get", "--out", "/x"], ["files"], ["list", "--kind", "photo"], ["list", "--from", "11/27"], ["get", "2026-11-27", "2026-11-28", "--out", "/x"], ["restore"]]) expect(() => args(bad), bad.join(" ")).toThrow();
  });
});

describe("一覧と控えの照らし（check）", () => {
  // 一覧の代わり：chart は 11/27 から毎日、typhoon は出たときだけ
  const list = {
    HOLDINGS: [
      { spans: [{ at: "archive", id: "chart", from: "2026-11-27", until: { lag: 1 } }, { at: "app", id: "x", from: "2000-01-01", until: { lag: 1 } }] },
      { sometimes: true, spans: [{ at: "archive", id: "typhoon", from: "2026-11-27", until: { lag: 1 } }] },
    ],
    endOf,
  };
  const at = (kind: string, ...days: string[]) => days.map((d) => ({ kind, at: `${d}T09:00` }));
  const typhoon = at("typhoon", "2026-11-27");
  it("始まり・途中の抜けがずれれば言う。きのうの分は、まだ無くてもよい", () => {
    expect(gapsOf([...at("chart", "2026-11-27", "2026-11-28"), ...typhoon], list, "2026-11-30")).toEqual([]);
    expect(gapsOf([...at("chart", "2026-11-27", "2026-11-29"), ...typhoon], list, "2026-12-01")).toEqual(["chart：控えに無い日 1（2026-11-28）"]);
    expect(gapsOf([...at("chart", "2026-11-26", "2026-11-27", "2026-11-28"), ...typhoon], list, "2026-11-30")).toEqual(["chart：始まりが一覧は 2026-11-27、控えは 2026-11-26"]);
    expect(gapsOf(typhoon, list, "2026-11-29")[0]).toContain("控えは 無い");
  });
  it("道具から動く（本物の一覧を読む）", async () => {
    const { result } = await go("check");
    expect(result).toContainEqual("wind：始まりが一覧は 2026-12-23、控えは 無い");
    process.exitCode = 0;
  });
});
