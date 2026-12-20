// WPE の型×要素の表（12/20 渡辺さん「登録から自動で作る」）。docs/wpe-kinds.md はこの試験が作る（npm run wpe-map）。手で直さない。
// 落とすもの：型の無い演算・登録に無い演算の型・要素の決まっていない変数・知らない型や要素・
//   WPE の外の場所（at）がもう無い（ファイルか export の名前が消えた・移った）・寄せる先の無い写し・文書と表の違い。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ELEMENT_OF_VAR, ELEMENTS, type Element, KINDS, type Kind, OP_KINDS, OP_MARK, OUTSIDE, OUTSIDE_ROLE } from "../../shared/wpe/kinds";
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

type Cell = string[];
function table(): Map<Kind, Map<Element, Cell>> {
  const t = new Map<Kind, Map<Element, Cell>>();
  const put = (k: Kind, e: Element, s: string) => {
    const row = t.get(k) ?? new Map<Element, Cell>();
    row.set(e, [...(row.get(e) ?? []), s]);
    t.set(k, row);
  };
  for (const op of OPS) for (const k of OP_KINDS[op.id] ?? []) for (const e of elsOfOp(op.id)) put(k, e, `${OP_MARK} \`${opName(op)}\``);
  for (const o of OUTSIDE) for (const k of o.kinds) for (const e of o.els) put(k, e, `${OUTSIDE_ROLE[o.role]} \`${o.at.split("#")[1]}\``);
  return t;
}

function kindsDoc(): string {
  const t = table();
  const els = Object.keys(ELEMENTS) as Element[];
  const rows = (Object.keys(KINDS) as Kind[]).map((k) => `| ${KINDS[k]} | ${els.map((e) => (t.get(k)?.get(e) ?? []).join("<br>") || "—").join(" | ")} |`);
  const outside = OUTSIDE.map((o) => `| ${OUTSIDE_ROLE[o.role]} | \`${o.at}\` | ${o.label} | ${o.kinds.map((k) => KINDS[k]).join("・")} | ${o.to ?? "—"} |`);
  return [
    "# WPE の型×要素の表",
    "",
    "`shared/wpe/kinds.ts`（演算の型・変数の要素・WPE の外の場所）と、演算の登録（`shared/wpe/registry.ts`）・意味の台帳（`shared/wpe/ledger.ts` の MEANINGS）から、",
    "試験（`test/wpe/kinds.test.ts`）が作る表（`npm run wpe-map`）。手で直さない。コードにあるものだけを並べる（作る候補は載せない）。",
    "",
    `${OP_MARK} WPE の演算　${OUTSIDE_ROLE.source} WPE の外の正本（1 か所、入口あり）　${OUTSIDE_ROLE.copy} 同じ種類の計算をもう一度している所（寄せる候補）　— まだ無い`,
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

  it("docs/wpe-kinds.md が表と同じ", () => {
    const now = kindsDoc();
    if (WRITE) writeFileSync(DOC, now);
    expect(readFileSync(DOC, "utf8")).toBe(now);
  });
});
