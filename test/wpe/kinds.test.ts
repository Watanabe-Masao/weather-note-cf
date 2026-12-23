// WPE の型×要素の表（12/20 渡辺さん「登録から自動で作る」）。docs/wpe-kinds.md はこの試験が作る（npm run wpe-map）。手で直さない。
// 落とすもの：型の無い演算・登録に無い演算の型・要素の決まっていない変数・知らない型や要素・
//   WPE の外の場所（at）がもう無い（ファイルか export の名前が消えた・移った）・寄せる先の無い写し・文書と表の違い。
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ELEMENT_OF_VAR, ELEMENTS, type Element, KINDS, type Kind, OP_ENTRIES, OP_KINDS, OP_MARK, OUTSIDE, OUTSIDE_ROLE, PLANNED, PLANNED_MARK } from "../../shared/wpe/kinds";
import { MEANINGS } from "../../shared/wpe/ledger";
import { MATERIALS } from "../../shared/wpe/map";
import { opName } from "../../shared/wpe/op";
import { OPS } from "../../shared/wpe/registry";

const ROOT = resolve(__dirname, "../..");
const DOC = resolve(ROOT, "docs/wpe-kinds.md");
const WRITE = !!process.env.WPE_MAP_WRITE;

/** 演算の要素：その演算を使う意味の変数（MEANINGS）と、演算の材料（needs）。 */
const elsOfOp = (id: string): Element[] => {
  const op = OPS.find((o) => o.id === id)!;
  const vars = [...MEANINGS.filter((m) => m.op.startsWith(`${id}@`)).map((m) => m.var), ...op.needs];
  return [...new Set(vars.map((v) => ELEMENT_OF_VAR[v]!))];
};

// ── 画面につながっているか（12/23）：アプリの入口から import をたどって届くファイル（読み込みを後にする import("…") も含む）。
const APP_ENTRY = resolve(ROOT, "src/main.tsx");
const fileOf = (from: string, spec: string): string | null => {
  const base = resolve(dirname(from), spec);
  for (const p of [base, `${base}.ts`, `${base}.tsx`, resolve(base, "index.ts"), resolve(base, "index.tsx")]) if (existsSync(p) && statSync(p).isFile()) return p;
  return null;
};
const importsOf = (file: string): { spec: string; names: string[] }[] => {
  const t = readFileSync(file, "utf8");
  const out: { spec: string; names: string[] }[] = [];
  for (const m of t.matchAll(/import\s+(?:type\s+)?(?:\{([^}]*)\}|[\w*\s,]+)?\s*(?:from\s*)?"(\.[^"]+)"/g)) out.push({ spec: m[2]!, names: (m[1] ?? "").split(",").map((x) => x.replace(/^\s*type\s+/, "").split(/\s+as\s+/)[0]!.trim()).filter(Boolean) });
  for (const m of t.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}\s*from\s*"(\.[^"]+)"/g)) out.push({ spec: m[2]!, names: m[1]!.split(",").map((x) => x.replace(/^\s*type\s+/, "").split(/\s+as\s+/)[0]!.trim()).filter(Boolean) });
  for (const m of t.matchAll(/import\(\s*"(\.[^"]+)"\s*\)/g)) out.push({ spec: m[1]!, names: [] });
  return out;
};
const REACH: ReadonlySet<string> = (() => {
  const seen = new Set<string>();
  const todo = [APP_ENTRY];
  while (todo.length) {
    const f = todo.pop()!;
    if (seen.has(f) || !/\.tsx?$/.test(f)) continue;
    seen.add(f);
    for (const i of importsOf(f)) {
      const g = fileOf(f, i.spec);
      if (g) todo.push(g);
    }
  }
  return seen;
})();
const rel = (f: string) => relative(ROOT, f);
const WPE_DIR = resolve(ROOT, "shared/wpe");
/** 演算を画面が使うファイル：届くファイルのうち、入口の名前を import するか、意味の id を文字で書くもの（WPE の中は数えない）。 */
const screenOfOp = (id: string): string[] => {
  const ids = MEANINGS.filter((m) => m.op.startsWith(`${id}@`)).map((m) => `"${m.id}"`);
  const names = OP_ENTRIES[id] ?? [];
  return [...REACH].filter((f) => !f.startsWith(WPE_DIR) && (importsOf(f).some((i) => i.names.some((n) => names.includes(n))) || ids.some((x) => readFileSync(f, "utf8").includes(x)))).map(rel).sort();
};
/** WPE の外の場所を画面が使うファイル：届くファイルのうち、その名前をその場所から import するもの。場所が src にあり届くなら、その場所も。 */
const screenOfOutside = (at: string): string[] => {
  const [file, name] = at.split("#") as [string, string];
  const def = resolve(ROOT, file);
  const users = [...REACH].filter((f) => importsOf(f).some((i) => fileOf(f, i.spec) === def && i.names.includes(name)));
  return [...new Set([...users, ...(def.startsWith(resolve(ROOT, "src")) && REACH.has(def) ? [def] : [])])].map(rel).sort();
};
const NO_SCREEN = "（画面なし）";
const where = (fs: string[]) => (fs.length === 0 ? NO_SCREEN.slice(1, -1) : fs.length <= 3 ? fs.map((f) => `\`${f}\``).join("<br>") : `${fs.slice(0, 3).map((f) => `\`${f}\``).join("<br>")}<br>ほか ${fs.length - 3}`);

type Cell = string[];
function table(): Map<Kind, Map<Element, Cell>> {
  const t = new Map<Kind, Map<Element, Cell>>();
  const put = (k: Kind, e: Element, s: string) => {
    const row = t.get(k) ?? new Map<Element, Cell>();
    row.set(e, [...(row.get(e) ?? []), s]);
    t.set(k, row);
  };
  const off = (fs: string[]) => (fs.length ? "" : NO_SCREEN);
  for (const op of OPS) for (const k of OP_KINDS[op.id] ?? []) for (const e of elsOfOp(op.id)) put(k, e, `${OP_MARK} \`${opName(op)}\`${off(screenOfOp(op.id))}`);
  for (const o of OUTSIDE) for (const k of o.kinds) for (const e of o.els) put(k, e, `${OUTSIDE_ROLE[o.role]} \`${o.at.split("#")[1]}\`${off(screenOfOutside(o.at))}`);
  for (const p of PLANNED) for (const k of p.kinds) for (const e of p.els) put(k, e, `${PLANNED_MARK} ${p.name}`);
  return t;
}

function kindsDoc(): string {
  const t = table();
  const els = Object.keys(ELEMENTS) as Element[];
  const rows = (Object.keys(KINDS) as Kind[]).map((k) => `| ${KINDS[k]} | ${els.map((e) => (t.get(k)?.get(e) ?? []).join("<br>") || "—").join(" | ")} |`);
  const outside = OUTSIDE.map((o) => `| ${OUTSIDE_ROLE[o.role]} | \`${o.at}\` | ${o.label} | ${o.kinds.map((k) => KINDS[k]).join("・")} | ${o.to ?? "—"} |`);
  const screen = [
    ...OPS.map((op) => `| ${OP_MARK} | \`${opName(op)}\` | ${where(screenOfOp(op.id))} |`),
    ...OUTSIDE.filter((o) => o.role === "source").map((o) => `| ${OUTSIDE_ROLE.source} | \`${o.at.split("#")[1]}\` | ${where(screenOfOutside(o.at))} |`),
  ];
  const planned = PLANNED.map((p) => `| ${PLANNED_MARK} | ${p.name} | ${p.label} | ${p.kinds.map((k) => KINDS[k]).join("・")}／${p.els.map((e) => ELEMENTS[e]).join("・")} | ${p.use} | ${p.decided} |`);
  return [
    "# WPE の型×要素の表",
    "",
    "`shared/wpe/kinds.ts`（演算の型・変数の要素・WPE の外の場所）と、演算の登録（`shared/wpe/registry.ts`）・意味の台帳（`shared/wpe/ledger.ts` の MEANINGS）から、",
    "試験（`test/wpe/kinds.test.ts`）が作る表（`npm run wpe-map`）。手で直さない。まだ作っていない型は、使い道と決めた日のあるもの（`PLANNED`）だけを載せる。",
    "",
    `${OP_MARK} WPE の演算　${OUTSIDE_ROLE.source} WPE の外の正本（1 か所、入口あり）　${OUTSIDE_ROLE.copy} 同じ種類の計算をもう一度している所（寄せる候補）　${PLANNED_MARK} まだ作っていない型（使い道が決まっている）　— まだ無い`,
    "",
    `${NO_SCREEN} は、作ってあるがアプリの画面からはまだ使っていないもの（アプリの入口 \`src/main.tsx\` から import をたどって決める）。`,
    "",
    `| 型 | ${els.map((e) => ELEMENTS[e]).join(" | ")} |`,
    `|---|${els.map(() => "---").join("|")}|`,
    ...rows,
    "",
    "## WPE の外の場所",
    "",
    `${OUTSIDE_ROLE.copy} は、寄せたらこの一覧から外す。場所（ファイルか export の名前）が消えたり移ったりすると、試験が落ちる。`,
    "",
    "| 印 | 場所 | 何か | 型 | 寄せる先 |",
    "|---|---|---|---|---|",
    ...outside,
    "",
    "## 画面につながっているか",
    "",
    "アプリの入口から import をたどって届くファイルのうち、演算の入口の名前（`OP_ENTRIES`）を import するか意味の id を書くファイル、正本の名前を import するファイル（3 つまで）。WPE の中（`shared/wpe/`）は数えない。",
    "",
    "| 印 | 演算・正本 | 使っている所 |",
    "|---|---|---|",
    ...screen,
    "",
    "## まだ作っていない型",
    "",
    `使い道（どの札・画面が要るか）と決めた日のあるものだけ（\`shared/wpe/kinds.ts\` の PLANNED）。作ったら、ここから外す（同じ名前の演算や場所ができると試験が落ちる）。作る順は工程表で持つ。`,
    "",
    "| 印 | 名前 | 何か | 型／要素 | 使い道 | 決めた日 |",
    "|---|---|---|---|---|---|",
    ...planned,
    "",
  ].join("\n");
}

describe("WPE の型×要素の表", () => {
  it("どの演算にも型がある（登録に無い演算の型は無い）", () => {
    expect(Object.keys(OP_KINDS).sort()).toEqual(OPS.map((o) => o.id).sort());
    for (const ks of Object.values(OP_KINDS)) {
      expect(ks.length).toBeGreaterThan(0);
      for (const k of ks) expect(KINDS).toHaveProperty(k);
    }
  });

  it("どの材料にも要素がある", () => {
    expect(Object.keys(ELEMENT_OF_VAR).sort()).toEqual(Object.keys(MATERIALS).sort());
    for (const e of Object.values(ELEMENT_OF_VAR)) expect(ELEMENTS).toHaveProperty(e);
  });

  it("WPE の外の場所は、今もそのファイルに export されている", () => {
    for (const o of OUTSIDE) {
      const [file, name] = o.at.split("#");
      const path = resolve(ROOT, file!);
      expect(existsSync(path), o.at).toBe(true);
      expect(readFileSync(path, "utf8"), o.at).toMatch(new RegExp(`export (async )?(function|const) ${name}\\b`));
      for (const k of o.kinds) expect(KINDS).toHaveProperty(k);
      for (const e of o.els) expect(ELEMENTS).toHaveProperty(e);
    }
    expect(new Set(OUTSIDE.map((o) => o.at)).size).toBe(OUTSIDE.length);
  });

  it("写しには寄せる先があり、正本には無い", () => {
    for (const o of OUTSIDE) expect(o.role === "copy" ? !!o.to : o.to === undefined, o.at).toBe(true);
  });

  it("演算の入口の名前は WPE の中で export されている（名前を変えたら OP_ENTRIES も直す）", () => {
    const wpe = (d: string): string[] => require("node:fs").readdirSync(d, { withFileTypes: true }).flatMap((e: { name: string; isDirectory(): boolean }) => (e.isDirectory() ? wpe(resolve(d, e.name)) : /\.ts$/.test(e.name) ? [resolve(d, e.name)] : []));
    const all = wpe(WPE_DIR).map((f) => readFileSync(f, "utf8")).join("\n");
    for (const [id, names] of Object.entries(OP_ENTRIES)) {
      expect(OP_KINDS, id).toHaveProperty(id);
      for (const n of names) expect(all, `${id} ${n}`).toMatch(new RegExp(`export (async )?(function|const) ${n}\\b`));
    }
  });

  it("画面のたどり方：入口から届き、届くファイルの中に今日のページと WPE の入口がある", () => {
    expect(REACH.size).toBeGreaterThan(50);
    expect(REACH.has(resolve(ROOT, "src/ui/todayAnswer/NearWords.tsx"))).toBe(true); // 後から読む import("…") もたどる
    expect(screenOfOp("agg.streak")).toContain("shared/claims/rainDry.ts"); // 今日のページ（NearWords.tsx）が読む
    expect(screenOfOutside("shared/usual.ts#usualOf").length).toBeGreaterThan(0);
  });

  it("まだ作っていない型：使い道と決めた日があり、作ったら外す", () => {
    const built = new Set([...OPS.map((o) => o.id), ...OUTSIDE.map((o) => o.at.split("#")[1]!), ...MEANINGS.map((m) => m.var)]);
    for (const p of PLANNED) {
      expect(p.use.trim(), p.name).not.toBe("");
      expect(p.decided.trim(), p.name).not.toBe("");
      for (const k of p.kinds) expect(KINDS).toHaveProperty(k);
      for (const e of p.els) expect(ELEMENTS).toHaveProperty(e);
      expect(built.has(p.name), `${p.name} はもうある：PLANNED から外す`).toBe(false);
    }
    expect(new Set(PLANNED.map((p) => p.name)).size).toBe(PLANNED.length);
  });

  it("docs/wpe-kinds.md が表と同じ", () => {
    const now = kindsDoc();
    if (WRITE) writeFileSync(DOC, now);
    expect(readFileSync(DOC, "utf8")).toBe(now);
  });
});
