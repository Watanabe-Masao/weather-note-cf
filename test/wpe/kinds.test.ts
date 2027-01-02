// WPE の型×要素の表（12/20 渡辺さん「登録から自動で作る」）。docs/wpe-kinds.md はこの試験が作る（npm run wpe-map）。手で直さない。
// 落とすもの：型の無い演算・登録に無い演算の型・要素の決まっていない変数・知らない型や要素・
//   型番の重なり・指す物の無い型番（番号や「型-対象」の付け忘れは落とさない）・
//   WPE の外の場所（at）がもう無い（ファイルか export の名前が消えた・移った）・寄せる先の無い写し・文書と表の違い。
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { BASIC_TYPES, ELEMENT_OF_VAR, ELEMENTS, type Element, KINDS, type Kind, OP_ENTRIES, OP_KINDS, OP_MARK, OUTSIDE, OUTSIDE_ROLE, PLANNED, PLANNED_MARK, TYPE_NOS } from "../../shared/wpe/kinds";
import { MEANINGS } from "../../shared/wpe/ledger";
import { MATERIALS } from "../../shared/wpe/map";
import { opName } from "../../shared/wpe/op";
import { OPS } from "../../shared/wpe/registry";
import { CONDITIONS, idOf, RANGES, readingOf, SUBJECTS, TYPE_IDS } from "../../shared/wpe/typeIds";
import { TH } from "../../shared/weatherThresholds";

const ROOT = resolve(__dirname, "../..");
const DOC = resolve(ROOT, "docs/wpe-kinds.md");
const WRITE = !!process.env.WPE_MAP_WRITE;

/** 演算の要素：その演算を使う意味の変数（MEANINGS）と、演算の材料（needs）。 */
const elsOfOp = (id: string): Element[] => {
  const op = OPS.find((o) => o.id === id)!;
  const vars = [...MEANINGS.filter((m) => m.op.startsWith(`${id}@`)).map((m) => m.var), ...op.needs];
  return [...new Set(vars.map((v) => ELEMENT_OF_VAR[v]!))];
};

// ── 画面につながっているか（12/23）：アプリの入口と、サーバーで決める札の出口から import をたどって届くファイル（読み込みを後にする import("…") も含む）。
const APP_ENTRY = resolve(ROOT, "src/main.tsx");
/** 同じ問いの答えを覚える。表は行ごとに全部のファイルをたどるので、そのつど読むと CI で 16〜31 秒かかり、30 秒の限りを越えた（2027-01-02）。走る間にファイルは変わらない。 */
const once = <T>(f: (key: string) => T) => {
  const kept = new Map<string, T>();
  return (key: string): T => {
    if (!kept.has(key)) kept.set(key, f(key));
    return kept.get(key)!;
  };
};
const textOf = once((file) => readFileSync(file, "utf8"));
const fileAt = once((base): string | null => {
  for (const p of [base, `${base}.ts`, `${base}.tsx`, resolve(base, "index.ts"), resolve(base, "index.tsx")]) if (existsSync(p) && statSync(p).isFile()) return p;
  return null;
});
const fileOf = (from: string, spec: string): string | null => fileAt(resolve(dirname(from), spec));
const importsOf = once((file): { spec: string; names: string[] }[] => {
  const t = textOf(file);
  const out: { spec: string; names: string[] }[] = [];
  for (const m of t.matchAll(/import\s+(?:type\s+)?(?:\{([^}]*)\}|[\w*\s,]+)?\s*(?:from\s*)?"(\.[^"]+)"/g)) out.push({ spec: m[2]!, names: (m[1] ?? "").split(",").map((x) => x.replace(/^\s*type\s+/, "").split(/\s+as\s+/)[0]!.trim()).filter(Boolean) });
  for (const m of t.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}\s*from\s*"(\.[^"]+)"/g)) out.push({ spec: m[2]!, names: m[1]!.split(",").map((x) => x.replace(/^\s*type\s+/, "").split(/\s+as\s+/)[0]!.trim()).filter(Boolean) });
  for (const m of t.matchAll(/import\(\s*"(\.[^"]+)"\s*\)/g)) out.push({ spec: m[1]!, names: [] });
  return out;
});
/** サーバーで決める札の出口（worker/src/cardDoor.ts）。札の文は画面に出るので、ここから使う型も「画面にある」と数える。 */
const CARD_ENTRY = resolve(ROOT, "worker/src/cardDoor.ts");
/** サーバーで計算した答えの出口（worker/src/answers/）。画面が /api/feel-today で受け取って描くので、ここから使う型も「画面にある」と数える（12/29）。 */
const ANSWER_ENTRY = resolve(ROOT, "worker/src/answers/feelCompare.ts");
const REACH: ReadonlySet<string> = (() => {
  const seen = new Set<string>();
  const todo = [APP_ENTRY, CARD_ENTRY, ANSWER_ENTRY];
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
  return [...REACH].filter((f) => !f.startsWith(WPE_DIR) && (importsOf(f).some((i) => i.names.some((n) => names.includes(n))) || ids.some((x) => textOf(f).includes(x)))).map(rel).sort();
};
/** WPE の外の場所を画面が使うファイル：届くファイルのうち、その名前をその場所から import するもの。場所が src にあり届くなら、その場所も。 */
const screenOfOutside = (at: string): string[] => {
  const [file, name] = at.split("#") as [string, string];
  const def = resolve(ROOT, file);
  const names = [name, ...(OUTSIDE.find((o) => o.at === at)?.via ?? [])];
  const users = [...REACH].filter((f) => importsOf(f).some((i) => fileOf(f, i.spec) === def && i.names.some((n) => names.includes(n))));
  return [...new Set([...users, ...(def.startsWith(resolve(ROOT, "src")) && REACH.has(def) ? [def] : [])])].map(rel).sort();
};
const NO_SCREEN = "（画面なし）";
const where = (fs: string[]) => (fs.length === 0 ? NO_SCREEN.slice(1, -1) : fs.length <= 3 ? fs.map((f) => `\`${f}\``).join("<br>") : `${fs.slice(0, 3).map((f) => `\`${f}\``).join("<br>")}<br>ほか ${fs.length - 3}`);

// ── 型番（12/26）：番号 → 指す物（演算・正本・候補）。
interface Numbered {
  mark: string;
  name: string;
  label: string;
  kinds: readonly Kind[];
  els: readonly Element[];
  screen: string;
}
const targetOf = (of: string): Numbered | null => {
  const onScreen = (fs: string[]) => (fs.length ? "あり" : "なし");
  const op = OPS.find((o) => o.id === of);
  if (op) return { mark: OP_MARK, name: `\`${opName(op)}\``, label: op.label, kinds: OP_KINDS[of] ?? [], els: elsOfOp(of), screen: onScreen(screenOfOp(of)) };
  const o = OUTSIDE.find((x) => x.role === "source" && x.at === of);
  if (o) return { mark: OUTSIDE_ROLE.source, name: `\`${o.at.split("#")[1]}\``, label: o.label, kinds: o.kinds, els: o.els, screen: onScreen(screenOfOutside(o.at)) };
  const p = PLANNED.find((x) => x.name === of && x.addTo === undefined);
  return p ? { mark: PLANNED_MARK, name: p.name, label: p.label, kinds: p.kinds, els: p.els, screen: "—" } : null;
};
const noOf = (of: string): string => TYPE_NOS.find((t) => t.of === of)?.no ?? "—";
/** 写しの寄せる先（「standing.rank@3・day.delta@1」や at）を番号で。決まっていなければ「—」。 */
const noOfTo = (to: string): string => to.split("・").map((x) => noOf(x.replace(/@\d+$/, ""))).filter((n) => n !== "—").join("・") || "—";

/** どの「型-対象」も使っていない計算（演算と WPE の外の正本）。載せ忘れもここに並ぶだけで、落とさない。 */
const special = (): string[] => {
  const used = new Set(TYPE_IDS.map((t) => t.by));
  return [
    ...OPS.filter((o) => !used.has(o.id)).map((o) => `| ${noOf(o.id)} | ${OP_MARK} | \`${opName(o)}\` | ${o.label} |`),
    ...OUTSIDE.filter((o) => o.role === "source" && !used.has(o.at)).map((o) => `| ${noOf(o.at)} | ${OUTSIDE_ROLE.source} | \`${o.at.split("#")[1]}\` | ${o.label} |`),
  ];
};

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
  const nos = TYPE_NOS.map((t) => {
    const x = targetOf(t.of);
    if (t.retired !== undefined) return `| ${t.no} | × | ${t.of} | やめた：${t.retired} | — | — |`;
    return `| ${t.no} | ${x?.mark} | ${x?.name} | ${x?.label} | ${x?.els.map((e) => ELEMENTS[e]).join("・")} | ${x?.screen} |`;
  });
  const outside = OUTSIDE.map((o) => `| ${o.role === "source" ? noOf(o.at) : "—"} | ${OUTSIDE_ROLE[o.role]} | \`${o.at}\` | ${o.label} | ${o.kinds.map((k) => KINDS[k]).join("・")} | ${o.to ?? "—"} | ${o.to ? noOfTo(o.to) : "—"} |`);
  const screen = [
    ...OPS.map((op) => `| ${noOf(op.id)} | ${OP_MARK} | \`${opName(op)}\` | ${where(screenOfOp(op.id))} |`),
    ...OUTSIDE.filter((o) => o.role === "source").map((o) => `| ${noOf(o.at)} | ${OUTSIDE_ROLE.source} | \`${o.at.split("#")[1]}\` | ${where(screenOfOutside(o.at))} |`),
  ];
  const planned = PLANNED.map((p) => `| ${p.addTo ? `${p.addTo} に足す` : noOf(p.name)} | ${PLANNED_MARK} | ${p.name} | ${p.label} | ${p.kinds.map((k) => KINDS[k]).join("・")}／${p.els.map((e) => ELEMENTS[e]).join("・")} | ${p.use} | ${p.decided} |`);
  return [
    "# WPE の型×要素の表",
    "",
    "`shared/wpe/kinds.ts`（演算の型・変数の要素・WPE の外の場所）と、演算の登録（`shared/wpe/registry.ts`）・意味の台帳（`shared/wpe/ledger.ts` の MEANINGS）から、",
    "試験（`test/wpe/kinds.test.ts`）が作る表（`npm run wpe-map`）。手で直さない。まだ作っていない型は、使い道と決めた日のあるもの（`PLANNED`）だけを載せる。",
    "",
    `${OP_MARK} WPE の演算　${OUTSIDE_ROLE.source} WPE の外の正本（1 か所、入口あり）　${OUTSIDE_ROLE.copy} 同じ種類の計算をもう一度している所（寄せる候補）　${PLANNED_MARK} まだ作っていない型（使い道が決まっている）　— まだ無い`,
    "",
    `${NO_SCREEN} は、作ってあるがアプリの画面からはまだ使っていないもの（アプリの入口 \`src/main.tsx\` と、サーバーで決める札の出口 \`worker/src/cardDoor.ts\`・計算した答えの出口 \`worker/src/answers/feelCompare.ts\` から import をたどって決める）。`,
    "",
    "## 型番の一覧",
    "",
    "計算を呼ぶときの番号（2026-12-26 渡辺さんが「順位-03」の形に決定。台帳は `shared/wpe/kinds.ts` の `TYPE_NOS`）。",
    "",
    "- 番号は「形の名前-2 けた」。一度付けたら、名前や計算の版が変わっても変えない。やめた型の番号も使い回さず、行にわけを残す。",
    "- 番号は候補の段階で付ける（あとからでもよい。無い物は「—」）。今ある型に数や一覧を足すだけの候補は、足す先の番号で言う（下の「まだ作っていない型」）。",
    "- 形が 2 つ以上ある型も、番号は主な形で 1 つだけ。気温・雨などの要素は番号に入れず、欄で見る。写し（◐）には付けず、寄せる先の番号で言う。",
    "",
    "| 番号 | 印 | 名前 | 何か | 要素 | 画面 |",
    "|---|---|---|---|---|---|",
    ...nos,
    "",
    "## 基本の型",
    "",
    "型は、答える問いだけを決める。気温・雨などの対象は型の外に置き、「続き型-対象」とつないで書く（2026-12-26 渡辺さん。台帳は `shared/wpe/kinds.ts` の `BASIC_TYPES`）。最低限にとどめ、型を足すときは台帳に 1 行足すだけにする。",
    "",
    "| 型 | 答える問い |",
    "|---|---|",
    ...Object.values(BASIC_TYPES).map((t) => `| ${t.name} | ${t.asks} |`),
    "",
    "## 型-対象の一覧",
    "",
    "対象は、項目・範囲・条件や向きを、この順につなぐ（台帳は `shared/wpe/typeIds.ts`）。型番は、どの計算を使うか。",
    "",
    "- 日付・地点と、計算して初めて決まる向き（上がった・下がった）は入れない。「高い側」は、雨なら多い、日照なら長い、と読む。",
    "- 「この時季」は最近5年の、年ごとの同じ月日の前後15日だけの呼び名。幅の違う物は「前後7日」「前後30日」と幅で呼ぶ（言葉の棚卸しをするまでの一旦の決め）。",
    "- つないで書けても、確かめていない対象に計算を使ってよいわけではない。",
    "",
    "| 型-対象 | 型番 | 機械が読む形 |",
    "|---|---|---|",
    ...TYPE_IDS.map((t) => `| ${readingOf(t)} | ${noOf(t.by)} | \`${idOf(t)}\` |`),
    "",
    "## 専用の計算",
    "",
    "上の一覧に出てこない計算。対象を替えて使い回す形ではない物で、型に入れなくてよい（新しく作って、まだ一覧に載せていない物もここに並ぶ）。",
    "",
    "| 型番 | 印 | 名前 | 何か |",
    "|---|---|---|---|",
    ...special(),
    "",
    "## 型×要素",
    "",
    `| 型 | ${els.map((e) => ELEMENTS[e]).join(" | ")} |`,
    `|---|${els.map(() => "---").join("|")}|`,
    ...rows,
    "",
    "## WPE の外の場所",
    "",
    `${OUTSIDE_ROLE.copy} は、寄せたらこの一覧から外す。場所（ファイルか export の名前）が消えたり移ったりすると、試験が落ちる。`,
    "",
    "| 番号 | 印 | 場所 | 何か | 型 | 寄せる先 | 寄せる先の番号 |",
    "|---|---|---|---|---|---|---|",
    ...outside,
    "",
    "## 画面につながっているか",
    "",
    "アプリの入口と、サーバーで決める札の出口から import をたどって届くファイルのうち、演算の入口の名前（`OP_ENTRIES`）を import するか意味の id を書くファイル、正本の名前を import するファイル（3 つまで）。WPE の中（`shared/wpe/`）は数えない。",
    "",
    "| 番号 | 印 | 演算・正本 | 使っている所 |",
    "|---|---|---|---|",
    ...screen,
    "",
    "## まだ作っていない型",
    "",
    `使い道（どの札・画面が要るか）と決めた日のあるものだけ（\`shared/wpe/kinds.ts\` の PLANNED）。作ったら、ここから外す（同じ名前の演算や場所ができると試験が落ちる）。作る順は工程表で持つ。`,
    "",
    "| 番号 | 印 | 名前 | 何か | 型／要素 | 使い道 | 決めた日 |",
    "|---|---|---|---|---|---|---|",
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
      for (const v of o.via ?? []) expect(readFileSync(path, "utf8"), `${o.at} via ${v}`).toMatch(new RegExp(`export (async )?(function|const) ${v}\\b`));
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
    expect(screenOfOutside("shared/claims/dayFlow.ts#flowStateOf").length).toBeGreaterThan(0); // サーバーで決める最高の札が使う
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

  it("型番：同じ番号は 1 つで、指す物がある（付け忘れは落とさない）", () => {
    const nos = TYPE_NOS.map((t) => t.no);
    expect(nos.filter((v, i, a) => a.indexOf(v) !== i)).toEqual([]);
    for (const t of TYPE_NOS) expect(t.retired !== undefined ? t.retired.trim() !== "" : targetOf(t.of) !== null, `${t.no} ${t.of}`).toBe(true);
  });

  it("型-対象：書いてある部品は表の id で、同じ並び・同じ読みは 1 つ（載せ忘れは落とさない）", () => {
    for (const t of TYPE_IDS) {
      expect(OPS.some((o) => o.id === t.by) || OUTSIDE.some((o) => o.at === t.by), `${idOf(t)}：計算 ${t.by} が無い`).toBe(true);
      expect(SUBJECTS, idOf(t)).toHaveProperty([t.item]);
      for (const w of t.with) expect(CONDITIONS, idOf(t)).toHaveProperty([w]);
    }
    expect(TYPE_IDS.map(idOf).filter((v, i, a) => a.indexOf(v) !== i)).toEqual([]);
    expect(TYPE_IDS.map(readingOf).filter((v, i, a) => a.indexOf(v) !== i)).toEqual([]);
  });

  it("対象の部品：1 つの呼び名が指す物は 1 つ。線の呼び名の数は、線の台帳と同じ", () => {
    for (const t of [RANGES, CONDITIONS, SUBJECTS] as const) {
      const names = Object.values(t);
      expect(names.filter((v, i, a) => a.indexOf(v) !== i)).toEqual([]);
    }
    for (const [id, th] of Object.entries(TH)) if (id in CONDITIONS) expect(CONDITIONS[id]!.startsWith(`${th.value}${th.unit}`), id).toBe(true);
  });

  it("今ある型に足すだけの候補は、使っている番号を指す", () => {
    const live = TYPE_NOS.filter((t) => t.retired === undefined).map((t) => t.no);
    for (const p of PLANNED) if (p.addTo !== undefined) expect(live, p.name).toContain(p.addTo);
  });

  it("docs/wpe-kinds.md が表と同じ", () => {
    const now = kindsDoc();
    if (WRITE) writeFileSync(DOC, now);
    expect(readFileSync(DOC, "utf8")).toBe(now);
  });
});
