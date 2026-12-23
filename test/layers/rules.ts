// 層の決まりの見張り：決まりごとに、破っている所を構文木から集める（2026-12-23 渡辺さん「守らないと実装が通らない形に」「まず全部壊す」）。
// 今ある違反を例外の一覧に載せて緑にしない。違反はそのまま作業の一覧になる（docs の一覧でなく、試験が出す）。
//   decided … 渡辺さんが決めたことから決まる（ロジックは言葉に依存しない・札を決める所と描く所を分ける・守らないと通らない）
//   draft   … 層の分け方（事実・状態・見せ方・言葉）と根拠の持ち方の答えで形が変わる案
// 見ないもの：意味の正しさ、一覧に無い言い換え、変数の名前を変えて運んだ値の出どころ。
import { type Edge, type Graph, analyzeFile } from "../structure/graph";
import { type Node, sourceFiles } from "../wpe/calcSites";
import { parseAst } from "rolldown/parseAst";
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { TODAY_CARDS } from "../../shared/todaySelect";
import { type Area, layerScope } from "./scope";

/** 違反に付ける印。区分は scope.ts の答え。対象は、今日のページだけが読む物と、ほかの画面も読む物（直すとほかにも響く）に分ける。 */
export type Scope = Area | "common" | "unlinked";
export const SCOPE_NAME: Record<Scope, string> = { target: "対象（今日だけ）", common: "対象（ほかの画面と共通）", later: "いずれ移行する例外", undecided: "区分が未定", outside: "対象外", unlinked: "画面につながっていない" };
export function scopeOf(g: Graph): (file: string) => Scope {
  const s = layerScope(g);
  return (f) => {
    const a = s.areaOf(f) ?? "unlinked";
    return a === "target" && s.pagesOf(f).length > 1 ? "common" : a;
  };
}

export type Status = "decided" | "draft";
export interface Violation {
  rule: string;
  file: string;
  line: number;
  what: string;
  scope: Scope;
}
export interface Rule {
  id: string;
  says: string;
  status: Status;
  find: (w: World) => Omit<Violation, "rule" | "scope">[];
}

// ---- 読む物（本物のファイルか、壊した写し）

/** 見張りの試験（緩めると守りが消えるもの）。 */
export const GUARDS = [
  "test/words/direction.test.ts",
  "test/words/today-select.test.ts",
  "test/layers/layers.test.ts",
  "test/layers/breaks.test.ts",
  "test/layers/scope.test.ts",
  "test/wpe/breaks-fresh.test.ts",
  "test/structure/structure.test.ts",
  "test/structure/file-size.test.ts",
  "test/wpe/front-imports.test.ts",
  "test/wpe/boundary.test.ts",
  "test/wpe/thresholds-watch.test.ts",
  "test/wpe/calc-sites.test.ts",
  "test/quality/near-same-word.test.ts",
  "test/quality/usual-word.test.ts",
  "test/ids/no-source-reading.test.ts",
];
export type Sources = ReadonlyMap<string, string>;
export function realSources(): Map<string, string> {
  const files = ["src", "shared", "worker/src"].flatMap((r) => sourceFiles(r)).map((f) => relative(".", f));
  return new Map([...files, ...GUARDS].sort().map((f) => [f, readFileSync(f, "utf8")]));
}

export interface Visit {
  node: Node;
  /** 外側のノード（近い順）。 */
  up: Node[];
  line: number;
}
export interface World {
  src: Sources;
  graph: Graph;
  scope: (f: string) => Scope;
  files: (re: RegExp) => string[];
  visits: (f: string) => Visit[];
}

const visitCache = new Map<string, Visit[]>();
const factCache = new Map<string, ReturnType<typeof analyzeFile>>();
const cached = <T>(m: Map<string, T>, k: string, make: () => T): T => m.get(k) ?? (m.set(k, make()), m.get(k)!);

function visitsOf(path: string, src: string): Visit[] {
  const ast = parseAst(src, { lang: path.endsWith(".tsx") ? "tsx" : "ts" }, path) as unknown as Node;
  const starts = [0];
  for (let i = 0; i < src.length; i++) if (src.charCodeAt(i) === 10) starts.push(i + 1);
  const lineAt = (p: number) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid]! <= p) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
  const out: Visit[] = [];
  const walk = (n: unknown, up: Node[]): void => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach((x) => walk(x, up));
    const node = n as Node;
    const isNode = typeof node.type === "string";
    if (isNode) out.push({ node, up, line: lineAt(node.start ?? 0) });
    const inner = isNode ? [node, ...up] : up;
    for (const [k, v] of Object.entries(node)) if (k !== "start" && k !== "end" && k !== "type") walk(v, inner);
  };
  walk(ast, []);
  return out;
}

export function worldOf(src: Sources): World {
  const app = [...src.keys()].filter((f) => !f.startsWith("test/"));
  const known = new Set(app);
  const edges: Edge[] = [];
  const unresolved: Graph["unresolved"] = [];
  const facts: Graph["facts"] = {};
  for (const f of app) {
    const r = cached(factCache, `${f}\n${src.get(f)!}`, () => analyzeFile(f, src.get(f)!, known));
    edges.push(...r.edges);
    unresolved.push(...r.unresolved.map((spec) => ({ from: f, spec })));
    facts[f] = r.facts;
  }
  const graph: Graph = { files: app, edges, unresolved, facts };
  return { src, graph, scope: scopeOf(graph), files: (re) => app.filter((f) => re.test(f)), visits: (f) => cached(visitCache, `${f}\n${src.get(f)!}`, () => visitsOf(f, src.get(f)!)) };
}

// ---- 構文木の小道具

const as = (n: unknown) => (n ?? {}) as Node;
const nameOf = (n: unknown): string => {
  const x = as(n);
  if (x.type === "Identifier") return String(x.name);
  if (x.type === "MemberExpression") return `${nameOf(x.object)}.${x.computed ? "[]" : nameOf(x.property)}`;
  if (x.type === "ChainExpression") return nameOf(x.expression);
  return "";
};
const isNumber = (n: unknown): boolean => {
  const x = as(n);
  return (x.type === "Literal" && typeof x.value === "number") || (x.type === "UnaryExpression" && x.operator === "-" && isNumber(x.argument));
};
const isText = (n: unknown): boolean => {
  const x = as(n);
  return (x.type === "Literal" && typeof x.value === "string") || x.type === "TemplateLiteral";
};
/** 下のどこかに当たるノードがあるか。 */
const has = (n: unknown, hit: (x: Node) => boolean): boolean => {
  if (!n || typeof n !== "object") return false;
  if (Array.isArray(n)) return n.some((x) => has(x, hit));
  if (hit(n as Node)) return true;
  return Object.entries(n as Node).some(([k, v]) => k !== "start" && k !== "end" && has(v, hit));
};
const code = (w: World, f: string, n: Node) => w.src.get(f)!.slice(n.start as number, n.end as number).replace(/\s+/g, " ").slice(0, 90);
/** 文字（型の中と import の先を除く）。テンプレートは ＿ でつなぐ。 */
const textOf = (v: Visit): string | null => {
  if (v.up.some((u) => /^TS.*(Type|Keyword)/.test(u.type ?? "") || /^(Import|Export(All|Named))Declaration$/.test(u.type ?? "") && u.source === v.node)) return null;
  if (v.node.type === "Literal" && typeof v.node.value === "string") return v.node.value;
  if (v.node.type === "JSXText") return String(v.node.value);
  if (v.node.type === "TemplateLiteral") return (v.node.quasis as Node[]).map((q) => as(q.value).cooked as unknown as string).join("＿");
  return null;
};
const each = (w: World, files: string[], f: (v: Visit, file: string) => string | null) =>
  files.flatMap((file) => w.visits(file).flatMap((v) => { const what = f(v, file); return what == null ? [] : [{ file, line: v.line, what }]; }));
const edges = (w: World, from: RegExp, bad: (e: Edge) => boolean) =>
  [...new Set(w.graph.edges.filter((e) => from.test(e.from) && bad(e)).map((e) => `${e.from}\n→ ${e.to}${e.kind === "type" ? "（型）" : ""}`))].map((x) => ({ file: x.split("\n")[0]!, line: 0, what: x.split("\n")[1]! }));

// ---- 層の場所

const WORDS = /^shared\/words\//;
/** 言葉を選ぶ仕組み（条件の組み合わせ・縮退・差し込み）。気象の値を持たないので、計算と線の決まりは当てない。 */
const WORDS_ENGINE = ["shared/words/rule.ts", "shared/words/fallback.ts", "shared/words/verdict.ts"];
const wordFiles = (w: World) => w.files(WORDS).filter((f) => !WORDS_ENGINE.includes(f));
const STATE = /^shared\/(claims|x1|wpe)\//;
const SELECT = /^shared\/todaySelect\.ts$/;
/** 言葉の層が実行時に読んでよい外の物：日付の足し引き、数の書き方、季節の暦、「ふつう」の言葉の名前。 */
const WORDS_READ = ["shared/dates.ts", "shared/numbers.ts", "shared/seasonCalendar.ts", "shared/usual.ts"];
/** 言葉を作る、言葉の層の外の場所。 */
const OTHER_WORDS = /^shared\/(insights\/|weatherWords\.ts$|reviewText\.ts$|recent\.ts$|rainAsOf\.ts$)/;
/** 計算の入口と内部（画面が直に呼ばない物）。公開の入口と、札の主張・状態は除く。 */
const CALC = /^shared\/(wpe\/(?!public\.ts$|publicPeriod\.ts$)|x1\/(question|claim)\.ts$)/;
const inToday = (w: World, f: string) => ["target", "common"].includes(w.scope(f));
const screens = (w: World) => w.files(/^src\//).filter((f) => inToday(w, f));

/** 向き・大小・続きを言う文字：「〜より高い」の文、「高い」「低く」だけの切れはし（つなぐと文になる）、上がる・下がる・続いて など。
 *  「少なくとも」（下限の言い方）、「いちばん多いのは」（場所を指す）、暑い・寒い（体の感じの選択肢）は向きの文に数えない。 */
const SAYS = /より.*(高|低|多|少な(?!くとも)|強|弱|長|短)|^(より)?(高|低|多|少な)(い|く|かった)$|(上が|下が)(る|り|って|った)|続いて|並びました|下回|上回/;
/** 「ほぼ同じ」の言い換え。ここに無い言い方は見つけられない。「平年と同じくらい」は季節の札の決めた言い方（別の線）なので入れない。 */
const NEAR = /(ほとんど|だいたい|おおむね|あまり|たいして|さほど)(同じ|変わ)|ほぼ(変わ|等し|一致)|大差/;
/** 言葉の答えの欄。 */
const ANSWER = new Set(["bindings", "wordId", "text", "forms"]);
const readsAnswer = (n: unknown) => has(n, (x) => x.type === "MemberExpression" && !x.computed && ANSWER.has(nameOf(x.property)));
const REL = new Set(["<", ">", "<=", ">="]);
const ARITH = new Set(["-", "*", "/", "%", "**"]);
const EQ = new Set(["===", "!==", "==", "!="]);

export const RULES: readonly Rule[] = [
  {
    id: "words.reads",
    says: "言葉の層が実行時に読むのは、言葉の層の中と、書き方の部品（日付・数の書き方・季節の暦・「ふつう」の名前）だけ",
    status: "decided",
    find: (w) => edges(w, WORDS, (e) => e.kind === "runtime" && !WORDS.test(e.to) && !WORDS_READ.includes(e.to)),
  },
  {
    id: "words.rawRow",
    says: "言葉の層は、元の行（shared/types）を型でも読まない。受け取るのは主張か状態",
    status: "decided",
    find: (w) => edges(w, WORDS, (e) => e.to === "shared/types.ts"),
  },
  {
    id: "words.calc",
    says: "言葉の層の中で計算しない（引く・掛ける・割る・余り・数を足す・Math・reduce）",
    status: "decided",
    find: (w) =>
      each(w, wordFiles(w), ({ node, up }, f) => {
        if (node.type === "BinaryExpression") {
          if (as(up[0]).type === "BinaryExpression" && ARITH.has(String(as(up[0]).operator))) return null; // 1 つの式は 1 件（外側だけ）
          const op = String(node.operator);
          const index = as(up[0]).type === "MemberExpression" && as(up[0]).computed && as(up[0]).property === node; // xs[xs.length - 1] は並びの端を取るだけ
          const adds = op === "+" && !isText(node.left) && !isText(node.right) && (isNumber(node.left) || isNumber(node.right));
          return !index && (ARITH.has(op) || adds) ? code(w, f, node) : null;
        }
        if (node.type !== "CallExpression") return null;
        const callee = nameOf(node.callee);
        return /^Math\./.test(callee) || /\.reduce(Right)?$/.test(callee) || as(as(node.callee).property).name === "reduce" ? code(w, f, node) : null;
      }),
  },
  {
    id: "words.line",
    says: "言葉の層の中に線を置かない（大小の比べ・数との一致・数の定数）。線は状態の側の表に置き、言葉は結果だけを受け取る",
    status: "draft",
    find: (w) =>
      each(w, wordFiles(w), ({ node, up }, f) => {
        const empty = [node.left, node.right].some((x) => /\.length$/.test(nameOf(x))) && /[<>]=? ?[01]$|[!=]== 0$/.test(code(w, f, node)); // 並びが空でないか
        if (node.type === "BinaryExpression") return !empty && (REL.has(String(node.operator)) || EQ.has(String(node.operator)) && (isNumber(node.left) || isNumber(node.right))) ? code(w, f, node) : null;
        if (node.type !== "VariableDeclarator" || !["Program", "ExportNamedDeclaration"].includes(as(up[1]).type ?? "")) return null; // ファイルのいちばん外側の定数だけ
        const init = as(as(node.init).type === "TSAsExpression" ? as(node.init).expression : node.init);
        const holds = isNumber(init) || (init.type === "ObjectExpression" && (init.properties as Node[]).some((p) => isNumber(p.value)));
        return holds ? `定数 ${nameOf(node.id)}` : null;
      }),
  },
  {
    id: "words.byId",
    says: "札に出すか・何を描くかを、言葉の id や文の文字で決めない（言葉を言い換えると判断が変わるため）",
    status: "decided",
    find: (w) =>
      each(w, [...w.files(WORDS), ...w.files(SELECT), ...screens(w)], ({ node }, f) => {
        const say = (n: unknown) => has(n, (x) => x.type === "MemberExpression" && !x.computed && ["wordId", "text"].includes(nameOf(x.property)));
        if (node.type === "CallExpression") {
          const m = nameOf(as(node.callee).property);
          return (["endsWith", "startsWith", "includes", "match", "test"].includes(m) && /\b(wordId|say|sentence)\b|\.text\b/.test(code(w, f, node)) && (say(node) || has(node.arguments, (x) => x.type === "Identifier" && x.name === "wordId"))) ? code(w, f, node) : null;
        }
        return node.type === "BinaryExpression" && EQ.has(String(node.operator)) && say([node.left, node.right]) && (isText(node.left) || isText(node.right)) ? code(w, f, node) : null;
      }),
  },
  {
    id: "clock",
    says: "言葉・主張・X1・札選びは時計を読まない（今の時刻は呼ぶ側から受け取る）",
    status: "decided",
    find: (w) =>
      each(w, w.files(/^shared\/(words|claims|x1)\/|^shared\/todaySelect\.ts$/), ({ node }, f) => {
        if (node.type === "NewExpression") return nameOf(node.callee) === "Date" && !(node.arguments as Node[]).length ? code(w, f, node) : null;
        return node.type === "CallExpression" && /^(Date\.now|performance\.now|jstToday|jstHour)$/.test(nameOf(node.callee)) && !((node.arguments as Node[]).length && /^jst/.test(nameOf(node.callee))) ? code(w, f, node) : null;
      }),
  },
  {
    id: "select.reads",
    says: "札選びは言葉の層を読まない（型も）。状態と条件で選び、選んだ札に言葉を付けるのはその後",
    status: "draft",
    find: (w) => edges(w, SELECT, (e) => WORDS.test(e.to)),
  },
  {
    id: "select.byText",
    says: "札選びは、言葉の答えの中身（文・id・差し込み）を見ない",
    status: "decided",
    find: (w) => each(w, w.files(SELECT), ({ node }, f) => (node.type === "MemberExpression" && !node.computed && ANSWER.has(nameOf(node.property)) ? code(w, f, node) : null)),
  },
  {
    id: "state.sentence",
    says: "状態の側（主張・X1）は、向きや大小を言う文を持たない（断ったわけ・出どころの説明は別）",
    status: "decided",
    find: (w) =>
      each(w, w.files(/^shared\/(claims|x1)\//), (v) => {
        const t = textOf(v);
        if (t == null || !SAYS.test(t)) return null;
        const why = v.up.some((u) => u.type === "ThrowStatement" || (u.type === "Property" && ["why", "says", "source", "note"].includes(nameOf(u.key))) || (u.type === "CallExpression" && ["no", "refuse"].includes(nameOf(u.callee))));
        return why ? null : `「${t.slice(0, 60)}」`;
      }),
  },
  {
    id: "state.readsWords",
    says: "状態の側（主張・X1・WPE）は、言葉を作る場所（言葉の層・insights・ふり返りの文など）を型でも読まない",
    status: "decided",
    find: (w) => edges(w, STATE, (e) => WORDS.test(e.to) || OTHER_WORDS.test(e.to)),
  },
  {
    id: "state.wordBounds",
    says: "状態の側（主張・X1）は、言葉の境目 WORD_BOUNDS を読まない。重さの線は状態の側の表に置く",
    status: "draft",
    find: (w) => each(w, w.files(/^shared\/(claims|x1)\//), ({ node }) => (node.type === "ImportSpecifier" && nameOf(node.imported) === "WORD_BOUNDS" ? "WORD_BOUNDS を読む" : null)),
  },
  {
    id: "insights.reads",
    says: "言葉を作る insights は、WPE の演算と内部を実行時に読まない（公開の入口か主張から受け取る。境目の表 ledger は別の決まり）",
    status: "decided",
    find: (w) => edges(w, /^shared\/insights\//, (e) => e.kind === "runtime" && CALC.test(e.to) && e.to !== "shared/wpe/ledger.ts"),
  },
  {
    id: "screen.calc",
    says: "今日のページは、X1 の差の計算と WPE の内部を呼ばない（直にも、shared の別のファイルを挟んでも）",
    status: "decided",
    find: (w) => {
      // 今日のページの画面と、そこから読む「間のファイル」（層の場所でない shared のファイル）が、計算の入口・内部を読む線を 1 本 1 件で出す。
      const mid = (f: string) => f.startsWith("shared/") && !STATE.test(f) && !WORDS.test(f) && !/^shared\/insights\//.test(f);
      const runtime = w.graph.edges.filter((e) => e.kind === "runtime");
      const seen = new Set(screens(w));
      for (const f of seen) for (const e of runtime) if (e.from === f && mid(e.to)) seen.add(e.to);
      return edges(w, /./, (e) => e.kind === "runtime" && seen.has(e.from) && CALC.test(e.to));
    },
  },
  {
    id: "screen.line",
    says: "今日のページは、言葉の答えの中身を比べて札を決め直さない（線を引き直さない）",
    status: "decided",
    find: (w) => each(w, screens(w), ({ node }, f) => (node.type === "BinaryExpression" && REL.has(String(node.operator)) && readsAnswer([node.left, node.right]) ? code(w, f, node) : null)),
  },
  {
    id: "screen.sentence",
    says: "今日のページは、向きや大小を言う文を自分で作らない（言葉の正本から受け取る）",
    status: "decided",
    find: (w) => each(w, screens(w), (v) => { const t = textOf(v); return t != null && SAYS.test(t) ? `「${t.trim().slice(0, 60)}」` : null; }),
  },
  {
    id: "ledger.words",
    says: "言葉の層の言葉を読む所は、置き場所や間のファイルによらず、札の台帳（TODAY_CARDS）にある言葉だけを読む",
    status: "decided",
    find: (w) => {
      const listed = new Set<string>(TODAY_CARDS.flatMap((c) => c.words));
      return edges(w, /^(?!shared\/words\/)/, (e) => e.kind === "runtime" && WORDS.test(e.to) && !WORDS_ENGINE.includes(e.to) && !listed.has(e.to));
    },
  },
  {
    id: "near.synonym",
    says: "「ほぼ同じ」を別の言い方で言わない（ほとんど同じ・ほぼ変わらない など。決めた線を通らないため）",
    status: "decided",
    find: (w) => each(w, [...new Set([...w.files(WORDS), ...w.files(/^(src|shared)\//).filter((f) => inToday(w, f))])], (v) => { const t = textOf(v); return t != null && NEAR.test(t) ? `「${t.trim().slice(0, 60)}」` : null; }),
  },
  {
    id: "guard.allowList",
    says: "言葉の向きの見張りに、許す一覧の項目が無い（足して緑にしない）",
    status: "decided",
    find: (w) => {
      const f = "test/words/direction.test.ts";
      return each(w, [f], ({ node, up }) => (node.type === "Literal" && typeof node.value === "string" && up.some((u) => u.type === "VariableDeclarator" && nameOf(u.id) === "WORDS_MAY_REACH") ? node.value : null));
    },
  },
  {
    id: "guard.skip",
    says: "見張りの試験を飛ばさない（skip・only・todo・fails）",
    status: "decided",
    find: (w) => each(w, [...w.src.keys()].filter((f) => f.startsWith("test/")), ({ node }) => (node.type === "MemberExpression" && /^(it|test|describe)\.(skip|only|todo|fails|skipIf|runIf)$/.test(nameOf(node)) ? nameOf(node) : null)),
  },
];

export function violationsOf(w: World, only?: readonly string[]): Violation[] {
  return RULES.filter((r) => !only || only.includes(r.id)).flatMap((r) => r.find(w).map((v) => ({ rule: r.id, ...v, scope: w.scope(v.file) })));
}
/** 行を使わない鍵（行は動くので、増えたかどうかは鍵の数で見る）。 */
export const keyOf = (v: Pick<Violation, "rule" | "file" | "what">) => `${v.rule}|${v.file}|${v.what}`;
export const textLine = (v: Violation) => `${v.file}${v.line ? `:${v.line}` : ""} ${v.what}`;
