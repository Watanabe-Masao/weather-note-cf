// 見張り：取得元の書き方（天気の文・16 方位の名前）を読む場所を、変換の層（shared/ids/）の外に増やさない
// （2026-12-22 渡辺さん「取得された値は一度 id に変換され、アプリはそのコードを利用する」）。
// 落ちたら：文を読む代わりに weatherOf・windDirOfWord の id と、id の問い（pictureOf・anyRain…）を使う。番号は番号の表（weatherCode.ts・wmoWeather.ts・amedasWeather.ts）で文にしてから。文を読むのが本当に要る所だけ、わけを書いて ALLOWED に足す。
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseAst } from "rolldown/parseAst";
import { describe, expect, it } from "vitest";
import { weatherOf } from "../../shared/ids/weather";
import { windDirOfWord } from "../../shared/ids/windDir";

const ROOT = new URL("../..", import.meta.url).pathname;
const files = ["src", "shared", "worker/src"].flatMap((d) => (readdirSync(join(ROOT, d), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => join(d, f)));

const SKY = /[晴曇雪霧雷雹霰]|くもり|雨|みぞれ|ひょう|あられ|もや|煙霧|細氷/;
const WIND = /北東|南東|北西|南西|NESW|CALM|静穏|[東西南北]{2}/;
type Node = Record<string, unknown> & { type?: string };
/** 文字列がそのまま天気の文か、風向の言葉か（英字 1 字は方位と言い切れないので見ない）。 */
const isSourceWord = (s: string) => weatherOf(s) != null || (/^(?![NESW]$)/.test(s) && windDirOfWord(s) != null);
/** 文を調べる呼び方：引数に天気の言葉が入っていれば（一部でも）読んでいるとみなす。 */
const READ_CALLS = new Set(["includes", "startsWith", "endsWith", "indexOf", "lastIndexOf", "split", "match", "matchAll", "search", "test", "replace", "replaceAll", "RegExp"]);
const nameOf = (n: unknown): string | undefined => { const x = n as Node | null; return x?.type === "Identifier" ? (x.name as string) : x?.type === "MemberExpression" ? nameOf(x.property) : undefined; };

/**
 * 取得元の書き方を読んでいる所：
 *  - 正規表現・文を調べる呼び方・比べ（===・==・case）に、天気の言葉
 *  - 表の鍵・配列の中身・関数に渡す値・定数に、天気の文か風向の言葉そのもの（表を引く・一覧に入っているかを見る読み方）
 *  - 天気の番号の大小・割り算（code >= 61、code / 100）
 *  - 天気の id の文字（wx.id）：id の問い（pictureOf・anyRain…）を使う
 * 画面に出すだけの言葉（label: "雨"、JSX の属性、条件で選ぶ文）は拾わない。
 */
function reads(name: string, text: string): string[] {
  const out: string[] = [];
  const visit = (node: unknown, parent: Node | null, at: string): void => {
    if (Array.isArray(node)) return node.forEach((x) => visit(x, parent, at));
    if (!node || typeof node !== "object") return;
    const n = node as Node;
    const regex = n.type === "Literal" ? (n.regex as { pattern: string } | undefined) : undefined;
    if (regex && (SKY.test(regex.pattern) || WIND.test(regex.pattern))) out.push(`/${regex.pattern}/`);
    const key = parent?.type === "Property" && at === "key";
    const word = n.type === "Literal" && typeof n.value === "string" ? n.value
      : n.type === "TemplateLiteral" && !(n.expressions as unknown[]).length ? (((n.quasis as Node[])[0]!.value as { cooked: string }).cooked)
      : n.type === "Identifier" && key && !parent.computed ? (n.name as string) : null;
    if (word != null) {
      const p = parent?.type;
      const call = (p === "CallExpression" || p === "NewExpression") && at === "arguments" ? nameOf(parent!.callee) : undefined;
      const compared = (p === "BinaryExpression" && /^[!=]==?$/.test(parent!.operator as string)) || (p === "SwitchCase" && at === "test");
      if (compared && (SKY.test(word) || isSourceWord(word))) out.push(`比べ：${word}`);
      else if (call && READ_CALLS.has(call) && (SKY.test(word) || isSourceWord(word))) out.push(`${call}(${word})`);
      else if (isSourceWord(word) && (key || call || p === "ArrayExpression" || (p === "VariableDeclarator" && at === "init"))) out.push(`${key ? "鍵" : call ? `${call} に渡す` : p === "ArrayExpression" ? "配列" : "定数"}：${word}`);
    }
    if (n.type === "BinaryExpression" && /^([<>]=?|[!=]==?|\/|%)$/.test(n.operator as string))
      for (const [a, b] of [[n.left, n.right], [n.right, n.left]] as [Node, Node][]) if (/^(code|.*(weather|wmo)code|wx)$/i.test(nameOf(a) ?? "") && typeof b.value === "number") out.push(`番号：${nameOf(a)} ${n.operator as string} ${b.value}`);
    if (n.type === "MemberExpression" && nameOf(n.property) === "id" && /^(wx|weather)$/.test(nameOf(n.object) ?? "")) out.push(`id の文字：${nameOf(n.object)}.id`);
    for (const [k, v] of Object.entries(n)) visit(v, n.type ? n : parent, n.type ? k : at);
  };
  visit(parseAst(text, { lang: name.endsWith("x") ? "tsx" : "ts" }), null, "");
  return out;
}

const APP_WORDS = "アプリが自分で作った文・区分の名前（取得した天気の文ではない）";
/** 許した所：数ではなく、見つけた書き方そのものを並べる（許した 1 つを、取得した文の読み方に入れ替えても落ちる）。 */
const ALLOWED: Record<string, { reads: string[]; why: string }> = {
  "src/koyomi/kou.ts": { reads: ["鍵：大雪"], why: "二十四節気の「大雪」（天気ではない）" },
  "src/koyomi/kouBook.ts": { reads: ["鍵：大雪"], why: "二十四節気の「大雪」（天気ではない）" },
  "src/koyomi/sekkiLight.ts": { reads: ["鍵：大雪"], why: "二十四節気の「大雪」（天気ではない）" },
  "src/koyomi/sekkiNotes.ts": { reads: ["鍵：大雪", "鍵：大雪"], why: "二十四節気の「大雪」（天気ではない）" },
  "src/ui/CompareSummary.tsx": { reads: ["lead に渡す：降水"], why: APP_WORDS },
  "src/ui/ConditionSheet.tsx": { reads: ["/雨$/"], why: APP_WORDS },
  "src/ui/DayDetail.tsx": { reads: ["鍵：雨", "比べ：雨", "比べ：雨"], why: APP_WORDS },
  "src/ui/DayGlance.tsx": { reads: ["/雨$/", "比べ：いま雨"], why: `${APP_WORDS}：レーダーの一言` },
  "src/ui/EventPath.tsx": { reads: ["配列：東", "配列：南", "配列：西"], why: "空の図の、東・南・西の目盛りの文字（風向ではない）" },
  "src/ui/InsightList.tsx": { reads: ["/([+−]?\\d+(?:\\.\\d+)?(?:〜\\d+(?:\\.\\d+)?)?(?:℃|mm|時間|回|日)|雨なし)/"], why: APP_WORDS },
  "src/ui/useHere.ts": { reads: ["番号：code === 1"], why: "位置情報の誤りの番号（天気の番号ではない）" },
  "src/ui/day/DayTiles.tsx": { reads: ["/雨$/", "比べ：いま雨"], why: `${APP_WORDS}：レーダーの一言` },
  "src/ui/rainNow/RainNowCard.tsx": { reads: ["/雨$/", "比べ：いま雨", "比べ：いま雨", "/雨$/", "比べ：いま雨", "比べ：いま雨"], why: `${APP_WORDS}：レーダーの一言` },
  "shared/dayWeather.ts": { reads: ["鍵：晴れ", "鍵：曇り時々晴れ", "鍵：曇り", "shown に渡す：雪", "shown に渡す：雨"], why: "観測の数から推定した天気の文を、アプリが自分で作る（取得した文は weatherOf に渡す）" },
  "shared/forecastTypes.ts": { reads: ["比べ：くもり"], why: "予報の当たりの型の研究で決めた区分の名前（番号の百の位から作る。定義は凍結）" },
  "shared/fullMoonNames.ts": { reads: ["配列：雪"], why: "満月の呼び名の由来の言葉（天気ではない）" },
  "shared/recent.ts": { reads: ["比べ：雨", "say に渡す：雨"], why: APP_WORDS },
  "shared/reviewText.ts": { reads: ["/の記録です。$|^最高気温の平均は|^雨の量は/", "配列：雨", "/(気温|雨|日照|日差し)[^。、]{0,12}(どの年より|幅の中)/"], why: APP_WORDS },
  "shared/weatherCode.ts": { reads: ["/晴(?!れ)/", "replace(晴れ)", "/曇/", "replace(くもり)"], why: "気象庁の番号の表の言葉を、予報の画面の書き方に直す（表の中だけ）" },
  "shared/weatherWords.ts": { reads: ["/くもり/", "replace(曇り)", "/(?<!快)晴(?!れ)/", "replace(晴れ)", "/曇(?!り)/", "replace(曇り)"], why: "id に入らない時刻・場所の言い方（昼頃から）を残すときの、書き方の直し。変換の層が使う" },
  "shared/wmoWeather.ts": { reads: ["番号：code === 0", "番号：code <= 2", "番号：code === 3", "番号：code <= 48", "番号：code <= 57", "番号：code <= 67", "番号：code <= 77", "番号：code <= 82", "番号：code <= 86"], why: "Open-Meteo の番号の表の本体（番号 → 文）。ほかの所は番号を自分で読まない" },
  "shared/insights/verify.ts": { reads: ["配列：雨", "/雨|傘|降[るりっら]/", "配列：雪", "/雪/", "配列：雷", "/雷/", "配列：晴", "/晴|日差し|日照/", "配列：曇", "/くもり|曇/", "配列：雨"], why: `${APP_WORDS}：気づきの文の中身を確かめる` },
  "worker/src/jma-tables.ts": { reads: ["/降雪/", "/積雪/", "/降雪/", "/最深積雪/"], why: "気象庁の表の見出し（降雪・最深積雪）から列を探す。天気の文ではない" },
};
const TABLE = "shared/weatherCode.ts"; // 番号の表の本体（118 個の文）。中身は test/weather-code.test.ts が固定する
const found = (): Record<string, string[]> =>
  Object.fromEntries(
    files.filter((f) => !f.startsWith("shared/ids/")).map((f) => [f, reads(f, readFileSync(join(ROOT, f), "utf8")).filter((r) => !(f === TABLE && r.startsWith("配列：")))] as const).filter(([, r]) => r.length),
  );

describe("取得元の書き方を読むのは、変換の層だけ", () => {
  it("一覧に無い読み方が無い（無くなったら一覧からも消す）", () => {
    expect(found()).toEqual(Object.fromEntries(Object.entries(ALLOWED).map(([f, a]) => [f, a.reads])));
    for (const [f, a] of Object.entries(ALLOWED)) expect(a.why.length, f).toBeGreaterThan(8);
  });
  it("見張り自身：前の読み方・表を引く読み方・番号や id の文字の読み方を書くと見つける", () => {
    for (const code of [
      "/晴/.test(t)", "/降水|細氷/.test(t)", "/煙霧/.test(t)", "t.includes('雨')", 'new RegExp("雨")', 't.match("雨")', 't.search("雨")', "t.split(`雨`)",
      "t === '曇'", 't == "曇"', "t !== '大雨'", 'd === "北西"', 'd === "静穏"', "`雨` === t",
      '({ 晴: "sun", 雨: "rain" })[t]', '({ "くもり": 1 })[t]', 'new Map([["晴", 1]])', 'new Set(["雨", "雪"]).has(t)', '["雨", "大雨"].includes(t)', 'const R = "雨"; f(t, R)', 'seen.has("霧")',
      'const D = ["北", "東", "南", "西"]', 'const D = ["N", "NE", "E", "SE"]', "/^[NESW]{1,3}$|^CALM$/i.test(wd)",
      "Math.floor(code / 100) === 3", "code >= 61 && code <= 67", "row.weatherCode === 3", 'wx.id.includes("rain")', 'w.wx.id === "rain"', "switch (t) { case '晴': break; }",
    ]) expect(reads("a.ts", code), code).not.toEqual([]);
  });
  it("見張り自身：画面に出すだけの言葉・コメント・項目の id は拾わない", () => {
    for (const code of ["// /晴/ は書いてよい\nconst label = '雨の日';", 'const m = { label: "雨" };', 'const t = wet ? "雨" : "晴れ";', 'metric.id === "rain"', "`${x}の雨`", "const dir = ['N', 'x'];"]) expect(reads("a.ts", code), code).toEqual([]);
    expect(reads("a.tsx", '<Tile label="雨">雨</Tile>')).toEqual([]);
  });
});
