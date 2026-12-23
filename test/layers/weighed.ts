// 重さの層の見張り（2026-12-24、5 つの層：事実・状態・重さ・見せ方・言葉。渡辺さん 12/24 3:54「札に出すかの線は重さの側へ」）。
//   置き場   … 重さ（shared/weight/）は、事実・状態・重さの線の表だけを読む。状態・WPE・事実・取得・札選びは重さを読まない
//   線の表   … shared/weight/lines.ts を読めるのは重さだけ（見せ方・言葉・札は線の数を持たない）
//   言葉     … 言葉は重さを型だけで読む（段の名前を受け取る。重さの関数を呼んで線を引き直さない）
//   重さの関数 … 外へ出す関数は 1 つだけを受け取る：状態 1 つ（Stated）を受け取り Weighed を返す関数か、
//               状態の答え 1 つを受け取り段の名前（真偽だけの欄）を返す関数。線の値（数・真偽・文字）を引数で渡せない
// 型を文字でなく構文の木で見る（handed.ts と同じ道具）。
import type { Node } from "../wpe/calcSites";
import { functionOf, homeOf, isHome, paramType, returnType, typeIs } from "./handed";
import { placeOf } from "./place";
import { type World, as, boundNames, code, nameOf } from "./world";

interface Found {
  file: string;
  line: number;
  what: string;
}
const STATED = "shared/stated.ts";
const WEIGHED = "shared/weighed.ts";
export const WEIGHT_LINES_FILE = "shared/weight/lines.ts";
const inWeight = (f: string) => placeOf(f) === "weight";
const edge = (from: string, to: string, kind: string, why: string): Found => ({ file: from, line: 0, what: `${why}：→ ${to}${kind === "type" ? "（型）" : ""}` });

/** 重さの置き場と、読んでよい向き。 */
export function weightPlace(w: World): Found[] {
  return w.graph.edges.flatMap((e) => {
    if (inWeight(e.from) && !["fact", "state", "weight"].includes(placeOf(e.to) ?? "")) return [edge(e.from, e.to, e.kind, "重さが、事実・状態・重さの線の表のほかを読む")];
    if (inWeight(e.to) && ["state", "wpe", "fact", "server", "select", "insights"].includes(placeOf(e.from) ?? "")) return [edge(e.from, e.to, e.kind, "重さより前の層が、重さを読む")];
    if (e.to === WEIGHT_LINES_FILE && !inWeight(e.from) && !e.from.startsWith("test/")) return [edge(e.from, e.to, e.kind, "重さの外が、重さの線の表を読む")];
    if (inWeight(e.to) && placeOf(e.from) === "words" && e.kind !== "type") return [edge(e.from, e.to, e.kind, "言葉が、重さを実行時に読む（段の名前は受け取った物を読む）")];
    return [];
  });
}

/** 状態 1 つ（Stated）を受け取り、Weighed（か無し）だけを返す関数か。 */
export function weighsOne(w: World, f: string, name: string): boolean {
  const fn = functionOf(w, f, name);
  if (!fn) return false;
  const home = (x: string) => homeOf(w, f, x);
  const ps = fn.params as Node[];
  return ps.length === 1 && typeIs(paramType(ps[0]!), home, (_, h) => isHome(h, STATED, "Stated"), false) && typeIs(returnType(fn), home, (_, h) => isHome(h, WEIGHED, "Weighed"), false);
}
/** このファイルの interface で、欄が全部真偽のもの（段の名前）か。 */
function namesOnly(w: World, f: string, t: Node): boolean {
  if (t.type !== "TSTypeReference" || homeOf(w, f, nameOf(t.typeName))) return false;
  const d = w.visits(f).find((v) => v.node.type === "TSInterfaceDeclaration" && nameOf(v.node.id) === nameOf(t.typeName))?.node;
  const fields = d && !((d.extends as Node[] | undefined) ?? []).length ? ((as(d.body).body as Node[] | undefined) ?? []) : [];
  return fields.length > 0 && fields.every((x) => x.type === "TSPropertySignature" && as(as(x.typeAnnotation).typeAnnotation).type === "TSBooleanKeyword");
}
/** 受け取る 1 つが、状態の答え（状態の層の型か、それをこのファイルで別名にした物）か。数・真偽・文字・線の表は通さない。 */
function stateAnswer(w: World, f: string, t: Node): boolean {
  if (t.type !== "TSTypeReference") return false;
  const h = homeOf(w, f, nameOf(t.typeName));
  if (h) return placeOf(h[0]) === "state";
  const d = w.visits(f).find((v) => v.node.type === "TSTypeAliasDeclaration" && nameOf(v.node.id) === nameOf(t.typeName))?.node;
  const a = as(d?.typeAnnotation);
  if (a.type !== "TSTypeReference") return false;
  const args = (as(a.typeArguments ?? a.typeParameters).params as Node[] | undefined) ?? [];
  return nameOf(a.typeName) === "Extract" && !homeOf(w, f, "Extract") && args.length === 2 && stateAnswer(w, f, args[0]!);
}

/** 重さのファイルが外へ出す物の形。 */
export function weightShape(w: World): Found[] {
  return w.files(/^shared\/weight\//).flatMap((f) =>
    w.visits(f).flatMap((v): Found[] => {
      const n = v.node;
      const bad = (what: string) => [{ file: f, line: v.line, what }];
      if (/^Export(All|Default)/.test(n.type ?? "")) return n.exportKind === "type" ? [] : bad(`丸ごと出す：${code(w, f, n)}`);
      if (n.type !== "ExportNamedDeclaration" || n.exportKind === "type") return [];
      const d = as(n.declaration);
      if (/^TS(Interface|TypeAlias)/.test(d.type ?? "")) return [];
      const names = d.type === "VariableDeclaration" ? (d.declarations as Node[]).flatMap((x) => boundNames(x.id).map(([b]) => b)) : d.type ? [nameOf(d.id)] : (n.specifiers as Node[]).filter((s) => s.exportKind !== "type").map((s) => nameOf(s.local));
      return names.flatMap((name) => {
        if (f === WEIGHT_LINES_FILE) return name === "WEIGHT_LINES" ? [] : bad(`線の表から、表でない ${name} を出す`);
        if (weighsOne(w, f, name)) return [];
        const fn = functionOf(w, f, name);
        if (!fn) return bad(`重さのファイルから、関数でない ${name} を出す`);
        const ps = fn.params as Node[];
        if (ps.length !== 1 || !stateAnswer(w, f, paramType(ps[0]!))) return bad(`${name} が、状態 1 つ（か状態の答え 1 つ）のほかを受け取る：（${ps.map((p) => code(w, f, p)).join("、")}）`);
        return namesOnly(w, f, returnType(fn)) ? [] : bad(`${name} が、段の名前（真偽だけの欄）でない物を返す`);
      });
    }),
  );
}
