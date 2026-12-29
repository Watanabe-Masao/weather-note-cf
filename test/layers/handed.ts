// 状態と言葉の受け渡しの見張り（2026-12-24、PR 1259・1262・1263 のレビューの必須 1〜4）。型を文字でなく、構文の木で 1 つずつ見る。
//   状態を作る関数 … 事実だけを受け取り、中の見えない型（Stated・Kept）だけを返す
//   言葉の関数     … 札と知らせに渡す物は、状態 1 つだけを受け取り、文だけを返す
//   札と知らせの置き場 … 状態を言葉へ渡すだけで、どの文にするかを選ばない
//   札の道         … Worker は出口の答えをそのまま返し、端末は受け口 1 つで受けて、描く部品 1 つで描く
import { TODAY_CARDS } from "../../shared/todaySelect";
import { resolveSpec } from "../structure/graph";
import type { Node } from "../wpe/calcSites";
import { placeOf } from "./place";
import { weighsOne } from "./weighed";
import { type Visit, type World, as, bare, boundNames, code, inType, isNumber, lastName, nameOf } from "./world";

interface Found {
  file: string;
  line: number;
  what: string;
}
const STATED = "shared/stated.ts";
const WEIGHED = "shared/weighed.ts";
const SAID = "shared/said.ts";

/**
 * 状態を作る関数が受け取ってよい事実の型。ファイルと名前で決める：同じファイルに線や段の名前の型があっても通さない。
 * 新しい札や知らせが別の事実を要るときは、取得した値の型だけをここに足す（線の値・真偽・状態の名前の型は足さない）。
 */
export const FACT_TYPES: Readonly<Record<string, readonly string[]>> = {
  "shared/facts.ts": ["Day", "StationId", "Clock", "SoFarMax", "SeenDay", "PastDay", "TenDay", "TyphoonWaiting", "ChosenCompare", "DayPair", "FetchedDay"],
  "shared/types.ts": ["WeatherRow"],
  "shared/jmaOfficial.ts": ["OfficialDay"], // 気象庁の予報の日ごとの値と、その発表
  "shared/typhoonMap.ts": ["Announcement"],
  "shared/wpe/publicPeriod.ts": ["AggDay"],
  "shared/x1/near.ts": ["X1Input"], // 観測と予報の値を、日と種類で引ける形にした物
  "shared/claims/seasonTemp.ts": ["SeasonNormals"], // 地点の平年値
};
/** 気象のことを言わないので、状態を受け取らなくてよい言葉。 */
const NO_STATE = ["shared/words/notices.ts testWords"];
/** 札の置き場の枠：札の形（型だけ）と、札を 1 つに並べる一覧。 */
const CARD_SHAPE = "worker/src/cards/card.ts";
const CARD_LIST = "worker/src/cards/today.ts";

/** その名前の型・関数を、どのファイルのどの名前から読んでいるか（このファイルの物なら null）。 */
export function homeOf(w: World, f: string, name: string): [string, string] | null {
  for (const { node: n } of w.visits(f)) {
    if (n.type !== "ImportDeclaration") continue;
    const s = (n.specifiers as Node[]).find((x) => nameOf(x.local) === name);
    if (s) return [resolveSpec(f, String(as(n.source).value), new Set(w.graph.files)) ?? "", s.type === "ImportSpecifier" ? nameOf(s.imported) : ""];
  }
  return null;
}
export const isHome = (h: [string, string] | null, file: string, ...names: string[]) => h?.[0] === file && names.includes(h[1]);

type Leaf = (name: string, home: [string, string] | null) => boolean;
/** 型の全部の部品が leaf を満たすか。無し（null）と、並び・表・readonly の包みは通す。それ以外の形（文字・数・真偽・関数・その場の形）は通さない。 */
export function typeIs(t: unknown, home: (name: string) => [string, string] | null, leaf: Leaf, wraps = true): boolean {
  const n = as(t);
  const again = (x: unknown) => typeIs(x, home, leaf, wraps);
  if (n.type === "TSUnionType") return (n.types as Node[]).every(again);
  if (n.type === "TSParenthesizedType") return again(n.typeAnnotation);
  if (n.type === "TSNullKeyword" || n.type === "TSUndefinedKeyword") return true;
  if (wraps && n.type === "TSArrayType") return again(n.elementType);
  if (wraps && n.type === "TSTypeOperator" && n.operator === "readonly") return again(n.typeAnnotation);
  if (n.type !== "TSTypeReference") return false;
  const name = nameOf(n.typeName);
  const args = (as(n.typeArguments ?? n.typeParameters).params as Node[] | undefined) ?? [];
  if (wraps && ["ReadonlyArray", "Array", "ReadonlyMap", "Readonly"].includes(name) && !home(name)) return args.length > 0 && args.every(again);
  return leaf(name, home(name));
}
/** このファイルの interface・別名を開いて、欄の全部が leaf を満たすか。 */
function opened(w: World, f: string, leaf: Leaf, depth = 3): Leaf {
  const home = (x: string) => homeOf(w, f, x);
  return (name, h) => {
    if (leaf(name, h)) return true;
    if (h || !depth) return false;
    const d = w.visits(f).find((v) => /^TS(Interface|TypeAlias)Declaration$/.test(v.node.type ?? "") && nameOf(v.node.id) === name)?.node;
    const inner = opened(w, f, leaf, depth - 1);
    if (d?.type === "TSTypeAliasDeclaration") return typeIs(d.typeAnnotation, home, inner);
    const fields = d && !((d.extends as Node[] | undefined) ?? []).length ? ((as(d.body).body as Node[] | undefined) ?? []) : [];
    return fields.length > 0 && fields.every((x) => x.type === "TSPropertySignature" && typeIs(as(x.typeAnnotation).typeAnnotation, home, inner));
  };
}
const isFact: Leaf = (_, h) => h != null && (FACT_TYPES[h[0]] ?? []).includes(h[1]);
const isSealed: Leaf = (_, h) => isHome(h, STATED, "Stated", "Kept") || isHome(h, "shared/plotted.ts", "Plotted");
const isSaid: Leaf = (_, h) => isHome(h, SAID, "Said");

/** ファイルの中の、その名前の関数（const の矢印か function）。 */
export function functionOf(w: World, f: string, name: string): Node | null {
  const d = w.visits(f).map((v) => v.node).find((x) => ["VariableDeclarator", "FunctionDeclaration"].includes(x.type ?? "") && nameOf(x.id) === name);
  const fn = d?.type === "VariableDeclarator" ? as(d.init) : as(d);
  return /Function/.test(fn.type ?? "") && !fn.async && !fn.generator ? fn : null;
}
export const paramType = (p: Node) => as(as(as(p.type === "AssignmentPattern" ? p.left : p).typeAnnotation).typeAnnotation);
export const returnType = (fn: Node) => as(as(fn.returnType).typeAnnotation);
const isRuntime = (n: Node) => n.importKind !== "type" && n.exportKind !== "type";
/** 実行時に読む名前の [行, 読む先, 名前]（丸ごとは空の名前）。出し直しも入れる。 */
function reads(w: World, f: string): [number, string, string][] {
  const known = new Set(w.graph.files);
  return w.visits(f).flatMap((v): [number, string, string][] => {
    const n = v.node;
    if (!["ImportDeclaration", "ExportNamedDeclaration", "ExportAllDeclaration"].includes(n.type ?? "") || !n.source || !isRuntime(n)) return [];
    const to = resolveSpec(f, String(as(n.source).value), known);
    if (!to) return [];
    if (n.type === "ExportAllDeclaration") return [[v.line, to, ""]];
    return (n.specifiers as Node[]).filter(isRuntime).map((s) => [v.line, to, n.type === "ImportDeclaration" ? (s.type === "ImportSpecifier" ? nameOf(s.imported) : "") : nameOf(s.local)]);
  });
}
/** 状態にする道具（stated・keep）を読む、状態の層のファイル。 */
const makesState = (w: World, f: string) => placeOf(f) === "state" && reads(w, f).some(([, to]) => to === STATED);

/** 必須 2・3：状態を作るファイルが外へ出すのは、事実だけを受け取り、中の見えない型だけを返す関数。 */
export function stateFacts(w: World): Found[] {
  return w.files(/^shared\//).filter((f) => makesState(w, f)).flatMap((f) => {
    const home = (x: string) => homeOf(w, f, x);
    return w.visits(f).flatMap((v): Found[] => {
      const n = v.node;
      const bad = (what: string) => [{ file: f, line: v.line, what }];
      if (/^Export(All|Default)/.test(n.type ?? "")) return isRuntime(n) ? bad(`丸ごと出す：${code(w, f, n)}`) : [];
      if (n.type !== "ExportNamedDeclaration" || !isRuntime(n)) return [];
      const d = as(n.declaration);
      if (/^TS(Interface|TypeAlias)/.test(d.type ?? "")) return [];
      const names = d.type === "VariableDeclaration" ? (d.declarations as Node[]).flatMap((x) => boundNames(x.id).map(([b]) => b)) : d.type ? [nameOf(d.id)] : (n.specifiers as Node[]).filter(isRuntime).map((s) => nameOf(s.local));
      return names.flatMap((name) => {
        const fn = functionOf(w, f, name);
        if (!fn) return bad(`状態を作るファイルから、関数でない ${name} を出す`);
        return [
          ...(fn.params as Node[]).filter((p) => !typeIs(paramType(p), home, isFact)).flatMap((p) => bad(`${name} が、事実でない物を受け取る：${code(w, f, p)}`)),
          ...(typeIs(returnType(fn), home, opened(w, f, isSealed)) ? [] : bad(`${name} が、中の見える物を返す（返す型を Stated か Kept で書く）`)),
        ];
      });
    });
  });
}

/** 必須 1・3：札と知らせの置き場が読む言葉は、状態 1 つ（か、重さの層がそれを包んだ物 1 つ）を受け取り文だけを返す関数。重さの関数は状態 1 つを受け取る物だけ。読む状態は、上の決まりが当たるファイルの物だけ。 */
export function handedOver(w: World, f: string): Found[] {
  return reads(w, f).flatMap(([line, to, name]) => {
    const bad = (what: string) => [{ file: f, line, what: `${to} の ${what}` }];
    if (placeOf(to) === "state") return name && makesState(w, to) ? [] : bad(`${name || "全部"} は、中の見えない状態を返す関数ではない`);
    if (placeOf(to) === "weight") return name && weighsOne(w, to, name) ? [] : bad(`${name || "全部"} は、状態 1 つを受け取り重さの答え（Weighed）を返す関数ではない`);
    if (placeOf(to) !== "words") return [];
    const fn = name ? functionOf(w, to, name) : null;
    if (!fn) return bad(`${name || "全部"} は、受け取る型を確かめられない`);
    const home = (x: string) => homeOf(w, to, x);
    const params = fn.params as Node[];
    // 重さの要る札は、重さの層が状態と段の名前を包んだ Weighed を 1 つ受け取る（test/layers/weighed.ts）。
    const one = params.length === 1 && paramType(params[0]!).type === "TSTypeReference" && typeIs(paramType(params[0]!), home, (_, h) => isHome(h, STATED, "Stated") || isHome(h, WEIGHED, "Weighed"), false);
    return [
      ...(one || (!params.length && NO_STATE.includes(`${to} ${name}`)) ? [] : bad(`${name} が受け取る物が、状態 1 つだけではない：（${params.map((p) => code(w, to, p)).join("、")}）`)),
      ...(typeIs(returnType(fn), home, opened(w, to, isSaid), false) ? [] : bad(`${name} が、文でない物を返す（返す型を Said で書く）`)),
    ];
  });
}

const isNull = (n: unknown) => bare(n).type === "Literal" && bare(n).value === null;
const isNothing = (n: unknown) => isNull(n) || (bare(n).type === "ArrayExpression" && !(bare(n).elements as Node[]).length);
/** 「状態や文が無ければ、何も出さない」だけの場合分け。 */
const nullTest = (n: unknown) => { const t = bare(n); return t.type === "BinaryExpression" && /^[!=]==?$/.test(String(t.operator)) && (isNull(t.left) || isNull(t.right)); };
const givesNothing = (n: unknown): boolean => { const s = as(n); return s.type === "BlockStatement" ? (s.body as Node[]).length === 1 && givesNothing((s.body as Node[])[0]) : s.type === "ReturnStatement" && isNothing(s.argument); };
/** 札と知らせの置き場で使ってよい、並びの道具（選ぶ・探す物は入れない）。 */
const PASS = new Set(["map", "flatMap", "flat", "concat"]);
/** どの文にするかを、置き場で選ぶ形。 */
export function chooses(w: World, f: string, v: Visit): string | null {
  const n = v.node;
  if (inType(v)) return null;
  const say = (what: string) => `${what}：${code(w, f, n)}`;
  if (n.type === "ConditionalExpression") return nullTest(n.test) && [n.consequent, n.alternate].some(isNothing) ? null : say("場合分けで選ぶ");
  if (n.type === "IfStatement") return nullTest(n.test) && !n.alternate && givesNothing(n.consequent) ? null : say("場合分けで選ぶ");
  if (n.type === "SwitchStatement" || (n.type === "LogicalExpression" && n.operator !== "??")) return say("場合分けで選ぶ");
  if (n.type === "TryStatement") return say("失敗で選ぶ");
  if (n.type === "MemberExpression" && n.computed && !isNumber(n.property)) return say("名前や番号で引いて選ぶ");
  if (n.type === "Property" && n.computed && as(v.up[0]).type === "ObjectPattern") return say("名前や番号で引いて選ぶ");
  if (n.type === "CallExpression" && bare(n.callee).type === "MemberExpression") {
    const m = lastName(n.callee);
    const args = n.arguments as Node[];
    return PASS.has(m) || (m === "slice" && args.every(isNumber)) ? null : say("選ぶ道具を使う");
  }
  return null;
}

/** 保存する記録（Kept）を文字にするのは、表へ入れる bind の中だけ。 */
export function keptOpened(w: World): Found[] {
  return w.files(/^(src|shared|worker)\//).filter((f) => f !== STATED && reads(w, f).some(([, to, x]) => to === STATED && x === "keptText")).flatMap((f) =>
    w.visits(f).flatMap((v) => {
      const p = as(v.up[0]);
      if (v.node.type !== "Identifier" || v.node.name !== "keptText" || /^Import/.test(p.type ?? "")) return [];
      const q = as(v.up[1]);
      const ok = p.type === "CallExpression" && p.callee === v.node && q.type === "CallExpression" && (q.arguments as Node[]).includes(p) && lastName(q.callee) === "bind";
      return ok ? [] : [{ file: f, line: v.line, what: `保存する記録を開く：${code(w, f, p)}` }];
    }),
  );
}

/** ファイルの全文（文と文の間の注釈は入れない。空白はそろえる）。小さな決まった形のファイルを、全文で比べるときに使う。 */
const wholeOf = (w: World, f: string) => w.visits(f).filter((v) => as(v.up[0]).type === "Program").map((v) => w.src.get(f)!.slice(v.node.start as number, v.node.end as number)).join(" ").replace(/\s+/g, " ");
/** 一覧が書いてよい形：札のファイルから読んだ関数の名前を並べるだけ（呼ぶのは出口）。ここで札を組んだり、文を入れ替えたりしない。 */
const LIST = /^export const todayCards: readonly CardMaker\[\] = \[((?:\w+(?:, )?)*)\];$/;
function cardList(w: World): Found[] {
  const f = CARD_LIST;
  const bad = (what: string) => [{ file: f, line: 0, what }];
  if (!w.src.has(f)) return bad("札を並べる一覧が無い");
  const from = new Map(reads(w, f).map(([, to, name]) => [name, to]));
  const body = wholeOf(w, f).replace(/import (type )?\{[^}]*\} from "[^"]*"; ?/g, "").replace(/,? \]/g, "]").replace(/\[ /g, "[");
  const m = LIST.exec(body);
  if (!m) return bad(`札の関数を並べる形ではない：${body.slice(0, 90)}`);
  const made = m[1]!.split(", ").filter(Boolean);
  return [
    ...made.filter((x, i) => made.indexOf(x) !== i).flatMap((x) => bad(`同じ札 ${x} を 2 度並べる`)),
    ...made.filter((x) => !from.has(x)).flatMap((x) => bad(`札のファイルから読んでいない ${x} を並べる`)),
    ...[...from].filter(([, to]) => placeOf(to) !== "card" || [CARD_SHAPE, CARD_LIST].includes(to)).flatMap(([name, to]) => bad(`札のファイルでない ${to} の ${name || "全部"} を読む`)),
  ];
}
/** 札のファイルは 1 枚ぶんで（一覧に、同じ札のファイルを 2 つ並べない）、使う言葉は札の台帳でその札に書いた物だけ。別の札の答えを読んで、名前を付け替えることもしない。 */
export function cardLedger(w: World): Found[] {
  const shape = w.visits(CARD_SHAPE).filter((v) => as(v.up[0]).type === "Program" && !/^TS|^ImportDecl/.test(v.node.type ?? "") && !(v.node.type === "ExportNamedDeclaration" && (v.node.exportKind === "type" || /^TS/.test(as(v.node.declaration).type ?? ""))));
  const listed = new Set(reads(w, CARD_LIST).map(([, to]) => to));
  const taken = new Map<string, string>();
  const cardFiles = w.files(/^worker\/src\/cards\//).filter((f) => ![CARD_SHAPE, CARD_LIST].includes(f)).flatMap((f) => {
    const others = reads(w, f).filter(([, to]) => placeOf(to) === "card");
    if (others.length) return others.map(([line, to]) => ({ file: f, line, what: `別の札のファイルを読む：${to}` }));
    const cards = w.visits(f).filter((v) => v.node.type === "Property" && nameOf(v.node.key) === "card" && !inType(v)).map((v) => { const x = bare(v.node.value); return x.type === "Literal" ? String(x.value) : code(w, f, v.node); });
    const ids = [...new Set(cards)];
    const words = reads(w, f).filter(([, to]) => placeOf(to) === "words");
    if (ids.length > 1) return [{ file: f, line: 0, what: `1 つのファイルに札が ${ids.length} 枚：${ids.join("・")}` }];
    if (!ids.length) return words.map(([line, to]) => ({ file: f, line, what: `どの札の文か分からない：${to}` }));
    const twin = listed.has(f) ? taken.get(ids[0]!) : undefined;
    if (twin) return [{ file: f, line: 0, what: `札 ${ids[0]} のファイルを 2 つ並べる：${twin}` }];
    if (listed.has(f)) taken.set(ids[0]!, f);
    const mine: readonly string[] = TODAY_CARDS.find((c) => c.id === ids[0])?.words ?? [];
    return words.filter(([, to]) => !mine.includes(to)).map(([line, to]) => ({ file: f, line, what: `札 ${ids[0]} に、別の札の文を入れる：${to}` }));
  });
  return [...cardFiles, ...cardList(w), ...shape.map((v) => ({ file: CARD_SHAPE, line: v.line, what: `札の形のファイルに、型でない物を置く：${code(w, CARD_SHAPE, v.node)}` }))];
}

const PATH = /today-cards/;
const INDEX = "worker/src/index.ts";
/** 端末の受け口と、Said を文字にして描く部品。どちらも 1 つだけ。 */
export const RECEIVER = "src/data/todayCards.ts";
export const SAID_TEXT = "src/ui/SaidText.tsx";
/**
 * 受け口・描く部品・出口の全文。小さいので、sw.js の知らせの受け口と同じように、決めた形と丸ごと比べる（文を切る・語を見て札を落とす・足す、のどれも通さない）。
 * 動きを変えると決めたら、ここも同じ PR で直す。
 */
const RECEIVER_TEXT = `import type { CardWire, SaidCard } from "../../shared/cardWire"; import { heardPlotted } from "../../shared/plotted"; import { heard } from "../../shared/said"; import { TODAY_CARDS } from "../../shared/todaySelect"; import { fetchJson } from "./fetchJson"; export async function todayCards(today: string, station: string, fetcher?: typeof fetch): Promise<SaidCard[]> { const got = await fetchJson<CardWire>(\`/api/today-cards?station=\${station}\`, fetcher); if (got.day !== today || got.station !== station) return []; return got.cards.flatMap((c) => { const known = TODAY_CARDS.find((x) => x.id === c.card); return known ? [{ card: known.id, main: heard(c.main), more: c.more.map((s) => heard(s)), basis: c.basis.map((s) => heard(s)), figure: c.figure === null ? null : heardPlotted(c.figure) }] : []; }); }`;
/** 札の出口。札や文を足す・落とす・切る・取り置かせる、落ちた札を黙って消す、のどれも通さない。 */
const DOOR = "worker/src/cardDoor.ts";
const DOOR_TEXT = `import type { CardWire } from "../../shared/cardWire"; import { readPlotted } from "../../shared/plotted"; import { readSaid } from "../../shared/said"; import { selectToday, TODAY_CARDS } from "../../shared/todaySelect"; import type { CardFacts, CardMaker, SaidCard } from "./cards/card"; import { todayCards } from "./cards/today"; const IDS: ReadonlySet<string> = new Set(TODAY_CARDS.map((c) => c.id)); export const wireOf = (c: SaidCard): CardWire["cards"][number] => { if (!IDS.has(c.card)) throw new TypeError("札の台帳に無い札"); return { card: c.card, main: readSaid(c.main), more: c.more.map((s) => readSaid(s)), basis: c.basis.map((s) => readSaid(s)), figure: c.figure === null ? null : readPlotted(c.figure) }; }; export const wiresOf = (facts: CardFacts, makers: readonly CardMaker[], failed: (why: string) => void): CardWire["cards"] => { const made = makers.flatMap((make) => { try { const c = make(facts); return c === null ? [] : [wireOf(c)]; } catch (e) { failed(String(e)); return []; } }); return [...selectToday(made).picked]; }; export const cardReply = (facts: CardFacts, failed: (why: string) => void): Response => Response.json({ day: facts.today, station: facts.station, cards: wiresOf(facts, todayCards, failed) } satisfies CardWire, { headers: { "cache-control": "no-store" } });`;
const SAID_TEXT_TEXT = `import { readSaid, type Said } from "../../shared/said"; export const SaidText = ({ said, strong = false }: { said: Said; strong?: boolean }) => ( <>{strong ? readSaid(said).split(/(\\d+(?:\\.\\d+)?)/).map((t, i) => (i % 2 === 1 ? <b key={i}>{t}</b> : t)) : readSaid(said)}</> );`;
/** 必須 4：札の道は 1 本。道の名前を書くのは index.ts（出口の答えをそのまま返す）と端末の受け口だけで、受け口・描く部品・出口は決めた全文のとおり。 */
export function cardRoute(w: World): Found[] {
  const out: Found[] = [];
  for (const [f, text] of [[RECEIVER, RECEIVER_TEXT], [SAID_TEXT, SAID_TEXT_TEXT], [DOOR, DOOR_TEXT]] as const)
    if (!w.src.has(f) || wholeOf(w, f) !== text) out.push({ file: f, line: 0, what: "札の受け口・描く部品・出口が、決めた全文と違う（test/layers/handed.ts）" });
  for (const f of w.files(/^(src|shared|worker|public)\//)) {
    const uses = (name: string) => w.visits(f).filter((v) => v.node.type === "Identifier" && v.node.name === name && !inType(v) && !/^(Import|Export)/.test(as(v.up[0]).type ?? ""));
    const add = (v: Visit, what: string) => out.push({ file: f, line: v.line, what: `${what}：${code(w, f, v.up[0] ?? v.node)}` });
    for (const v of f === RECEIVER ? [] : w.visits(f)) {
      const n = v.node;
      const text = n.type === "Literal" && typeof n.value === "string" ? n.value : n.type === "TemplateElement" ? String((n.value as { cooked?: string }).cooked) : "";
      if (!PATH.test(text)) continue;
      const p = as(v.up[0]);
      const given = f === INDEX && p.type === "SwitchCase" && p.test === n && (p.consequent as Node[]).length === 1 && as((p.consequent as Node[])[0]).type === "ReturnStatement" && nameOf(bare(as((p.consequent as Node[])[0]).argument).callee) === "cardReply";
      if (!given) add(v, "札の道を、出口の答えを返す所と端末の受け口のほかで使う");
    }
    if (f === INDEX) for (const v of uses("cardReply")) if (as(v.up[0]).type !== "CallExpression" || as(v.up[0]).callee !== v.node || as(v.up[1]).type !== "ReturnStatement") add(v, "札の出口の答えを、そのまま返していない");
  }
  return out;
}
