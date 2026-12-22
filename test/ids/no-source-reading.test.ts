// 見張り：取得元の書き方（天気の文・16 方位の名前）を読む場所を、変換の層（shared/ids/）の外に増やさない
// （2026-12-22 渡辺さん「取得された値は一度 id に変換され、アプリはそのコードを利用する」）。
// 落ちたら：文を読む代わりに weatherOf・windDirOfWord の id を使う。文を読むのが本当に要る所だけ、わけを書いて ALLOWED に足す。
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseAst } from "rolldown/parseAst";
import { describe, expect, it } from "vitest";

const ROOT = new URL("../..", import.meta.url).pathname;
const files = ["src", "shared", "worker/src"].flatMap((d) => (readdirSync(join(ROOT, d), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => join(d, f)));

const SKY = /[晴曇雪霧雷]|くもり|雨|みぞれ|ひょう|あられ|もや/;
type Node = Record<string, unknown> & { type?: string };
/** 文を調べる書き方（正規表現・includes・startsWith・split・===・case）に、天気の言葉を渡している所と、16 方位の名前の表。 */
function reads(name: string, text: string): string[] {
  const out: string[] = [];
  const str = (n: unknown): string | null => {
    const x = n as Node | null;
    return x?.type === "Literal" && typeof x.value === "string" ? x.value : null;
  };
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== "object") return;
    const n = node as Node;
    const regex = n.type === "Literal" ? (n.regex as { pattern: string } | undefined) : undefined;
    if (regex && SKY.test(regex.pattern)) out.push(`/${regex.pattern}/`);
    if (n.type === "CallExpression") {
      const method = ((n.callee as Node).property as Node | undefined)?.name as string | undefined;
      const arg = str((n.arguments as unknown[])[0]);
      if (method && ["includes", "startsWith", "endsWith", "indexOf", "split"].includes(method) && arg && SKY.test(arg)) out.push(`${method}(${arg})`);
    }
    if (n.type === "BinaryExpression" && ["===", "!=="].includes(n.operator as string)) for (const x of [n.left, n.right]) if (SKY.test(str(x) ?? "")) out.push(`===${str(x)}`);
    if (n.type === "SwitchCase" && SKY.test(str(n.test) ?? "")) out.push(`case ${str(n.test)}`);
    if (n.type === "Literal" && /^(北東|南南東|NNE)$/.test(str(n) ?? "")) out.push(`方位の表：${n.value}`);
    if (n.type === "Property" && /^(北東|南南東|NNE)$/.test(String((n.key as Node).name))) out.push(`方位の表：${(n.key as Node).name}`);
    for (const v of Object.values(n)) visit(v);
  };
  visit(parseAst(text, { lang: name.endsWith("x") ? "tsx" : "ts" }));
  return out;
}

const APP_WORDS = "アプリが自分で作った文・区分の名前（取得した天気の文ではない）";
const ALLOWED: Record<string, { n: number; why: string }> = {
  "src/ui/ConditionSheet.tsx": { n: 1, why: APP_WORDS },
  "src/ui/DayDetail.tsx": { n: 2, why: APP_WORDS },
  "src/ui/DayGlance.tsx": { n: 2, why: `${APP_WORDS}：レーダーの一言` },
  "src/ui/InsightList.tsx": { n: 1, why: APP_WORDS },
  "src/ui/day/DayTiles.tsx": { n: 2, why: `${APP_WORDS}：レーダーの一言` },
  "src/ui/rainNow/RainNowCard.tsx": { n: 6, why: `${APP_WORDS}：レーダーの一言` },
  "shared/recent.ts": { n: 1, why: APP_WORDS },
  "shared/reviewText.ts": { n: 2, why: APP_WORDS },
  "shared/insights/verify.ts": { n: 5, why: `${APP_WORDS}：気づきの文の中身を確かめる` },
  "shared/forecastTypes.ts": { n: 1, why: "予報の当たりの型の研究で決めた区分の名前（番号の百の位から作る。定義は凍結）" },
  "shared/weatherCode.ts": { n: 2, why: "気象庁の番号の表の言葉を、予報の画面の書き方に直す（表の中だけ）" },
  "shared/weatherWords.ts": { n: 3, why: "id に入らない時刻・場所の言い方（昼頃から）を残すときの、書き方の直し。変換の層が使う" },
  "worker/src/jma-tables.ts": { n: 4, why: "気象庁の表の見出し（降雪・最深積雪）から列を探す。天気の文ではない" },
};

describe("取得元の書き方を読むのは、変換の層だけ", () => {
  it("一覧に無い場所・数が増えた場所が無い（減ったら一覧も減らす）", () => {
    const now = Object.fromEntries(files.filter((f) => !f.startsWith("shared/ids/")).map((f) => [f, reads(f, readFileSync(join(ROOT, f), "utf8"))] as const).filter(([, r]) => r.length));
    const off = Object.entries(now).filter(([f, r]) => ALLOWED[f]?.n !== r.length).map(([f, r]) => `${f}（${r.length}）：${r.join(" ｜ ")}`);
    expect([...off, ...Object.keys(ALLOWED).filter((f) => !now[f]).map((f) => `${f}：もう無い`)]).toEqual([]);
    for (const [f, a] of Object.entries(ALLOWED)) expect(a.why.length, f).toBeGreaterThan(8);
  });
  it("見張り自身：前の読み方を書くと見つける", () => {
    expect(reads("a.ts", "const f = (t: string) => /晴/.test(t) || t === '曇' || t.includes('雨');")).toHaveLength(3);
    expect(reads("a.ts", "const D = ['北', '北北東', '北東', '南南東'];")).toHaveLength(2);
    expect(reads("a.ts", "// /晴/ は書いてよい\nconst label = '雨の日';")).toEqual([]);
  });
});
