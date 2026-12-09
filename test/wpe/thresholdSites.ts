// 閾値の見張り（WPE M6 Phase 7 P4b、集計の契約 4 章 照らし 4、P4 設計審査 12/9 M6-P4-06・07）：構文木（calcSites の walkWithFns）で、
// 「数の直書きとの比べ」を数える。見張りの 3 層のうちの 1 層目（構文）。2 層目（意味と正本：定義・向き・値・単位・版）は
// test/wpe/thresholds.test.ts、3 層目（振る舞い：境界・欠測・記録との一致）は各段の試験が受け持つ。1 つで全部を保証しない。
//
// 数える形：比べ（< <= > >=）の片側が数の直書きで、もう片側が
//   - field：気象の欄の名前（rain・max・min・sun・visibility ほか）を含む式、または
//   - callback：配列の filter・some・every・find・findIndex・findLast、longestRun に渡した関数の引数（`.filter((v) => v >= 1)` の v）
// 見つけられない形（M6-P4-06、ここで保証しない）：
//   - 定数に入れてから比べる（`const limit = 1; rain >= limit`）
//   - 判定を関数に包んで渡す（`const isRainy = (v) => v >= 1; values.filter(isRainy)`：包んだ関数の中の v は callback ではない）
//   - 計算で表した条件（`rain * 10 >= 10`：片側が欄の名前を含めば field で数えるが、意味は読めない）
//   - 欄の名前を通らない変数名どうし（`const x = row.rain; x >= 1`）、文字列の中の数、正規表現
// 補う範囲：意味の台帳と判定条件の記録（thresholds.test.ts）、公開入口と演算の試験（agg.test.ts ほか）、PR の審査（人の目）。
// 件数が増えないことは、閾値の複製が無いことの証明ではない。
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { type Node, sourceFiles, walkWithFns } from "./calcSites";

/** 数える場所：画面（src、calc-sites と同じく core・beta・research を除く）と shared（WPE の演算と、判定条件・基準値の正本は除く）。 */
export const THRESHOLD_SKIP = [/^src\/core\//, /^src\/beta\//, /^src\/research\//, /^shared\/wpe\/ops\//, /^shared\/weatherThresholds\.ts$/, /^shared\/airStandards\.ts$/];
const FIELDS = /\b(rain|rainHour|temp|max|min|sun|visibility|humidity|wind|windMax|gust|pressure|solar|snow|pm2_5|pm10|dust|aod|no2|so2|spm|ox|probability|pop|cloud)\b/;
const CALLBACK_CALLS = new Set(["filter", "some", "every", "find", "findIndex", "findLast", "findLastIndex", "longestRun"]);
const CMP = new Set(["<", "<=", ">", ">="]);

export interface ThresholdSite {
  file: string;
  fn: string;
  line: number;
  kind: "field" | "callback";
  text: string;
}

const isNum = (n: Node | undefined) => n?.type === "Literal" && typeof n.value === "number";
const isNegNum = (n: Node | undefined) => n?.type === "UnaryExpression" && n.operator === "-" && isNum(n.argument as Node);

/** 1 つのファイルの場所。 */
export function thresholdSitesIn(path: string, src = readFileSync(path, "utf8")): ThresholdSite[] {
  const file = relative(".", path);
  // 1 回目：配列の判定に渡した関数の引数の名前と、その関数の範囲。
  const scopes: { start: number; end: number; names: Set<string> }[] = [];
  walkWithFns(path, src, (node) => {
    if (node.type !== "CallExpression") return;
    const callee = node.callee as Node;
    const name = callee?.type === "MemberExpression" ? ((callee.property as Node)?.name as string) : callee?.type === "Identifier" ? (callee.name as string) : undefined;
    if (!name || !CALLBACK_CALLS.has(name)) return;
    for (const a of (node.arguments as Node[]) ?? []) {
      if (!/Function/.test(a?.type ?? "")) continue;
      const names = new Set(((a.params as Node[]) ?? []).filter((p) => p.type === "Identifier").map((p) => p.name as string));
      if (names.size) scopes.push({ start: a.start ?? 0, end: (a.end as number) ?? 0, names });
    }
  });
  const inCallback = (id: Node) => scopes.some((s) => (id.start ?? 0) >= s.start && (id.start ?? 0) <= s.end && s.names.has(id.name as string));
  // 2 回目：比べ。
  const out: ThresholdSite[] = [];
  walkWithFns(path, src, (node, fn, line) => {
    if (node.type !== "BinaryExpression" || !CMP.has(node.operator as string)) return;
    const l = node.left as Node;
    const r = node.right as Node;
    const lit = isNum(l) || isNegNum(l) ? l : isNum(r) || isNegNum(r) ? r : null;
    if (!lit) return;
    const other = lit === l ? r : l;
    const text = src.slice(node.start ?? 0, (node.end as number) ?? 0).replace(/\s+/g, " ").slice(0, 80);
    if (FIELDS.test(src.slice(other.start ?? 0, (other.end as number) ?? 0))) out.push({ file, fn, line, kind: "field", text });
    else if (other.type === "Identifier" && inCallback(other)) out.push({ file, fn, line, kind: "callback", text });
  });
  return out;
}

export function allThresholdSites(): ThresholdSite[] {
  return [...sourceFiles("src"), ...sourceFiles("shared")]
    .filter((f) => !THRESHOLD_SKIP.some((r) => r.test(relative(".", f))))
    .flatMap((f) => thresholdSitesIn(f));
}

/** ラチェットの識別子：ファイル・関数・形（行は動くので使わない）。 */
export const thresholdKey = (s: Pick<ThresholdSite, "file" | "fn" | "kind">) => `${s.file}#${s.fn}:${s.kind}`;
