// わざと壊す一覧（test/wpe/breaks.json）が、今のコードと今の試験に当たるかを見る（試験は breaks-fresh.test.ts）。
// 一覧は npm run wpe-breaks で回すが、CI では走らない（1 件ごとに試験を 2 回走らせるので重い）。そのため、コードが動いても気づかず、
// 2026-12-23 に 111 件中 23 件が不合格になっていた（21 件は壊す所の文字が今のコードに無いか 2 か所、2 件は壊しても通った）。
// ここで見るのは「壊せる形か」まで：壊す所が 1 か所に決まる・走らせる試験がある・落ちるはずの試験の名前が今もある。
// 「壊したら本当に落ちるか」は見ない（npm run wpe-breaks で確かめる）。
import { parseAst } from "rolldown/parseAst";
import { type Node } from "./calcSites";

export interface Break {
  id: string;
  kind: string;
  file: string;
  from: string;
  to: string;
  tests: string[];
  expect: string;
}

const TEST_CALLS = new Set(["it", "test", "describe"]);

/** 呼び出しの頭の名前：it(…)・it.fails(…)・it.each(…)(…) はどれも it。 */
function headOf(n: Node | undefined): string | undefined {
  if (n?.type === "Identifier") return n.name as string;
  if (n?.type === "MemberExpression") return headOf(n.object as Node);
  if (n?.type === "CallExpression") return headOf(n.callee as Node);
  return undefined;
}

/**
 * 試験のファイルに書いてある名前（it・test・describe の 1 つ目の文字）。`${…}` の所は「…」にする。
 * 名前を表から組み立てる試験（`RS1 ${title}：${x.name}`・it(name, …)）があれば、組み立ての材料になりうるので、そのファイルの文字も足す。
 * コメントは読まない。
 */
export function titlesIn(path: string, src: string): string[] {
  const titles: string[] = [];
  const strings: string[] = [];
  let built = false;
  const visit = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(visit);
    if (!x || typeof x !== "object") return;
    const n = x as Node;
    if (n.type === "Literal" && typeof n.value === "string") strings.push(n.value);
    if (n.type === "CallExpression" && TEST_CALLS.has(headOf(n.callee as Node) ?? "")) {
      const a = (n.arguments as Node[])[0];
      if (a?.type === "Literal" && typeof a.value === "string") titles.push(a.value);
      else if (a?.type === "TemplateLiteral") {
        const parts = (a.quasis as { value: { cooked: string } }[]).map((q) => q.value.cooked);
        titles.push(parts.join("…"));
        if (parts.length > 1) built = true;
      } else if (a?.type === "Identifier" || a?.type === "MemberExpression") built = true;
    }
    for (const v of Object.values(n)) if (v && typeof v === "object") visit(v);
  };
  visit((parseAst(src, { lang: path.endsWith(".tsx") ? "tsx" : "ts" }, path) as unknown as { body: Node[] }).body);
  return built ? [...titles, ...strings] : titles;
}

/** 一覧の 1 件ごとの、今のコードに当たらないわけ。read はファイルの中身（無ければ null）。 */
export function staleBreaks(list: readonly Break[], read: (path: string) => string | null): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const titles = new Map<string, string[]>();
  for (const b of list) {
    const bad = (why: string) => out.push(`${b.id}：${why}`);
    if (seen.has(b.id)) bad("同じ id が 2 つある");
    seen.add(b.id);
    if (b.from === b.to) bad("壊す前と後が同じ（何も壊さない）");
    const src = read(b.file);
    if (src == null) bad(`壊すファイルが無い（${b.file}）`);
    else {
      const n = b.from ? src.split(b.from).length - 1 : 0;
      if (n !== 1) bad(`壊す所の文字が ${n} か所（1 か所のはず。${b.file}）`);
    }
    if (!b.tests.length) bad("走らせる試験が無い");
    const names: string[] = [];
    for (const t of b.tests) {
      const s = read(t);
      if (s == null) bad(`走らせる試験のファイルが無い（${t}）`);
      else names.push(...(titles.get(t) ?? titles.set(t, titlesIn(t, s)).get(t)!));
    }
    // 空の expect はどの名前にも合い、どの試験が落ちても合格になる。
    if (!b.expect) bad("落ちるはずの試験の名前（expect）が空");
    else if (!names.some((x) => new RegExp(b.expect).test(x))) bad(`落ちるはずの試験の名前「${b.expect}」が、走らせる試験に無い`);
  }
  return out;
}
