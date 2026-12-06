// 取得の仕様（shared/wpe/vars.ts の SOURCES）と、取得のコードの突き合わせ（外部レビュー第2回 R2-05・承認の注意①、2026-12-02）。
//   読む欄   … 取得のコードが読む提供元の欄を構文木から集め、契約の items（変数にした欄）＋ others（変数にしていない欄）と比べる
//   値の幅   … 決まった fixture を行に直した値が、変数の許容範囲（plausible）と打ち切りの上限に入るか（単位の取り違えを止める）
//   時間     … 行に直した時刻の並びが、契約の時間の区切り（grain）どおりか（観測の間隔の変更を止める）
// どれも「正常なコードで通る」だけでなく、わざと壊した入力で止まることを試験（contracts.test.ts）が確かめる。
import { readFileSync } from "node:fs";
import type { WeatherRow } from "../../shared/types";
import { type SourceContract, varOf } from "../../shared/wpe/vars";
import { type Node, walkWithFns } from "./calcSites";

/** 名前を付けた object の文字の値（`const FIELDS = { temp: "temp", … }` の "temp" …）。 */
export function objectValues(src: string, path: string, names: readonly string[]): string[] {
  const out: string[] = [];
  walkWithFns(path, src, (node: Node) => {
    if (node.type !== "VariableDeclarator") return;
    const id = (node.id as Node)?.name as string | undefined;
    if (!id || !names.includes(id)) return;
    const init = node.init as Node | undefined;
    for (const p of (init?.properties as Node[] | undefined) ?? []) {
      const v = p.value as Node | undefined;
      if (v?.type === "Literal" && typeof v.value === "string") out.push(v.value);
    }
  });
  return out;
}

/** 名前を付けた object のキー（三項演算子の両方の枝も：`const map = hourly ? { temp: … } : { max: … }`）。 */
export function objectKeys(src: string, path: string, name: string): string[] {
  const out: string[] = [];
  walkWithFns(path, src, (node: Node) => {
    if (node.type !== "VariableDeclarator" || (node.id as Node)?.name !== name) return;
    const objs: Node[] = [];
    const take = (n: Node | undefined) => {
      if (!n) return;
      if (n.type === "ObjectExpression") objs.push(n);
      if (n.type === "ConditionalExpression") (take(n.consequent as Node), take(n.alternate as Node));
    };
    take(node.init as Node | undefined);
    for (const o of objs) for (const p of (o.properties as Node[]) ?? []) {
      const k = p.key as Node | undefined;
      if (k?.type === "Identifier") out.push(k.name as string);
    }
  });
  return out;
}

/** 決まった識別子の、プロパティの名前（`source.weather` の weather）と、決まった関数に渡した文字（`closingValue("maxTemp")`）。 */
export function memberNames(src: string, path: string, objects: readonly string[], calls: readonly string[]): string[] {
  const out: string[] = [];
  walkWithFns(path, src, (node: Node) => {
    if (node.type === "MemberExpression" && !node.computed) {
      const o = (node.object as Node)?.name as string | undefined;
      if (o && objects.includes(o)) out.push((node.property as Node).name as string);
    }
    if (node.type === "CallExpression") {
      const c = (node.callee as Node)?.name as string | undefined;
      const a = (node.arguments as Node[] | undefined)?.[0];
      if (c && calls.includes(c) && a?.type === "Literal" && typeof a.value === "string") out.push(a.value);
    }
  });
  return out;
}

/** 取得元ごとの「コードが読む欄」の集め方。新しい取得元を足したら、ここにも足す（無ければ試験が落とす）。 */
export const READERS: Record<string, { file: string; read: (src: string, path: string) => string[] }> = {
  "jma.daily+jma.hourly": { file: "worker/src/jma-tables.ts", read: (src, p) => objectKeys(src, p, "map") },
  "jma.amedas+jma.amedas.daily": {
    file: "worker/src/amedas.ts",
    read: (src, p) => [...objectValues(src, p, ["FIELDS"]), ...memberNames(src, p, ["source"], ["closingValue", "samples"])],
  },
  "open-meteo": { file: "worker/src/open-meteo.ts", read: (src, p) => objectValues(src, p, ["HOURLY_FIELDS", "OPTIONAL_HOURLY"]) },
};

/** 契約に書いた欄（変数にした欄と、していない欄）。 */
export const contractFields = (cs: readonly SourceContract[]): string[] => [...new Set(cs.flatMap((c) => [...c.items.map((i) => i.field), ...c.others]))].sort();

/** コードが読むのに契約に無い欄・契約にあるのにコードが読まない欄。 */
export function fieldDiff(read: readonly string[], cs: readonly SourceContract[]): { extra: string[]; missing: string[] } {
  const r = new Set(read);
  const c = new Set(contractFields(cs));
  return { extra: [...r].filter((x) => !c.has(x)).sort(), missing: [...c].filter((x) => !r.has(x)).sort() };
}

/** 行に直した値が、変数の許容範囲と、契約の打ち切りの上限に入るか。外れた物の一覧（空ならよい）。 */
export function valueViolations(rows: readonly WeatherRow[], c: SourceContract): string[] {
  const bad: string[] = [];
  for (const item of c.items) {
    const v = varOf(item.var);
    if (!v) {
      bad.push(`${c.id}：登録に無い変数 ${item.var}`);
      continue;
    }
    // 換算のある項目は、提供元の欄（convert.row）の値に換算を掛けて、変数の許容範囲と比べる（取り違えた単位を止める）。
    const series = item.convert?.at === "series";
    const key = series ? item.convert!.row : item.var.slice(item.var.indexOf(".") + 1);
    const factor = series ? item.convert!.factor : 1;
    for (const r of rows) {
      const x0 = r[key];
      const x = typeof x0 === "number" ? x0 * factor : x0;
      if (typeof x !== "number") continue;
      if (!Number.isFinite(x) || x < v.plausible.min || x > v.plausible.max) bad.push(`${c.id} ${item.var}＝${x}（許容 ${v.plausible.min}〜${v.plausible.max}、${r.date} ${r.n}）`);
      const cut = item.censored;
      if (cut && (cut.bound === "atLeast" || cut.bound === "above") && x > cut.at) bad.push(`${c.id} ${item.var}＝${x}（打ち切りの ${cut.at} を超える）`);
    }
  }
  return bad;
}

/** 行の時刻の並びが契約の区切りどおりか：時別なら同じ日の n が1ずつ増える、日別なら日が1日ずつ進む。外れた物の一覧。 */
export function grainViolations(rows: readonly WeatherRow[], c: SourceContract): string[] {
  const bad: string[] = [];
  const sorted = [...rows].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.n - b.n));
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1];
    const b = sorted[i];
    if (c.grain === "1h") {
      // 日付をまたいでも時刻で比べる（行 n は n−1〜n 時。24時は翌0時と同じ時刻）：23時 → 24時 → 翌1時は続く、23時 → 翌2時は抜け。
      const at = (r: WeatherRow) => Date.parse(`${r.date}T00:00:00Z`) + r.n * 3_600_000;
      const step = (at(b) - at(a)) / 3_600_000;
      if (step !== 1) bad.push(`${c.id}：${a.date} ${a.n}時 → ${b.date} ${b.n}時（1時間ごとでない）`);
    } else if (c.grain === "1d") {
      const days = (Date.parse(`${b.date}T00:00:00Z`) - Date.parse(`${a.date}T00:00:00Z`)) / 86_400_000;
      if (days !== 1) bad.push(`${c.id}：${a.date} → ${b.date}（1日ごとでない）`);
    }
  }
  return bad;
}

export const readFile = (p: string) => readFileSync(p, "utf8");
