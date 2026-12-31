// 層の決まりの見張り（2026-12-23 渡辺さん「守らないと実装が通らない形に」「まず全部壊す」）。
// 駄目な書き方を探すのでなく、認めた形だけを通す（外部レビュー 1 必須 8：駄目な形を並べた前の版は、初めて見る破り方 23 通りのうち 22 通りを通した）。
//   言葉   … 認めた読み込み・認めた道具・文字との比べだけ。数の計算・大小・数の直書きは、書き方を問わず違反
//   状態   … 文を持たない（語を選ばず、わけの説明の欄でない日本語は違反）
//   画面   … 言葉の答えは描くだけ。比べ・場合分け・計算に使ったら違反（変数に取ってからでも）
//   置き場 … shared と Worker のファイルは place.ts のどれかに入る。入らないファイルは違反
// 今ある違反を例外の一覧に載せて緑にしない。ここに置くのは違反が 0 になった決まりだけ。違反が残る決まりは、直す所の一覧として赤い下書きの PR に置き、
// 0 になったらここへ移す（外部レビュー 1 必須 1：直している間も、守れる決まりは先に main で守る）。
//   decided … 渡辺さんが決めたことから決まる　draft … 層の分け方と根拠の持ち方の答えで形が変わる案
// 見えないもの：注釈の無い数を if (n) で見る比べ、認めた道具や、事実・Worker の取得の「今あるファイル」に足した計算と語の無い文、英語の文、
//   コードでないファイル（JSON など）に置いた文、意味の正しさ。
import pkg from "../../package.json";
import { ROW_ITEMS } from "../../shared/ids/items";
import { TODAY_CARDS } from "../../shared/todaySelect";
import type { Edge } from "../structure/graph";
import type { Node } from "../wpe/calcSites";
import { RECEIVER, SAID_TEXT, cardLedger, cardRoute, chooses, handedOver, keptOpened, stateFacts } from "./handed";
import { type Place, placeOf } from "./place";
import { weightPlace, weightShape } from "./weighed";
import { CONFIG, SW, GUARDS, type Scope, type Visit, type World, as, bare, boundNames, carries, carriesAcross, code, inType, isNumber, isText, lastName, nameOf, textOf } from "./world";

export type Status = "decided" | "draft";
export interface Violation {
  rule: string;
  file: string;
  line: number;
  what: string;
  scope: Scope;
}
type Found = Omit<Violation, "rule" | "scope">;
export interface Rule {
  id: string;
  says: string;
  status: Status;
  find: (w: World) => Found[];
}

export const each = (w: World, files: string[], f: (v: Visit, file: string) => string | null): Found[] =>
  files.flatMap((file) => w.visits(file).flatMap((v) => { const what = f(v, file); return what == null ? [] : [{ file, line: v.line, what }]; }));
export const edges = (w: World, bad: (e: Edge) => boolean): Found[] =>
  [...new Set(w.graph.edges.filter(bad).map((e) => `${e.from}\n→ ${e.to}${e.kind === "type" ? "（型）" : ""}`))].map((x) => ({ file: x.split("\n")[0]!, line: 0, what: x.split("\n")[1]! }));

export const at = (w: World, ...ps: Place[]) => w.files(/^(shared|worker)\//).filter((f) => ps.includes(placeOf(f)!));
export const is = (f: string, ...ps: Place[]) => ps.includes(placeOf(f)!);
export const inToday = (w: World, f: string) => ["target", "common"].includes(w.scope(f));
export const screens = (w: World) => w.files(/^src\//).filter((f) => inToday(w, f));
/** 読み込んでよい外の部品（package.json の dependencies と、Workers の道具）。 */
const PACKAGES = new Set([...Object.keys(pkg.dependencies).map((n) => (n.startsWith("@") ? n : n.split("/")[0]!)), "cloudflare:workers"]);
/** コードでないファイル（画面の色や絵・地点の表）。中に置いた文は、この見張りからは見えない。 */
const DATA = /^(src|shared)\/.*\.(json|css|webp|png|jpe?g|svg|txt)$/;
/** 計算の入口と内部（公開の入口でない物）。 */
export const CALC = /^shared\/(wpe\/(?!public\.ts$|publicPeriod\.ts$)|x1\/(question|claim)\.ts$)/;
/**
 * 今日のページと共通の部品が、入口を通さずに読んでよい物（12/25 メインの判断。渡辺さんの決定ではなく、戻せる）。
 * 認めるのは 2 つだけ：数の表（決めた数と、その引き方）と、比べる日を決める関数。値を計算する関数・差を取る関数は足さない（公開の入口を通す）。
 * 足すときは docs/engineering-principles.md 1 章の一覧も直す。
 */
export const CALC_NAMED: Readonly<Record<string, readonly string[]>> = {
  "shared/wpe/needed.ts": ["MIN_HOURS", "neededHours"], // 数の表：何時間そろえば日の値を出すか
  "shared/wpe/vars.ts": ["censorOf"], // 数の表：取得元の値が止まる上限（視程は 20 km）
  "shared/x1/question.ts": ["question"], // 比べる日と、どの量どうしを比べるかを決める
};

// ---- 認めた形

/** 言葉と Worker の札が実行時に読んでよい、層の外の物：名前まで決める（同じファイルに計算を足しても読めない）。 */
export const TOOLS: Readonly<Record<string, readonly string[]>> = {
  "shared/numbers.ts": ["formatNumber", "formatUpper", "formatLower", "NO_VALUE"],
  "shared/dates.ts": ["addDays", "daysBetween", "monthOf"],
  "shared/seasonCalendar.ts": ["seasonOf", "seasonSoFarFrame"],
  "shared/usual.ts": ["USUAL_WORDS"],
  "shared/said.ts": ["say", "sayNumber", "sayDate", "sayClock", "sayForm", "readSaid"], // sayForm と readSaid は台帳 rule.ts だけ（exit.keys）
  "shared/wordNames.ts": ["usualNameOf", "dayKindNameOf", "seasonNameOf", "feelNameOf", "windDirNameOf"],
  "shared/stated.ts": ["readState"],
  "shared/weighed.ts": ["readWeighed"],
  "shared/names.ts": ["stationNameOf", "sunBandNameOf"],
};
/** 言葉が使ってよい、どこにでもある名前。 */
const GLOBALS = new Set(["undefined", "String", "Object", "Array", "Set", "Map", "JSON"]);
/** 言葉が呼んでよい、並びと文字の道具（数を作らない物）。 */
const METHODS = new Set("map filter find some every join includes slice flatMap flat push get has set add keys entries values fromEntries from indexOf stringify replace replaceAll startsWith endsWith split concat trim at".split(" "));
export const RELATION = new Set(["<", ">", "<=", ">="]);
export const EQUAL = new Set(["===", "!==", "==", "!="]);
const ARITH = new Set(["+", "-", "*", "/", "%", "**", "|", "&", "^", "<<", ">>", ">>>"]);
/** 並び・文字・数・表が初めから持つ道具。METHODS に無い物は認めない（reduce・sort・toFixed など）。 */
const BUILT_IN = new Set([Array, String, Number, Map, Set, RegExp].flatMap((c) => Object.getOwnPropertyNames(c.prototype)));
/** 文字・無し・真偽との一致（状態の名前を見る比べ）。 */
const isName = (n: unknown): boolean => {
  const x = bare(n);
  if (x.type === "Literal" && typeof x.value === "string" && /^[-+\d.\s]+$/.test(x.value)) return false; // 数を文字にしただけ
  return isText(x) || (x.type === "Literal" && (x.value === null || typeof x.value === "boolean")) || (x.type === "Identifier" && x.name === "undefined") || (x.type === "UnaryExpression" && x.operator === "typeof");
};
/** 日付が決まりどおりかの一致（決めた道具で作った日・呼ぶ側の基準日と同じか）。 */
const isDate = (n: unknown): boolean => {
  const x = bare(n);
  return lastName(x) === "baseDate" || (x.type === "CallExpression" && ["addDays", "monthOf"].includes(nameOf(x.callee)));
};
/** 状態の名前の型を付けた変数・引数（数の型でない注釈がある物）。注釈の無い変数どうしの一致は、数かどうか分からないので認めない。 */
function typedNames(w: World, f: string): Set<string> {
  const out = new Set<string>();
  for (const { node: n } of w.visits(f)) {
    const t = as(as(n.typeAnnotation).typeAnnotation);
    if (n.type !== "Identifier" || !t.type) continue;
    const parts = t.type === "TSUnionType" ? (t.types as Node[]) : [t];
    const plain = parts.every((p) => (p.type === "TSLiteralType" && typeof as(p.literal).value !== "number") || ["TSStringKeyword", "TSBooleanKeyword", "TSNullKeyword", "TSUndefinedKeyword", "TSTypeReference", "TSIndexedAccessType", "TSTypeOperator"].includes(p.type ?? ""));
    if (plain) out.add(String(n.name));
  }
  return out;
}
const isLength = (n: unknown) => lastName(n) === "length" && bare(n).type === "MemberExpression";
/** 並びが空かどうか。 */
const isEmptyTest = (n: Node) => (isLength(n.left) && isNumber(n.right) && /^(===|!==|>)$/.test(String(n.operator)) && bare(n.right).value === 0);

/** ファイルの中で名前を付けた物（読み込み・変数・引数・関数）。ここに無い名前は、どこにでもある名前（Math など）。 */
function ownNames(w: World, f: string): Set<string> {
  const out = new Set<string>();
  for (const { node: n } of w.visits(f)) {
    if (/^Import.*Specifier$/.test(n.type ?? "")) out.add(nameOf(n.local));
    if (n.type === "VariableDeclarator") boundNames(n.id).forEach(([x]) => out.add(x));
    if (/Function|ClassDeclaration/.test(n.type ?? "")) (n.id && out.add(nameOf(n.id)), ((n.params as Node[] | undefined) ?? []).forEach((p) => boundNames(p).forEach(([x]) => out.add(x))));
    if (n.type === "CatchClause") boundNames(n.param).forEach(([x]) => out.add(x));
  }
  return out;
}
/** 値として使った名前か（欄の名前・ラベル・型でない）。 */
const isUse = (v: Visit) => {
  const p = as(v.up[0]);
  return v.node.type === "Identifier" && !inType(v) && !(p.type === "MemberExpression" && p.property === v.node && !p.computed) && !(p.type === "Property" && p.key === v.node && !p.computed) && !/^(Import|Export)/.test(p.type ?? "");
};

/** 数の計算：書き方を問わない。1 つの式は外側の 1 件だけ出す。 */
export function calcOf(w: World, f: string): Found[] {
  const own = ownNames(w, f);
  return each(w, [f], (v) => {
    const { node: n, up } = v;
    if (inType(v)) return null;
    const p = bare(up.find((u) => bare(u) !== n && !/^TS|Chain|Paren/.test(u.type ?? "")));
    if (n.type === "BinaryExpression" && ARITH.has(String(n.operator))) {
      if (n.operator === "+" && isText(n)) return null; // 文字をつなぐ
      if (p.type === "BinaryExpression" && ARITH.has(String(p.operator)) && !isText(p)) return null;
      return code(w, f, n);
    }
    const zeros = n.type === "UnaryExpression" && n.operator === "+" && bare(n.argument).type === "CallExpression" && lastName(bare(n.argument).callee) === "slice"; // 日付の文字の先頭の 0 を取る
    if (zeros) return null;
    if (n.type === "UpdateExpression" || (n.type === "UnaryExpression" && ["-", "+", "~"].includes(String(n.operator)) && !isNumber(n))) return code(w, f, n);
    if (n.type === "AssignmentExpression" && !["=", "??=", "||=", "&&="].includes(String(n.operator)) && !(n.operator === "+=" && isText(n.right))) return code(w, f, n);
    if (/^(For|While|DoWhile)Statement$/.test(n.type ?? "")) return `${n.type}（数えて回す）`;
    if (isUse(v) && !own.has(String(n.name)) && !GLOBALS.has(String(n.name))) return `${n.name} を使う：${code(w, f, up[0]?.type === "MemberExpression" ? (up[1]?.type === "CallExpression" ? up[1] : up[0]!) : n)}`;
    if (n.type === "CallExpression" && bare(n.callee).type === "MemberExpression" && !METHODS.has(lastName(n.callee)) && BUILT_IN.has(lastName(n.callee))) return `認めていない道具 ${lastName(n.callee)}：${code(w, f, n)}`;
    if (isLength(n) && !(p.type === "BinaryExpression" && isEmptyTest(p)) && !["UnaryExpression", "LogicalExpression", "ConditionalExpression", "IfStatement"].includes(p.type ?? "")) return p.type === "BinaryExpression" ? null : `数える：${code(w, f, n)}`;
    return null;
  });
}
/** 線と判断：大小、文字でない物どうしの一致、文字でない場合分け、数の直書き。 */
export function lineOf(w: World, f: string): Found[] {
  const typed = typedNames(w, f);
  const numbers = new Set(w.visits(f).filter((v) => v.node.type === "Identifier" && as(as(v.node.typeAnnotation).typeAnnotation).type === "TSNumberKeyword").map((v) => String(v.node.name)));
  const named = (n: unknown) => isName(n) || isDate(n) || (bare(n).type === "Identifier" && typed.has(String(bare(n).name)));
  return each(w, [f], (v) => {
    const { node: n, up } = v;
    if (inType(v)) return null;
    if (n.type === "BinaryExpression" && !isEmptyTest(n)) {
      if (RELATION.has(String(n.operator))) return code(w, f, n);
      if (EQUAL.has(String(n.operator)) && !named(n.left) && !named(n.right)) return code(w, f, n);
    }
    const tests = n.type === "LogicalExpression" ? [n.left] : ["IfStatement", "ConditionalExpression"].includes(n.type ?? "") ? [n.test] : n.type === "UnaryExpression" && n.operator === "!" ? [n.argument] : [];
    for (const t of tests) if (n.operator !== "??" && bare(t).type === "Identifier" && numbers.has(String(bare(t).name))) return `0 かどうかを見る：${code(w, f, n)}`;
    if (n.type === "SwitchCase" && n.test && !isName(n.test)) return `case ${code(w, f, n.test as Node)}`;
    if (n.type === "Literal" && typeof n.value === "number") {
      const p = as(up[0]);
      const g = as(up[1]);
      if (p.type === "MemberExpression" && p.computed) return null; // 並びの何番目か
      if (up.slice(0, 4).some((u) => u.type === "BinaryExpression")) return null; // 式の側で 1 件に数えた
      if (p.type === "Property" && p.value === n && nameOf(p.key) === "version") return null; // 言葉の版
      const call = p.type === "CallExpression" ? p : p.type === "UnaryExpression" && g.type === "CallExpression" ? g : null;
      if (call && Object.values(TOOLS).some((t) => t.includes(nameOf(call.callee)))) return null; // 桁・日のずらし
      if (call && ["slice", "at"].includes(lastName(call.callee))) return null; // 文字・並びの切り出し
      return `数の直書き：${code(w, f, p.type === "Property" || p.type === "VariableDeclarator" || p.type === "ArrayExpression" ? p : n)}`;
    }
    return null;
  });
}
/** 名前まで決めて読んでよいファイル（table）から、表に無い名前を読んだ所。 */
function otherNames(w: World, files: string[], table: Readonly<Record<string, readonly string[]>>): Found[] {
  const out: Found[] = [];
  for (const f of files)
    for (const v of w.visits(f)) {
      const n = v.node;
      if (!["ImportDeclaration", "ExportNamedDeclaration", "ExportAllDeclaration", "ImportExpression"].includes(n.type ?? "") || !n.source || n.importKind === "type" || n.exportKind === "type") continue;
      const spec = String(as(n.source).value);
      const to = Object.keys(table).find((t) => `/${t}`.endsWith(`${spec.replace(/^(\.\.?\/)+/, "/").replace(/\.(js|ts)$/, "")}.ts`));
      if (!to) continue;
      const names = ((n.specifiers as Node[] | undefined) ?? [as({ type: "全部" })]).filter((s) => s.importKind !== "type" && s.exportKind !== "type").map((s) => nameOf(s.imported ?? s.local) + (/Import(Namespace|Default)/.test(s.type ?? "") ? "（丸ごと）" : ""));
      for (const x of names) if (!table[to]!.includes(x)) out.push({ file: f, line: v.line, what: `→ ${to} の ${x || "全部"}` });
    }
  return out;
}
/** 決めた道具だけを、名前で読む。 */
export function toolReads(w: World, files: string[], inside: (to: string) => boolean): Found[] {
  return [...edges(w, (e) => files.includes(e.from) && e.kind === "runtime" && !inside(e.to) && !(e.to in TOOLS)), ...otherNames(w, files, TOOLS)];
}

/** 管理者への知らせを送る見張り。ほかの所から管理者へ送らない（そこに気象の文を書けば、言葉の層を通らずに届くため）。 */
const ADMIN_WATCH = ["worker/src/forecastWatch.ts", "worker/src/healthWatch.ts", "worker/src/typhoonWatch.ts"];
/** 言葉の台帳：言い方の文に値を差し込み、今の画面のために文字も添える（札が Worker に移ったら、文字に戻す方は外す）。 */
const WORD_LEDGER = "shared/words/rule.ts";
/** 出口の道具と、それを読み込んでよい所。型（Said・Name・Payload）はどこで読んでもよい。ここに無い名前は、このファイルから出してもいけない。 */
const KEYS: Readonly<Record<string, Readonly<Record<string, (f: string) => boolean>>>> = {
  "shared/said.ts": { say: (f) => is(f, "words"), sayNumber: (f) => is(f, "words"), sayDate: (f) => is(f, "words"), sayClock: (f) => is(f, "words"), sayForm: (f) => f === WORD_LEDGER, nameFor: (f) => f === "shared/names.ts" || f === "shared/wordNames.ts", heard: (f) => f === RECEIVER, readSaid: (f) => f === "worker/src/deliver.ts" || f === WORD_LEDGER || f === SAID_TEXT || f === "worker/src/cardDoor.ts" },
  "shared/stated.ts": { stated: (f) => is(f, "state"), readState: (f) => is(f, "words", "weight"), keep: (f) => is(f, "state"), keptText: (f) => f === "worker/src/typhoonNotify.ts" },
  "shared/weighed.ts": { weighed: (f) => is(f, "weight"), readWeighed: (f) => is(f, "words") },
  "shared/plotted.ts": { plotted: (f) => is(f, "state"), heardPlotted: (f) => f === RECEIVER, readPlotted: (f) => f === "worker/src/cardDoor.ts" || ["src/ui/todayAnswer/RunCard.tsx", "src/ui/todayAnswer/pastCard.tsx", "src/ui/todayAnswer/PairCards.tsx"].includes(f) },
  "shared/names.ts": { stationNameOf: () => true, sunBandNameOf: () => true },
  "shared/wordNames.ts": { usualNameOf: () => true, dayKindNameOf: () => true, seasonNameOf: () => true, feelNameOf: () => true, windDirNameOf: () => true },
  "worker/src/payload.ts": { sealPayload: (f) => f === "worker/src/deliver.ts", payloadJson: (f) => f === "worker/src/webpush.ts" },
  "worker/src/deliver.ts": { sendToUser: () => true, tellAdmins: (f) => ADMIN_WATCH.includes(f) },
  "worker/src/cardDoor.ts": { cardReply: (f) => f === "worker/src/index.ts", wireOf: () => false, wiresOf: () => false },
};
/** 名前を作るファイルが読んでよい表。ほかのファイルに置いた文を、名前にして差し込めないように。 */
const NAME_SOURCES: Readonly<Record<string, readonly string[]>> = {
  "shared/names.ts": ["shared/said.ts", "shared/stations.json", "shared/timeBands.ts"],
  "shared/wordNames.ts": ["shared/said.ts", "shared/dayKinds.ts", "shared/feel.ts", "shared/ids/windDir.ts", "shared/seasonCalendar.ts", "shared/usual.ts"],
};
/** webpush.ts の、暗号と署名の道具（送る道具 sendPush は封をした中身しか受け取らないので、ここには入れない）。 */
const RAW_PUSH = new Set(["encryptPayload", "vapidAuth"]);
/** 出口の道具を持つファイル。ここには文を書かない。 */
const KEEPERS = Object.keys(KEYS).filter((f) => f !== "shared/said.ts" && f !== "shared/stated.ts" && f !== "shared/weighed.ts").concat("worker/src/webpush.ts");
const SEALED = /\b(Said|Name|Payload|PersonNotice|NoticeWords|SaidCard|Stated|Kept|Weighed|Plotted)\b/;
/** 事実の印の付いた型。作ってよいのは shared/facts.ts の関数（中身を確かめてから印を付ける）だけ。 */
const FACT_MARK = /\b(Day|StationId|Clock)\b/;
/** 画面には Name などの同じ名前の別の型があるので、札の文だけを見る。 */
const SEALED_SCREEN = /\b(Said|SaidCard|Plotted)\b/;
/** 選ばれなくてもいつも出す答えの言葉と、それを読んでよい所（札の台帳 TODAY_CARDS に載らない物）。1 つの言葉に入口は 1 つ。 */
export const ALWAYS_SAID: Readonly<Record<string, string>> = {
  "shared/words/ahead.ts": "src/aheadAnswer.ts", // この先 3 日
  "shared/words/todayPair.ts": "src/todayAnswer.ts", // 今日の答え
  "shared/words/shownDiff.ts": "src/shownDiff.ts", // 見せる差の符号と矢印
  "shared/words/todayBoard.ts": "src/ui/today/TodayBoard.tsx", // 今日のページの札の見出しと添え書き
  "shared/words/feelReason.ts": "src/ui/today/FeelReason.tsx", // 体感が変わったわけの札
  "shared/words/cozySun.ts": "src/ui/today/FeelFlow.tsx", // 体感の一日の流れの札に添える、風をよけられる日なた
  "shared/words/feelFlow.ts": "src/ui/today/FeelFlow.tsx", // 体感の一日の流れの札
  "shared/words/dryDay.ts": "src/ui/today/DryLine.tsx", // 体感の札の、空気の乾きの一言
  "shared/words/daySummary.ts": "src/daySummaryLines.ts", // 1 日のまとめの 6 行
  "shared/words/todaySplit.ts": "src/todaySplit.ts", // 今日の「ここまで／このあと」の 1 行
  "shared/words/rainRadar.ts": "src/rainRadar.ts", // 雨雲レーダーの短い言葉
  "shared/words/rainOutlook.ts": "src/rainRadar.ts", // 雨の見込み（いつ降り出し、いつ上がるか）
  "shared/words/dayTile.ts": "src/ui/day/tileWords.tsx", // 1 日の概要の札の見出しと根拠の行
  "shared/words/dayDiff.ts": "src/dayDiff.ts", // 差の 1 文と、今日ここまでの添え書き
  "shared/words/diffBars.ts": "src/ui/nearBars/barWords.ts", // 気温の差の棒と日の値の棒の言葉
  "shared/words/nearGap.ts": "src/ui/nearBars/barWords.ts", // 前後の日との差の短い形
  "shared/words/dayInsight.ts": "shared/insightText.ts", // 1 日の気づき
  "shared/words/airSummary.ts": "src/airSummary.ts", // 空気質のまとめの 1 行・実測の名前
  "shared/words/airVerdict.ts": "src/airVerdict.ts", // 空気のひとこと
  "shared/words/typhoonTag.ts": "src/ui/TyphoonTag.tsx", // 台風の日の印と名前
  "shared/words/weatherMark.ts": "src/ui/WeatherIcon.tsx", // 天気の絵の「大」の印
  "shared/words/phraseBreaks.ts": "src/ui/PhraseText.tsx", // 空と明るさの言葉の折ってよい所
  "shared/words/claimValue.ts": "src/claimWords.ts", // 1 つの値の「少なくとも」「以下」と、今日ここまでの見出し
  "shared/words/omBias.ts": "src/sourceTag.ts", // 補完の日の目安
  "shared/words/dayRef.ts": "src/dayRef.ts", // 日の呼び方と、対象・比較の見出し
  "shared/words/partText.ts": "src/partText.ts", // 札の見出し・根拠の行・図の説明
  "shared/words/learning.ts": "src/beta/learningText.ts", // 肌感の学習（β）の段階と足りないもの
  "shared/words/timeText.ts": "src/timeText.ts", // 時間の長さと添え書き
  "shared/words/source.ts": "src/sourceTag.ts", // 値の出どころと信頼度
  "shared/words/soramameStop.ts": "src/ui/SoramameStopNote.tsx", // 実測が長く止まっているときの注意書き
  "shared/words/dayStateNote.ts": "src/ui/YearReview.tsx", // 年の概要の、記録の届き具合の 1 行
  "shared/words/moveUsual.ts": "src/ui/forecastHistory/MoveUsual.tsx", // 発表と実績の「何日前の予報は、これまでどれくらい動いたか」
  "shared/words/popMeans.ts": "src/ui/forecastHistory/PopMeans.tsx", // 発表と実績の「週間予報の降水確率がN%のとき、実際に降った割合」
  "shared/words/fetched.ts": "src/fetchedSaid.ts", // 記録・予報の届き具合（取れなかった・読み込み中・見つからない）
};
/** 知らせを送る・組み立てる所の中か（ここで型を any・never にすると、型の守りが外れる）。 */
const inNotice = (v: Visit) => v.up.some((u) => (u.type === "TaggedTemplateExpression" && nameOf(u.tag) === "say") || (u.type === "Property" && /^(title|body|main|more)$/.test(nameOf(u.key))) || (u.type === "CallExpression" && /^(sendToUser|sendPush|cardReply|\w*(Notice|Words))$/.test(lastName(u.callee) || nameOf(u.callee))));
/** 読み込みの文が、出口の道具のどれを、どの名前で読むか（丸ごと・その場の読み込みは「全部」）。 */
function keyReads(n: Node): [string, string][] {
  if (!["ImportDeclaration", "ExportNamedDeclaration", "ExportAllDeclaration", "ImportExpression"].includes(n.type ?? "") || !n.source || n.importKind === "type" || n.exportKind === "type") return [];
  const spec = textOf({ node: as(n.source), up: [n] } as Visit) ?? String(as(n.source).value);
  const to = Object.keys(KEYS).find((k) => spec.replace(/\.(js|ts)$/, "").endsWith(`/${k.split("/").at(-1)!.replace(/\.ts$/, "")}`));
  if (!to) return [];
  if (/ExportAll|ImportExpression/.test(n.type ?? "")) return [[to, "全部"]];
  return (n.specifiers as Node[])
    .filter((s) => s.importKind !== "type" && s.exportKind !== "type")
    .map((s) => [to, /Import(Namespace|Default)/.test(s.type ?? "") ? "全部" : nameOf(n.type === "ExportNamedDeclaration" ? s.local : s.imported) + (nameOf(s.imported ?? s.local) === nameOf(s.local) ? "" : "（別名）")]);
}
/** 送る前に const で受けた知らせ（const n = 条件 ? 作る(…) : null）。送る・有無を見る以外に使っていれば、書き替えたかもしれないので認めない。 */
function keptNotice(w: World, f: string, name: string): Node {
  const uses = w.visits(f).filter((x) => x.node.type === "Identifier" && x.node.name === name && !inType(x));
  const made = uses.filter((x) => as(x.up[0]).type === "VariableDeclarator" && as(x.up[0]).id === x.node && as(x.up[1]).kind === "const");
  const rest = uses.filter((x) => !made.includes(x) && !(as(x.up[0]).type === "ConditionalExpression" && as(x.up[0]).test === x.node) && !(as(x.up[0]).type === "CallExpression" && nameOf(as(x.up[0]).callee) === "sendToUser"));
  if (made.length !== 1 || rest.length) return as(null);
  const init = as(as(made[0]!.up[0]).init);
  return init.type === "ConditionalExpression" && as(init.alternate).type === "Literal" && as(init.alternate).value === null ? as(init.consequent) : init;
}
/** 使う人へ送る所（sendToUser）は、知らせの置き場から読んだ関数の答えを、そのまま渡すだけ。作り替え・別名・型の分からない値は通さない。 */
function sends(w: World, v: Visit, f: string): string | null {
  if (!f.startsWith("worker/") || f === "worker/src/deliver.ts" || !isUse(v) || v.node.name !== "sendToUser") return null;
  const call = as(v.up[0]);
  const given = call.type === "CallExpression" && call.callee === v.node ? as((call.arguments as Node[])[2]) : as(null);
  const made = given.type === "Identifier" ? keptNotice(w, f, String(given.name)) : given;
  const maker = made.type === "CallExpression" && as(made.callee).type === "Identifier" ? nameOf(made.callee) : "";
  const known = w.visits(f).some((x) => x.node.type === "ImportDeclaration" && /^\.{1,2}\/notices\//.test(String(as(x.node.source).value)) && (x.node.specifiers as Node[]).some((s) => nameOf(s.local) === maker && nameOf(s.imported) === maker));
  return known ? null : `知らせの置き場の答えでない物を送る：${code(w, f, call)}`;
}
function exitKeys(w: World): Found[] {
  return each(w, w.files(/^(src|shared|worker)\//), (v, f) => {
    if (/^TS(As|TypeAssertion)/.test(v.node.type ?? "") && ((f.startsWith("src/") ? SEALED_SCREEN : SEALED).test(code(w, f, v.node.typeAnnotation as Node)) || (f !== "shared/facts.ts" && FACT_MARK.test(code(w, f, v.node.typeAnnotation as Node))) || (/^(any|never)$/.test(code(w, f, v.node.typeAnnotation as Node)) && !f.startsWith("src/") && inNotice(v)))) return `型を偽る：${code(w, f, v.node)}`;
    const text = textOf(v);
    if (KEEPERS.includes(f) && text != null && !isLog(v) && JA.test(text)) return `出口に直に書いた文「${text.slice(0, 60)}」`;
    const made = KEYS[f] && !inType(v) && /^Export(Named|Default|All)/.test(v.node.type ?? "") && v.node.exportKind !== "type" ? exportNames(v.node).filter((x) => !KEYS[f]![x]) : [];
    if (made.length) return `出口のファイルから、決めた物でない ${made.join("・")} を出す`;
    if (/^ImportDecl/.test(v.node.type ?? "") && /\/webpush$/.test(String(as(v.node.source).value)) && (v.node.specifiers as Node[]).some((s) => s.type !== "ImportSpecifier" || RAW_PUSH.has(nameOf(s.imported)))) return `送る道具の中身を読む：${code(w, f, v.node)}`;
    const sent = sends(w, v, f);
    if (sent) return sent;
    const bad = keyReads(v.node).filter(([to, name]) => name === "全部" || v.node.type !== "ImportDeclaration" || !KEYS[to]![name]?.(f));
    return bad.length ? bad.map(([to, name]) => `${to} の ${name}`).join("・") : null;
  });
}
/** 出口のファイルが外へ出す、型でない物の名前。 */
const exportNames = (n: Node): string[] => {
  const d = as(n.declaration);
  if (/^TS/.test(d.type ?? "")) return [];
  if (n.type !== "ExportNamedDeclaration") return ["全部"];
  if (d.type === "VariableDeclaration") return (d.declarations as Node[]).flatMap((x) => boundNames(x.id).map(([b]) => b));
  if (d.type) return [nameOf(d.id)];
  return (n.specifiers as Node[]).filter((s) => s.exportKind !== "type").map((s) => nameOf(s.exported));
};
/** 端末で受けた知らせを出す所（public/sw.js）。届いた題と本文をそのまま出す、この形だけ。 */
const PUSH = `self.addEventListener("push", (event) => { let m = {}; try { m = event.data ? event.data.json() : {}; } catch { m = {}; } event.waitUntil( self.registration.showNotification(m.title || "Weather Note", { body: m.body || "", tag: m.tag || "weather-note", renotify: true, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", data: { url: m.url || "/" }, }), ); })`;
const HEARS = ["install", "activate", "fetch", "push", "notificationclick"];
/** 端末に知らせを出す道具。許しを聞く・見るのはよい。 */
const shows = (v: Visit) => {
  const { node: n, up } = v;
  const p = as(up[0]);
  if (inType(v)) return false;
  const name = n.type === "Identifier" || n.type === "PrivateIdentifier" ? n.name : n.type === "Literal" ? n.value : null;
  if (name === "showNotification") return true;
  if (name !== "Notification") return false;
  return !(p.type === "MemberExpression" && p.object === n && /^(permission|requestPermission)$/.test(lastName(p))) && !(p.type === "BinaryExpression" && p.operator === "in" && p.left === n);
};
function shown(w: World): Found[] {
  const whole = (n: Node) => w.src.get(SW)!.slice(n.start as number, n.end as number).replace(/\s+/g, " ");
  const push = w.visits(SW).filter((v) => v.node.type === "CallExpression" && lastName(v.node.callee) === "addEventListener" && whole(v.node) === PUSH);
  const inPush = (v: Visit) => push.some((p) => p.node === v.node || v.up.includes(p.node));
  return [
    ...each(w, w.files(/./), (v, f) => (shows(v) && !(f === SW && inPush(v)) ? `端末に知らせを出す：${code(w, f, v.up[0] as Node)}` : null)),
    ...each(w, [SW], (v) => {
      const n = v.node;
      if (n.type === "CallExpression" && lastName(n.callee) === "addEventListener" && !inPush(v) && !HEARS.filter((h) => h !== "push").includes(String(as((n.arguments as Node[])[0]).value))) return `決めた形でない受け口：${code(w, SW, n)}`;
      return n.type === "Identifier" && (/^(importScripts|onpush|onmessage)$/.test(String(n.name)) || (n.name === "registration" && !inPush(v))) ? code(w, SW, v.up[0] as Node) : null;
    }),
    ...(push.length === 1 ? [] : [{ file: SW, line: 0, what: `知らせを受けて出す所が、決めた形で ${push.length} か所` }]),
  ];
}

export const JA = /[\u3040-\u30ff\u4e00-\u9fff]/;
/** 向き・大小・続きを言う文字（画面と Worker の文を「先に直す物」に分けるための印。守りは、語を選ばない方の決まりが受け持つ）。 */
export const SAYS = /(昨日|今日|明日|前日|翌日|一昨日|前年|去年|今年|平年|ふだん|いつも|先週|実際|同じ日|今朝|＿|）|^)より.*(高|低|多|少な(?!くとも)|強|弱|長|短)|^(より)?(高|低|多|少な)(い|く|かった)$|(?<!・)(上が|下が)(る|り|って|った)(?!・)|続いて|並びました|下回|上回/;
const NEAR = /(ほとんど|だいたい|おおむね|あまり|たいして|さほど)(同じ|変わ)|ほぼ(変わ|等し|一致)|大差|(昨日|今日|前日)並み/;
/** 開発の人が読む文字（例外の文・記録）。 */
export const isLog = (v: Visit) => v.up.some((u) => u.type === "ThrowStatement" || (u.type === "CallExpression" && /^console\./.test(nameOf(u.callee))));
/** 状態の側で、日本語を書いてよい欄：わけ・出どころ・人が読む説明。 */
const NOTE_KEYS = /^(says|source|SOURCE|note|reason|MISS_WORD)$|[wW]hy$|_WHY$|^why$/;
const isNote = (v: Visit) => isLog(v) || v.up.some((u) => (u.type === "Property" && NOTE_KEYS.test(nameOf(u.key))) || (["VariableDeclarator", "FunctionDeclaration"].includes(u.type ?? "") && NOTE_KEYS.test(nameOf(u.id))) || (u.type === "CallExpression" && ["no", "refuse"].includes(nameOf(u.callee))));
/** 言葉の答えの欄。 */
const ANSWER = new Set(["bindings", "wordId", "text", "forms"]);
/** 札選びが見てはいけない欄：言葉の答えの中身と、札の名前のほかの欄（shared/cardWire.ts）。 */
const CARD_INSIDE = new Set([...ANSWER, "main", "more", "basis", "figure"]);
/** この場所で「言葉の答え」とみる欄。text・forms はよくある名前なので、言葉の層を読むファイルだけで見る。 */
const answerFields = (w: World, f: string) => {
  const words = is(f, "words") || w.graph.edges.some((e) => e.from === f && is(e.to, "words"));
  return (x: string) => (words ? ANSWER.has(x) : x === "bindings" || x === "wordId");
};
export const answersIn = (w: World, f: string) => carries(w, f, answerFields(w, f));
/** 答えを使った判断：比べ・場合分け・表引き・調べる道具。描く（文字に差し込む・渡す・目盛りに写す）のはよい。 */
export function decides(w: World, f: string, on: (n: unknown) => boolean, skip: (v: Visit) => boolean = () => false): Found[] {
  return each(w, [f], (v) => {
    const n = v.node;
    if (inType(v) || skip(v) || isEdgeSearch(v)) return null;
    if (n.type === "BinaryExpression") {
      const nil = [n.left, n.right].some((x) => { const b = bare(x); return (b.type === "Literal" && b.value === null) || (b.type === "Identifier" && b.name === "undefined"); });
      const looks = RELATION.has(String(n.operator)) || (EQUAL.has(String(n.operator)) && ![n.left, n.right].some((x) => bare(x).type === "UnaryExpression" && bare(x).operator === "typeof"));
      return looks && !nil && (on(n.left) || on(n.right)) ? code(w, f, n) : null;
    }
    if (n.type === "SwitchStatement") return on(n.discriminant) ? `switch (${code(w, f, n.discriminant as Node)})` : null;
    if (n.type === "MemberExpression" && n.computed) return bare(n.property).type !== "Literal" && on(n.property) && !on(n.object) ? code(w, f, n) : null;
    if (n.type !== "CallExpression") return null;
    const m = lastName(n.callee);
    const about = bare(n.callee).type === "MemberExpression" ? as(bare(n.callee).object) : null;
    if (nameOf(n.callee) === "Math.sign") return on(n.arguments) ? code(w, f, n) : null;
    return /^(includes|startsWith|endsWith|indexOf|match|matchAll|test|exec|search|has|get|localeCompare)$/.test(m) && (on(n.arguments) || (about != null && on(about))) ? code(w, f, n) : null;
  });
}
/** 並びの端を探す形（if (p.v < lo) lo = p.v）。目盛りの幅を決めるだけで、線ではない。 */
export const isEdgeSearch = (v: Visit) => {
  const p = as(v.up[0]);
  const set = p.type === "IfStatement" && !p.alternate && p.test === v.node ? as(as(p.consequent).expression) : as(null);
  const sides = [nameOf(v.node.left), nameOf(v.node.right)];
  const made = [nameOf(set.left), nameOf(set.right)];
  return set.type === "AssignmentExpression" && set.operator === "=" && sides.every((x) => x !== "") && sides.toSorted().join() === made.toSorted().join();
};
/** 線：答えの数を、答えでない物（数・定数・設定）と大小で比べる。答えどうしの大小（目盛りの端を探す）は入れない。 */
export const isLine = (v: Visit, on: (n: unknown) => boolean) => !isEdgeSearch(v) && v.node.type === "BinaryExpression" && !inType(v) && RELATION.has(String(v.node.operator)) && on(v.node.left) !== on(v.node.right);
/** 札の置き場の型に書いてよい、どこにでもある型の名前。D1Database・Env・Function など、中から何かを読める物は入れない。 */
const PLAIN_TYPES = new Set(["Readonly", "ReadonlyArray", "ReadonlyMap", "ReadonlySet", "Array", "Record", "Partial", "Pick", "Omit", "Extract", "Exclude", "NonNullable", "Response", "const"]);
/** 書いてよい関数の型は、この 2 つだけ：札 1 枚を作る関数（事実を渡して札を受け取る）と、落ちたわけを渡すだけの関数（何も返らないので、データは読めない）。 */
const PLAIN_CALLS: Readonly<Record<string, string>> = { "worker/src/cards/card.ts": "(facts: CardFacts) => SaidCard | null", "worker/src/cardDoor.ts": "(why: string) => void" };
/** データを自分で読む形：待つ・約束・その場の読み込みと、読む道具を隠して受け取れる型（関数・何でも入る型・道具の型）。D1・R2・fetch の答えは、待たないと中を見られない。 */
function readsData(w: World, f: string): Found[] {
  const known = new Set(w.visits(f).flatMap(({ node: n }) => (/^Import.*Specifier$/.test(n.type ?? "") ? [nameOf(n.local)] : /^TS(Interface|TypeAlias)Declaration$/.test(n.type ?? "") ? [nameOf(n.id)] : n.type === "TSTypeParameter" ? [typeof n.name === "string" ? n.name : nameOf(n.name)] : [])));
  return each(w, [f], (v) => {
    const n = v.node;
    if (n.async === true || n.await === true || n.generator === true || ["AwaitExpression", "YieldExpression", "ImportExpression", "TSImportType"].includes(n.type ?? "")) return `待つ・その場で読む：${code(w, f, n)}`;
    if (n.type === "MemberExpression" && /^(then|catch|finally)$/.test(lastName(n))) return `待つ：${code(w, f, n)}`;
    if (n.type === "TSFunctionType" && w.src.get(f)!.slice(n.start as number, n.end as number) === PLAIN_CALLS[f]) return null;
    if (["TSAnyKeyword", "TSUnknownKeyword", "TSObjectKeyword", "TSFunctionType", "TSConstructorType", "TSMethodSignature", "TSCallSignatureDeclaration", "TSTypeQuery"].includes(n.type ?? "")) return `読む道具を隠せる型：${code(w, f, v.up[0] as Node)}`;
    const name = n.type === "TSTypeReference" ? code(w, f, n.typeName as Node).split(".")[0]! : "";
    return name && !known.has(name) && !PLAIN_TYPES.has(name) ? `どこの物か分からない型 ${name}` : null;
  });
}
/** 1 つの写しの中で 1 度だけたどる。 */
export const once = <T>(make: (w: World) => T) => { const m = new WeakMap<World, T>(); return (w: World): T => m.get(w) ?? (m.set(w, make(w)), m.get(w)!); };
export const answersAcross = once((w) => carriesAcross(w, screens(w), (f) => answerFields(w, f)));

const readsClock = (w: World, f: string) =>
  each(w, [f], (v) => {
    const { node: n } = v;
    if (!isUse(v)) return null;
    const p = as(v.up[0]);
    if (n.name === "Date") return (p.type === "NewExpression" && (p.arguments as Node[]).length) || (p.type === "MemberExpression" && ["UTC", "parse"].includes(lastName(p))) ? null : code(w, f, p);
    if (["performance", "Temporal", "Intl", "globalThis"].includes(String(n.name))) return code(w, f, p);
    return /^(jstToday|jstHour)$/.test(String(n.name)) && !(p.type === "CallExpression" && p.callee === n && (p.arguments as Node[]).length) ? `${n.name} を時刻を渡さずに使う` : null;
  });

/** 向きを表す矢印と符号：それだけの文字か、すぐ後ろに値を差し込む形。前に値がある「20+」や日付の区切りは入らない。 */
const SIGN = /[↑↓↗↘⬆⬇⇧⇩▲▼△▽]\s*(＿|$)|(^|[^\d\w＿])[+＋−±]\s*(＿|$)/;

// ---- 画面の、気象の値どうしの引き算と比べ（screen.diff。12/25 渡辺さん「気象の値だけに絞る」）

/** 値を運ぶ・描くだけの所：写しの新しさや取得元の順、予定の順、図の寸法、指の動き、肌感の係数が並ぶ。ここでは、名前から気象の欄と分かる値（row.max など）どうしだけを見る。 */
const CARRIERS = /^src\/(data|design|ui\/figures|beta\/engine)\/|^src\/ui\/sheetMotion\.ts$/;
const ITEMS = new Set<string>([...Object.keys(ROW_ITEMS.day), ...Object.keys(ROW_ITEMS.hour)]);
const isItem = (field: string, whole: string) => ITEMS.has(field) && !/^(Math|styles?)\./.test(whole);
/** 気象の値の欄と、主張の値（v）。 */
const isValue = (field: string, whole: string) => field === "v" || isItem(field, whole);
const valuesAcross = once((w) => carriesAcross(w, screens(w), () => isValue, false));
/** 同じ欄を変数で引いた 2 つの値（a[k] と b[k]）。 */
const sameField = (a: unknown, b: unknown) => { const [x, y] = [bare(a), bare(b)]; return [x, y].every((n) => n.type === "MemberExpression" && n.computed && bare(n.property).type === "Identifier") && nameOf(as(x).property) === nameOf(as(y).property) && nameOf(as(x).object) !== nameOf(as(y).object); };
const minus = (n: unknown) => { const x = bare(n); const y = x.type === "LogicalExpression" ? bare(x.left) : x; return y.type === "BinaryExpression" && y.operator === "-" ? y : null; };
const SIZES = /^(x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|width|height)$/;
/** 図の寸法：目盛りの中の位置 (q − 端) / (端 − 端) か、図の線と面の大きさに使う、同じ目盛りで引いた 2 点の間 x(a) − x(b)。その答えを大小に使えば、寸法とみない。 */
function isSize(v: Visit): boolean {
  const n = v.node;
  if (n.operator !== "-") return false;
  const inside = v.up.slice(0, v.up.findIndex((u) => /Function/.test(u.type ?? "")) >>> 0);
  if (inside.some((u) => u.type === "BinaryExpression" && (RELATION.has(String(u.operator)) || EQUAL.has(String(u.operator))))) return false;
  const share = inside.find((u) => u.type === "BinaryExpression" && u.operator === "/");
  if (share) {
    const [part, whole] = [minus(share.left), minus(share.right)];
    if (part && whole && (part === n || whole === n) && bare(part.right).type === "Identifier" && nameOf(part.right) === nameOf(whole.right)) return true;
  }
  const [a, b] = [bare(n.left), bare(n.right)];
  const sameScale = [a, b].every((c) => c.type === "CallExpression" && bare(c.callee).type === "Identifier" && (c.arguments as Node[]).length === 1) && nameOf(a.callee) === nameOf(b.callee);
  return sameScale && inside.some((u) => u.type === "JSXAttribute" && SIZES.test(String(as(u.name).name)));
}
const homeOf = (v: Visit) => v.up.find((u) => /Function/.test(u.type ?? ""));
/** 気象の欄そのもの（row.max）か、同じ関数の中でそれを入れた変数を含む式か。carries は名前だけで追うので、w・d のような短い名前が並ぶ CARRIERS では別の物まで鳴る。 */
function plainItems(w: World, f: string): (n: unknown, v: Visit) => boolean {
  const names = new Map<Node | undefined, Set<string>>();
  const has = (n: unknown, home: Node | undefined): boolean => {
    const x = bare(n);
    if (x.type === "Identifier") return !!names.get(home)?.has(String(x.name));
    if (x.type === "MemberExpression") return isItem(lastName(x), nameOf(x));
    if (x.type === "CallExpression") return (x.arguments as Node[]).some((a) => has(a, home));
    return (x.type === "LogicalExpression" || (x.type === "BinaryExpression" && ["+", "-", "*", "/"].includes(String(x.operator)))) && (has(x.left, home) || has(x.right, home));
  };
  for (const v of w.visits(f)) if (v.node.type === "VariableDeclarator" && as(v.node.id).type === "Identifier" && has(v.node.init, homeOf(v))) (names.get(homeOf(v)) ?? names.set(homeOf(v), new Set()).get(homeOf(v))!).add(nameOf(v.node.id));
  return (n, v) => has(n, homeOf(v));
}
function comparedValues(w: World): Found[] {
  return screens(w).flatMap((f) => {
    const carrier = CARRIERS.test(f);
    const on = carrier ? plainItems(w, f) : valuesAcross(w)(f);
    return each(w, [f], (v) => {
      const n = v.node;
      if (inType(v) || n.type !== "BinaryExpression" || isText(n) || isEdgeSearch(v) || !(n.operator === "-" || RELATION.has(String(n.operator)) || EQUAL.has(String(n.operator)))) return null;
      return ((on(n.left, v) && on(n.right, v)) || (!carrier && sameField(n.left, n.right))) && !isSize(v) ? code(w, f, n) : null;
    });
  });
}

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

export const RULES: readonly Rule[] = [
  {
    id: "place.known",
    says: "shared と Worker のファイルは、どの層の物かが決まっている（test/layers/place.ts に無いファイルを足さない）",
    status: "decided",
    find: (w) => w.files(/^(shared|worker)\//).filter((f) => placeOf(f) == null).map((file) => ({ file, line: 0, what: "置き場が決まっていない（test/layers/place.ts）" })),
  },
  {
    id: "place.inside",
    says: "アプリのコードは src・shared・worker/src に置き、ほかの置き場のコードを読み込まない（見張りの目の届かない所に文や計算を置かない）",
    status: "decided",
    find: (w) => {
      const known = new Set(w.graph.files);
      return [
        ...edges(w, (e) => !known.has(e.to) && !DATA.test(e.to)),
        ...w.graph.unresolved.filter((u) => !(u.spec === "(import.meta.glob)" && u.from.startsWith("src/"))).map((u) => ({ file: u.from, line: 0, what: `どこを読むか分からない：${u.spec}` })),
        ...Object.entries(w.graph.facts).flatMap(([file, x]) => x.external.filter((e) => !PACKAGES.has(e)).map((e) => ({ file, line: 0, what: `package.json に無い読み込み：${e}` }))),
        ...w.files(/^public\//).filter((f) => f !== SW).map((file) => ({ file, line: 0, what: "public に置いたコード" })),
      ];
    },
  },
  {
    id: "place.readsWords",
    says: "言葉の層を読むのは、画面・Worker の札・使う人への知らせ・気づきに文を付ける所（join）の置き場だけ（状態・WPE・札選び・事実・取得は型でも読まない）",
    status: "decided",
    find: (w) => edges(w, (e) => is(e.to, "words") && !e.from.startsWith("src/") && !is(e.from, "words", "card", "notice", "join")),
  },
  {
    id: "place.readsState",
    says: "事実と Worker の取得は、札の状態・札選び・WPE の札の部品を読まない（札を決めるのは札の置き場だけ）",
    status: "decided",
    find: (w) => edges(w, (e) => is(e.from, "fact", "server") && is(e.to, "state", "select", "card")),
  },
  {
    id: "record.only",
    says: "判定の記録の置き場は、事実・取得・状態だけを読み、呼ばれるのは定時処理からだけ（画面・札・知らせへの道にしない）",
    status: "decided",
    find: (w) => edges(w, (e) => (is(e.from, "record") && !is(e.to, "record", "fact", "server", "state")) || (is(e.to, "record") && !is(e.from, "record") && e.from !== "worker/src/index.ts")),
  },
  {
    id: "answer.only",
    says: "状態の出口（answers）は、事実・取得・状態だけを読み、呼ばれるのは道の入口からだけ（文・札・知らせを作らない）",
    status: "decided",
    find: (w) => edges(w, (e) => (is(e.from, "answer") && !is(e.to, "answer", "fact", "server", "state")) || (is(e.to, "answer") && !is(e.from, "answer") && e.from !== "worker/src/index.ts")),
  },
  {
    id: "words.rawRow",
    says: "言葉の層が型で読むのは、状態の側の答えだけ（元の行も、別名で出した元の行も受け取らない）",
    status: "decided",
    find: (w) => edges(w, (e) => is(e.from, "words") && e.kind === "type" && !is(e.to, "words", "state", "weight", "wpe") && !(e.to in TOOLS)),
  },
  {
    id: "words.reads",
    says: "言葉の層が実行時に読むのは、言葉の層の中と、名前で決めた書き方の道具だけ",
    status: "decided",
    find: (w) => toolReads(w, at(w, "words"), (to) => is(to, "words")),
  },
  { id: "words.calc", says: "言葉の層の中で数の計算をしない（認めた道具と、文字をつなぐことだけ）", status: "decided", find: (w) => at(w, "words").flatMap((f) => calcOf(w, f)) },
  { id: "words.line", says: "言葉の層の中に線と判断を置かない（大小・数との一致・数の直書き）。状態の名前との一致だけで文を選ぶ", status: "draft", find: (w) => at(w, "words").flatMap((f) => lineOf(w, f)) },
  { id: "clock", says: "言葉・状態・重さ・札選び・Worker の札は時計を読まない（今の時刻は呼ぶ側から受け取る）", status: "decided", find: (w) => at(w, "words", "state", "weight", "select", "card", "notice").flatMap((f) => readsClock(w, f)) },
  { id: "screen.byAnswer", says: "今日のページと札は、言葉の答えの中身（文・id・差し込んだ物）で判断しない。描くだけ", status: "decided", find: (w) => [...at(w, "words"), ...screens(w)].flatMap((f) => { const on = f.startsWith("src/") ? answersAcross(w)(f) : answersIn(w, f); return decides(w, f, on, (v) => f.startsWith("src/") && isLine(v, on)); }) },
  { id: "select.reads", says: "札選びは言葉の層を読まない（型も）。状態と条件で選び、選んだ札に言葉を付けるのはその後", status: "draft", find: (w) => edges(w, (e) => is(e.from, "select") && is(e.to, "words")) },
  {
    id: "select.byText",
    says: "札選びは札の名前だけを見る（言葉の答えの中身も、札の文・根拠・図も見ない）",
    status: "decided",
    find: (w) => each(w, at(w, "select"), (v, f) => (inType(v) ? null : v.node.type === "Literal" && CARD_INSIDE.has(String(v.node.value)) && as(v.up[0]).type !== "MemberExpression" ? `欄の名前 ${String(v.node.value)}` : v.node.type === "MemberExpression" && CARD_INSIDE.has(lastName(v.node)) ? code(w, f, v.node) : v.node.type === "ObjectPattern" && (v.node.properties as Node[]).some((p) => CARD_INSIDE.has(nameOf(p.key))) ? code(w, f, v.node) : null)),
  },
  {
    id: "screen.calc",
    says: "今日のページと共通の部品は、X1 の差の計算と WPE の内部を呼ばない（直にも、shared の別のファイルを挟んでも）。公開の入口と、名前で認めた数の表・比べる日を決める関数（CALC_NAMED）だけ",
    status: "decided",
    find: (w) => {
      const seen = new Set(screens(w));
      const runtime = w.graph.edges.filter((e) => e.kind === "runtime");
      for (const f of seen) for (const e of runtime) if (e.from === f && (placeOf(e.to) === "fact" || (e.to.startsWith("shared/") && placeOf(e.to) == null))) seen.add(e.to);
      return [...edges(w, (e) => e.kind === "runtime" && seen.has(e.from) && CALC.test(e.to) && !(e.to in CALC_NAMED)), ...otherNames(w, [...seen].filter((f) => /\.tsx?$/.test(f)), CALC_NAMED)];
    },
  },
  {
    id: "screen.words",
    says: "今日のページは、データで変わる日本語（値を差し込む文・条件で選ぶ言葉）を自分で作らない。いつも同じ見出し・説明と、押す物の名前は後で決める（12/24 渡辺さん「先に気象の文だけ」）",
    status: "decided",
    find: (w) => { const tables = looked(w); return each(w, screens(w), (v) => { const t = textOf(v); return t != null && JA.test(t) && !SAYS.test(t) && !isLog(v) && isMade(v, tables) ? `「${t.trim().slice(0, 60)}」` : null; }); },
  },
  { id: "screen.diff", says: "今日のページと共通の部品は、気象の値どうしを自分で引いたり比べたりしない（向きと差は状態の側が決める）。図の寸法と、保存・出どころの順は対象外（12/25 渡辺さん）", status: "decided", find: comparedValues },
  { id: "screen.sign", says: "今日のページと共通の部品は、矢印と符号（↑ ↓ + −）を自分で付けない。文と同じに、向きは状態の側から、書き方は言葉の層から受け取る（12/24 渡辺さん）", status: "decided", find: (w) => each(w, screens(w), (v, f) => { const t = textOf(v); return t != null && SIGN.test(t) ? `「${t.trim()}」：${code(w, f, v.up[0] as Node)}` : null; }) },
  {
    id: "state.readsWords",
    says: "状態の側（主張・X1・WPE）は、言葉を作る insights やふり返りの文を型でも読まない",
    status: "decided",
    find: (w) => edges(w, (e) => is(e.from, "state", "wpe") && (is(e.to, "insights") || /^shared\/(weatherWords|reviewText|recent|rainAsOf)\.ts$/.test(e.to))),
  },
  { id: "insights.reads", says: "言葉を作る insights は、WPE の演算と内部を実行時に読まない（境目の表 ledger は別の決まり）", status: "decided", find: (w) => edges(w, (e) => is(e.from, "insights") && e.kind === "runtime" && CALC.test(e.to) && e.to !== "shared/wpe/ledger.ts") },
  {
    id: "card.pure",
    says: "Worker の札と、使う人への知らせの置き場は、状態と言葉をつなぐだけ（計算・線・日本語を持たず、決めた道具と、言葉・状態・札選び・WPE の公開の入口だけを読む）",
    status: "decided",
    find: (w) =>
      at(w, "card", "notice").flatMap((f) => [
        ...toolReads(w, [f], (to) => is(to, "words", "state", "weight", "select", "card") && !CALC.test(to)),
        ...calcOf(w, f),
        ...lineOf(w, f),
        ...decides(w, f, answersIn(w, f)),
        ...each(w, [f], (v) => { const t = textOf(v); return t != null && JA.test(t) && !isLog(v) ? `「${t.slice(0, 60)}」` : null; }),
      ]),
  },
  {
    id: "join.only",
    says: "気づきに文を付ける所（join）は、気づきの状態を言葉に渡すだけ（計算・線・場合分け・日本語を持たず、気づきと言葉だけを読む）。読むのは画面と、AI の言い回しを作る Worker（summaryText.ts）だけ",
    status: "decided",
    find: (w) => [
      ...at(w, "join").flatMap((f) => [
        ...toolReads(w, [f], (to) => is(to, "words") || to === "shared/insights/index.ts"),
        ...calcOf(w, f),
        ...lineOf(w, f),
        ...decides(w, f, answersIn(w, f)),
        ...each(w, [f], (v) => { const t = textOf(v); return t != null && JA.test(t) && !isLog(v) ? `「${t.slice(0, 60)}」` : null; }),
      ]),
      ...edges(w, (e) => is(e.to, "join") && !e.from.startsWith("src/") && e.from !== "worker/src/summaryText.ts"),
    ],
  },
  {
    id: "card.reads",
    says: "Worker の札の置き場と出口は、データを自分で読まない（読んだ事実を引数で受け取る。待つ処理・取得や保存のファイル・読む道具を隠せる型を持たない）。札を読めるのは出口だけ",
    status: "draft",
    find: (w) => [
      ...at(w, "card", "door").flatMap((f) => readsData(w, f)),
      ...edges(w, (e) => is(e.from, "card") && !is(e.to, "words", "state", "weight", "select", "card", "wpe", "fact") && e.to !== "shared/cardWire.ts"),
      ...edges(w, (e) => is(e.from, "door") && !is(e.to, "card") && !["shared/said.ts", "shared/plotted.ts", "shared/todaySelect.ts", "shared/cardWire.ts"].includes(e.to)),
      ...edges(w, (e) => is(e.to, "card") && !is(e.from, "card", "door")),
      ...at(w, "door").flatMap((f) => [...calcOf(w, f).filter((x) => !/^(Response|TypeError) を使う/.test(x.what)), ...lineOf(w, f)]),
    ],
  },
  {
    id: "state.sentence",
    says: "状態の側（主張・X1）は文を持たない（日本語を書いてよいのは、わけ・出どころ・説明の欄、例外の文、届いた物の確かめだけ）",
    status: "decided",
    find: (w) => each(w, at(w, "state"), (v, f) => { const t = textOf(v); const p = as(v.up[0]); const checks = f === "shared/x1/wire.ts" && p.type === "ReturnStatement"; return t != null && JA.test(t) && !isNote(v) && !checks && !(p.type === "BinaryExpression" && EQUAL.has(String(p.operator))) ? `「${t.slice(0, 60)}」` : null; }),
  },
  {
    id: "state.wordBounds",
    says: "状態の側（主張・X1）が、言葉の境目の表 WORD_BOUNDS から読んでよいのは、続きを切る線 WORD_BOUNDS.nearSame.run だけ（状態の線。置き場をこの表の 1 か所にするのは 2026-12-24 渡辺さんの決定）",
    status: "decided",
    find: (w) => each(w, at(w, "state"), (v) => {
      if (v.node.type === "ImportSpecifier") return nameOf(v.node.imported) === "WORD_BOUNDS" && nameOf(v.node.local) !== "WORD_BOUNDS" ? "WORD_BOUNDS を別の名前で読む" : null;
      if (v.node.type !== "Identifier" || v.node.name !== "WORD_BOUNDS" || as(v.up[0]).type === "ImportSpecifier") return null;
      const [near, run] = [as(v.up[0]), as(v.up[1])];
      const isRun = near.type === "MemberExpression" && near.object === v.node && lastName(near) === "nearSame" && run.type === "MemberExpression" && run.object === near && lastName(run) === "run";
      return isRun ? null : "WORD_BOUNDS の、続きを切る線でない所を読む";
    }),
  },
  {
    id: "state.facts",
    says: "状態を作る関数は、事実だけを受け取り（線の値・真偽・状態の名前を渡せない）、中の見えない型（Stated・Kept）だけを返す",
    status: "draft",
    find: (w) => [...stateFacts(w), ...keptOpened(w)],
  },
  {
    id: "state.handed",
    says: "Worker の札と知らせの置き場が読む言葉は、状態 1 つだけを受け取り、文だけを返す。置き場の中で、どの文にするかを選ばない（無ければ何も出さない、だけはよい）",
    status: "draft",
    find: (w) => at(w, "card", "notice").flatMap((f) => [...handedOver(w, f), ...each(w, [f], (v) => chooses(w, f, v))]),
  },
  {
    id: "weight.place",
    says: "重さは事実・状態・重さの線の表だけを読み、状態より前の層からは読まれない。線の表を読めるのは重さだけ。言葉は重さを型だけで読む",
    status: "draft",
    find: weightPlace,
  },
  {
    id: "weight.shape",
    says: "重さのファイルが出す関数は 1 つだけを受け取る：状態 1 つを受け取り Weighed を返すか、状態の答え 1 つを受け取り段の名前（真偽だけ）を返す。線の値を引数で渡せない",
    status: "draft",
    find: weightShape,
  },
  { id: "card.ledger", says: "札のファイルは 1 枚ぶんで（1 枚に 1 つ）、入れる文は札の台帳（TODAY_CARDS）でその札に書いた言葉だけ。一覧（today.ts）は札の関数を 1 度ずつ並べるだけ", status: "draft", find: cardLedger },
  { id: "card.route", says: "札の道は 1 本：Worker は出口の答えをそのまま返し、端末は受け口 1 つで受け、描く部品 1 つが 1 字も変えずに描く（受け口・描く部品・出口は決めた全文のとおり）", status: "draft", find: cardRoute },
  { id: "worker.sentence", says: "Worker の取得と知らせは、向きや大小を言う文を持たない（札の文は言葉の層から受け取る）", status: "decided", find: (w) => each(w, at(w, "server"), (v) => { const t = textOf(v); return t != null && SAYS.test(t) && !isLog(v) ? `「${t.trim().slice(0, 60)}」` : null; }) },
  {
    id: "exit.keys",
    says: "使う人に届く文を作れるのは言葉の層だけ、出口で文字に戻せるのは送る所だけ（作る・読む・封をする道具を、決めた所の外で読み込まない）",
    status: "draft",
    find: (w) => [...exitKeys(w), ...edges(w, (e) => e.from in NAME_SOURCES && e.kind === "runtime" && !NAME_SOURCES[e.from]!.includes(e.to)), ...shown(w)],
  },
  {
    id: "exit.tag",
    says: "言葉の層は、文を say の後ろにそのまま書く（関数として呼ばない・別名にしない。外から来た文字を差し込めないのは型と実行時の守り）",
    status: "draft",
    find: (w) => each(w, at(w, "words"), (v, f) => (isUse(v) && v.node.name === "say" && as(v.up[0]).type !== "TaggedTemplateExpression" ? code(w, f, v.up[0] as Node) : null)),
  },
  { id: "screen.line", says: "今日のページは、言葉の答えの数に線を引かない（変数に取ってからでも）", status: "decided", find: (w) => screens(w).flatMap((f) => { const on = answersAcross(w)(f); return each(w, [f], (v) => (isLine(v, on) ? code(w, f, v.node) : null)); }) },
  {
    id: "ledger.words",
    says: "言葉の層の言葉を読む所は、置き場所や間のファイルによらず、札の台帳（TODAY_CARDS）にある言葉だけを読む（いつも出す答えの言葉は、決めた入口 1 つだけが読む）",
    status: "decided",
    find: (w) => {
      const listed = new Set<string>([...TODAY_CARDS.flatMap((c) => c.words), "shared/words/rule.ts", "shared/words/fallback.ts", "shared/words/verdict.ts"]);
      const notices = "shared/words/notices.ts"; // 知らせの文。読めるのは知らせの置き場だけ
      return edges(w, (e) => !is(e.from, "words") && e.kind === "runtime" && is(e.to, "words") && !listed.has(e.to) && !(e.to === notices && is(e.from, "notice")) && ALWAYS_SAID[e.to] !== e.from);
    },
  },
  { id: "screen.sentence", says: "今日のページは、向きや大小を言う文を自分で作らない（言葉の正本から受け取る）", status: "decided", find: (w) => each(w, screens(w), (v) => { const t = textOf(v); return t != null && SAYS.test(t) && !isLog(v) ? `「${t.trim().slice(0, 60)}」` : null; }) },
  { id: "elsewhere.sentence", says: "今日のページが読む shared のうち、言葉の層の外（insights など）で、向きや大小を言う文を作らない", status: "decided", find: (w) => each(w, at(w, "insights", "fact").filter((f) => inToday(w, f)), (v) => { const t = textOf(v); return t != null && SAYS.test(t) && !isLog(v) ? `「${t.trim().slice(0, 60)}」` : null; }) },
  { id: "near.synonym", says: "「ほぼ同じ」を別の言い方で言わない（決めた線を通らないため。並べた言い方だけを見る補いの決まり）", status: "decided", find: (w) => each(w, w.files(/^(src|shared)\//).filter((f) => is(f, "words") || inToday(w, f)), (v) => { const t = textOf(v); return t != null && NEAR.test(t) ? `「${t.trim().slice(0, 60)}」` : null; }) },
  { id: "guard.allowList", says: "言葉の向きの見張りに、許す一覧の項目が無い（足して緑にしない）", status: "decided", find: (w) => { const f = "test/words/direction.test.ts"; const vs = w.visits(f); const d = vs.find((v) => v.node.type === "VariableDeclarator" && nameOf(v.node.id) === "WORDS_MAY_REACH"); return d && bare(d.node.init).type === "ArrayExpression" && !(bare(d.node.init).elements as Node[]).length ? [] : [{ file: f, line: d?.line ?? 0, what: d ? code(w, f, d.node) : "WORDS_MAY_REACH が無い" }]; } },
  {
    id: "guard.whole",
    says: "見張りの試験は、決めた形（it・describe をそのまま呼び、途中で抜けず、確かめる）だけ。飛ばす・別名・早く抜ける形を通さない",
    status: "decided",
    find: (w) => [
      ...GUARDS.flatMap((g) => {
        const own = w.visits(g);
        const out = each(w, [g], (v) => {
          const { node: n, up } = v;
          const p = as(up[0]);
          if (n.type === "ImportSpecifier" && nameOf(n.imported) !== nameOf(n.local) && /^(it|test|describe|expect)$/.test(nameOf(n.imported))) return `別名 ${nameOf(n.local)}`;
          if (isUse(v) && /^(it|test|describe|suite)$/.test(String(n.name))) {
            const eachOf = p.type === "MemberExpression" && !p.computed && lastName(p) === "each";
            if (!eachOf && !(p.type === "CallExpression" && p.callee === n)) return `${n.name} をそのまま呼んでいない：${code(w, g, as(up[1]).type === "CallExpression" ? up[0]! : p)}`;
          }
          if (["VariableDeclarator", "FunctionDeclaration"].includes(n.type ?? "") || /Function/.test(n.type ?? "")) {
            const made = [...boundNames(n.id), ...((n.params as Node[] | undefined) ?? []).flatMap((q) => boundNames(q))].map(([x]) => x).find((x) => /^(it|test|describe|expect)$/.test(x));
            if (made) return `${made} をすり替えている`;
          }
          if (n.type === "ImportSpecifier" && nameOf(n.imported) === "vi") return "物をすり替える道具（vi）";
          const checks = n.type === "CallExpression" && nameOf(n.callee) === "expect";
          if (checks && up.some((u) => u.type === "TryStatement")) return "落ちるのを飲み込む形の中の expect";
          if (checks && bare((n.arguments as Node[])[0]).type === "Literal") return "決まった値だけを確かめる expect";
          if (n.type !== "CallExpression" || !/^(it|test|describe)$/.test(nameOf(n.callee))) return null;
          if (up.some((u) => ["ConditionalExpression", "LogicalExpression"].includes(u.type ?? "") || (u.type === "IfStatement" && !/^process\.env\.\w+WRITE$/.test(nameOf(u.test))))) return `条件の中の ${nameOf(n.callee)}`;
          if (up.some((u) => u.type === "IfStatement")) return null; // 一覧を書き直す道具（環境変数を付けたときだけ）
          const body = (n.arguments as Node[]).find((a) => /Function/.test(a.type ?? ""));
          if (!body) return `中身の無い ${nameOf(n.callee)}`;
          if ((n.arguments as Node[]).some((a) => a.type === "ObjectExpression" && (a.properties as Node[]).some((x) => nameOf(x.key) !== "timeout"))) return `設定つきの ${nameOf(n.callee)}`;
          if (nameOf(n.callee) !== "describe" && (body.params as Node[]).length) return "試験の中から飛ばせる引数";
          const inner = own.filter((x) => x.up.includes(body));
          if (inner.some((x) => x.node.type === "ReturnStatement" && x.up.find((u) => /Function/.test(u.type ?? "")) === body)) return `途中で抜ける ${nameOf(n.callee)}`;
          return nameOf(n.callee) === "describe" || inner.some((x) => (x.node.type === "CallExpression" && nameOf(x.node.callee) === "expect") || x.node.type === "ThrowStatement") ? null : "何も確かめない試験";
        });
        return out;
      }),
      ...each(w, [CONFIG], (v) => (v.node.type === "Property" && !["test", "include", "environment", "testTimeout"].includes(nameOf(v.node.key)) ? `試験を回す設定 ${nameOf(v.node.key)}` : v.node.type === "Property" && nameOf(v.node.key) === "include" && code(w, CONFIG, v.node.value as Node) !== '["test/**/*.test.ts"]' ? "試験を回す範囲を変えた" : null)),
    ],
  },
];

export function violationsOf(w: World, rules: readonly Rule[]): Violation[] {
  return rules.flatMap((r) => r.find(w).map((v) => ({ rule: r.id, ...v, scope: w.scope(v.file) })));
}
/** 行を使わない鍵（行は動くので、増えたかどうかは鍵の数で見る）。 */
export const keyOf = (v: Pick<Violation, "rule" | "file" | "what">) => `${v.rule}|${v.file}|${v.what}`;
export const textLine = (v: Violation) => `${v.file}${v.line ? `:${v.line}` : ""} ${v.what}`;
