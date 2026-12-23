// まだ違反が残っている層の決まり（読み方は rules.ts）。違反の一覧が、これから直す所の一覧になる。
// 違反が 0 になった決まりは rules.ts へ、その壊し方は breaks.ts へ移す。例外の一覧は作らない。
import { ROW_ITEMS } from "../../shared/ids/items";
import type { Node } from "../wpe/calcSites";
import { placeOf } from "./place";
import { type Rule, isEdgeSearch, each, edges, at, is, inToday, screens, CALC, EQUAL, RELATION, calcOf, lineOf, toolReads, JA, SAYS, isLog, decides, isLine, answersIn, answersAcross, once } from "./rules";
import { type Visit, as, bare, carriesAcross, code, inType, isText, lastName, nameOf, textOf } from "./world";

/** 状態の側で、日本語を書いてよい欄：わけ・出どころ・人が読む説明。 */
const NOTE_KEYS = /^(says|source|SOURCE|note|reason|MISS_WORD)$|[wW]hy$|_WHY$|^why$/;
const isNote = (v: Visit) => isLog(v) || v.up.some((u) => (u.type === "Property" && NOTE_KEYS.test(nameOf(u.key))) || (["VariableDeclarator", "FunctionDeclaration"].includes(u.type ?? "") && NOTE_KEYS.test(nameOf(u.id))) || (u.type === "CallExpression" && ["no", "refuse"].includes(nameOf(u.callee))));

/** 行と比べの、気象の値の欄。 */
const VALUES = new Set([...Object.keys(ROW_ITEMS.day), ...Object.keys(ROW_ITEMS.hour), "v"]);
const isValue = (field: string, whole: string) => VALUES.has(field) && !/^(Math|styles?)\./.test(whole);

const valuesAcross = once((w) => carriesAcross(w, screens(w), () => isValue, false));
/** 同じ欄を変数で引いた 2 つの値（a[k] と b[k]）。 */
const sameField = (a: unknown, b: unknown) => { const [x, y] = [bare(a), bare(b)]; return [x, y].every((n) => n.type === "MemberExpression" && n.computed && bare(n.property).type === "Identifier") && nameOf(as(x).property) === nameOf(as(y).property) && nameOf(as(x).object) !== nameOf(as(y).object); };

/** 見出しの欄。ここに直に置いた言葉は、いつも同じ札の名前とみる（条件で選んだ物・値を差し込んだ物は、欄によらず当たる）。 */
const HEAD_KEYS = /^(label|title|name|heading|ariaLabel|unit)$/;
/** 画面の中で、鍵で引いている表（HOW[state] の HOW）と、条件で選んだり文につないだりしている変数の名前。中の言葉も、データで変わる言葉とみる。 */
const looked = once((w) => new Set(screens(w).flatMap((f) => w.visits(f).flatMap((v) => { const n = v.node; return n.type === "Identifier" && !inType(v) && as(v.up[0]).type !== "Property" && !(as(v.up[0]).type === "MemberExpression") && isMade(v, new Set()) ? [String(n.name)] : (n.type === "MemberExpression" && n.computed && bare(n.property).type !== "Literal" && bare(n.object).type === "Identifier" ? [nameOf(n.object)] : []); }))));
/** 押す物（ボタン）の中か。 */
const isPressed = (v: Visit) => v.up.some((u) => u.type === "JSXElement" && (as(as(u.openingElement).name).name === "button" || (as(u.openingElement).attributes as Node[]).some((a) => a.type === "JSXAttribute" && as(a.name).name === "onClick")));
/** 関数から 2 か所以上で返しているか（どれを返すかを選んでいる）。 */
const picks = (up: Node[], fn: Node) => { let n = 0; const walk = (x: unknown): void => { if (!x || typeof x !== "object") return; if (Array.isArray(x)) return x.forEach(walk); const y = as(x); if (/Function/.test(y.type ?? "")) return; if (y.type === "ReturnStatement" && y.argument) n++; Object.entries(y).forEach(([k, z]) => k !== "type" && walk(z)); }; walk(as(fn.body).body); return n > 1 && up.some((u) => u.type === "ReturnStatement"); };
/** データで変わる言葉か：値を差し込む・ほかの物とつなぐ・条件や表で選ぶ。語は見ない。関数に並べて渡した言葉（f(v, ["長い", "短い"])）は追えない。 */
function isMade(v: Visit, tables: ReadonlySet<string>): boolean {
  if (isPressed(v)) return false;
  let from = v.node;
  let elements = 0;
  if (from.type === "TemplateLiteral" && (from.expressions as Node[]).length) return true;
  for (const [i, u] of v.up.entries()) {
    if (u.type === "ConditionalExpression" && u.test !== from) return true;
    if (u.type === "LogicalExpression" && u.right === from) return true;
    if (u.type === "BinaryExpression" && u.operator === "+" && !(isText(u.left) && isText(u.right) && bare(u.left).type === "Literal" && bare(u.right).type === "Literal")) return true;
    if (u.type === "BinaryExpression" && u.operator !== "+") return false; // 比べる相手の文字
    if (u.type === "TemplateLiteral" || (u.type === "MemberExpression" && u.computed && u.object === from)) return true;
    if (["IfStatement", "SwitchCase"].includes(u.type ?? "") && u.test !== from) return true;
    if (u.type === "JSXElement" || u.type === "JSXFragment") {
      const mixed = (u.children as Node[]).some((c) => c.type === "JSXExpressionContainer" && !["JSXEmptyExpression", "Literal"].includes(as(c.expression).type ?? "") && !/^JSX/.test(bare(c.expression).type ?? ""));
      if (from.type === "JSXText" && mixed) return true;
      if (++elements > 1) return false; // 選んだのは面であって、この言葉ではない
    }
    if (u.type === "JSXAttribute" || (u.type === "Property" && HEAD_KEYS.test(nameOf(u.key)))) return false;
    if (u.type === "VariableDeclarator") return tables.has(nameOf(u.id));
    if (/Function/.test(u.type ?? "")) return picks(v.up.slice(0, i), u);
    from = u;
  }
  return false;
}
/** 向きを表す矢印と符号：それだけの文字か、すぐ後ろに値を差し込む形。前に値がある「20+」や日付の区切りは入らない。 */
const SIGN = /[↑↓↗↘⬆⬇⇧⇩▲▼△▽]\s*(＿|$)|(^|[^\d\w＿])[+＋−±]\s*(＿|$)/;

export const PENDING: readonly Rule[] = [
  {
    id: "words.reads",
    says: "言葉の層が実行時に読むのは、言葉の層の中と、名前で決めた書き方の道具だけ",
    status: "decided",
    find: (w) => toolReads(w, at(w, "words"), (to) => is(to, "words")),
  },
  { id: "words.calc", says: "言葉の層の中で数の計算をしない（認めた道具と、文字をつなぐことだけ）", status: "decided", find: (w) => at(w, "words").flatMap((f) => calcOf(w, f)) },
  { id: "words.line", says: "言葉の層の中に線と判断を置かない（大小・数との一致・数の直書き）。状態の名前との一致だけで文を選ぶ", status: "draft", find: (w) => at(w, "words").flatMap((f) => lineOf(w, f)) },
  { id: "select.reads", says: "札選びは言葉の層を読まない（型も）。状態と条件で選び、選んだ札に言葉を付けるのはその後", status: "draft", find: (w) => edges(w, (e) => is(e.from, "select") && is(e.to, "words")) },
  {
    id: "state.sentence",
    says: "状態の側（主張・X1）は文を持たない（日本語を書いてよいのは、わけ・出どころ・説明の欄、例外の文、届いた物の確かめだけ）",
    status: "decided",
    find: (w) => each(w, at(w, "state"), (v, f) => { const t = textOf(v); const p = as(v.up[0]); const checks = f === "shared/x1/wire.ts" && p.type === "ReturnStatement"; return t != null && JA.test(t) && !isNote(v) && !checks && !(p.type === "BinaryExpression" && EQUAL.has(String(p.operator))) ? `「${t.slice(0, 60)}」` : null; }),
  },
  { id: "state.wordBounds", says: "状態の側（主張・X1）は、言葉の境目 WORD_BOUNDS を使わない。重さの線は状態の側の表に置く", status: "draft", find: (w) => each(w, at(w, "state"), (v) => ((v.node.type === "ImportSpecifier" ? nameOf(v.node.imported) : v.node.type === "MemberExpression" ? lastName(v.node) : "") === "WORD_BOUNDS" ? "WORD_BOUNDS を使う" : null)) },
  {
    id: "screen.calc",
    says: "今日のページは、X1 の差の計算と WPE の内部を呼ばない（直にも、shared の別のファイルを挟んでも）",
    status: "decided",
    find: (w) => {
      const seen = new Set(screens(w));
      const runtime = w.graph.edges.filter((e) => e.kind === "runtime");
      for (const f of seen) for (const e of runtime) if (e.from === f && (placeOf(e.to) === "fact" || (e.to.startsWith("shared/") && placeOf(e.to) == null))) seen.add(e.to);
      return edges(w, (e) => e.kind === "runtime" && seen.has(e.from) && CALC.test(e.to));
    },
  },
  { id: "screen.diff", says: "今日のページは、気象の値どうしを自分で引いたり比べたりしない（向きと差は状態の側が決める）", status: "draft", find: (w) => screens(w).flatMap((f) => { const on = valuesAcross(w)(f); return each(w, [f], (v) => { const n = v.node; return !inType(v) && n.type === "BinaryExpression" && !isText(n) && !isEdgeSearch(v) && (n.operator === "-" || RELATION.has(String(n.operator)) || EQUAL.has(String(n.operator))) && ((on(n.left) && on(n.right)) || sameField(n.left, n.right)) ? code(w, f, n) : null; }); }) },
  { id: "screen.byAnswer", says: "今日のページと札は、言葉の答えの中身（文・id・差し込んだ物）で判断しない。描くだけ", status: "decided", find: (w) => [...at(w, "words"), ...screens(w)].flatMap((f) => { const on = f.startsWith("src/") ? answersAcross(w)(f) : answersIn(w, f); return decides(w, f, on, (v) => f.startsWith("src/") && isLine(v, on)); }) },
  { id: "screen.sentence", says: "今日のページは、向きや大小を言う文を自分で作らない（言葉の正本から受け取る）", status: "decided", find: (w) => each(w, screens(w), (v) => { const t = textOf(v); return t != null && SAYS.test(t) && !isLog(v) ? `「${t.trim().slice(0, 60)}」` : null; }) },
  {
    id: "screen.words",
    says: "今日のページは、データで変わる日本語（値を差し込む文・条件で選ぶ言葉）を自分で作らない。いつも同じ見出し・説明と、押す物の名前は後で決める（12/24 渡辺さん「先に気象の文だけ」）",
    status: "decided",
    find: (w) => { const tables = looked(w); return each(w, screens(w), (v) => { const t = textOf(v); return t != null && JA.test(t) && !SAYS.test(t) && !isLog(v) && isMade(v, tables) ? `「${t.trim().slice(0, 60)}」` : null; }); },
  },
  { id: "screen.sign", says: "今日のページは、矢印と符号（↑ ↓ + −）を自分で付けない。文と同じに、向きは状態の側から、書き方は言葉の層から受け取る（12/24 渡辺さん）", status: "decided", find: (w) => each(w, screens(w), (v, f) => { const t = textOf(v); return t != null && SIGN.test(t) ? `「${t.trim()}」：${code(w, f, v.up[0] as Node)}` : null; }) },
  { id: "elsewhere.sentence", says: "今日のページが読む shared のうち、言葉の層の外（insights など）で、向きや大小を言う文を作らない", status: "draft", find: (w) => each(w, at(w, "insights", "fact").filter((f) => inToday(w, f)), (v) => { const t = textOf(v); return t != null && SAYS.test(t) && !isLog(v) ? `「${t.trim().slice(0, 60)}」` : null; }) },
];
