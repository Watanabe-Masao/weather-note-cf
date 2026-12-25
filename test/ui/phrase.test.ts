// 文を文節の切れ目でだけ折る仕組み（src/ui/phrase、docs/design-system.md 2.1a）。
// 確かめられないこと：本当の画面でどこで折れたか（e2e の BR1・BR2）、iPhone の Safari での折れ方。
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createElement, Fragment, isValidElement, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { withBreaks } from "../../src/ui/phrase/children";
import { BREAK, cutsOf } from "../../src/ui/phrase/cuts";
import { JOIN } from "../../src/ui/phrase/join";
import * as dev from "../../src/ui/phrase/jsx-dev-runtime";
import * as runtime from "../../src/ui/phrase/jsx-runtime";
import { appCss } from "../support/appCss";

const kids = (type: unknown, children: ReactNode) => (withBreaks(type, { children }) as { children: ReactNode }).children;
const show = (s: string) => String(kids("p", s)).replaceAll(BREAK, "|");
const strip = (s: string) => s.replaceAll(BREAK, "");

const SAMPLES = [
  "ここまで高い、まだ下がりそう",
  "最低 11.2℃（7:06）。昨日より 2.5℃ 低い見込みです。",
  "11/10（火）の最高は 18.4℃ でした",
  "雨は3日間続いています／明日の朝まで降る見込みです",
  "日の出のころは晴れ、日の入りのころはにわか雨",
];

describe("折ってよい所", () => {
  it("語の途中（ま／だ）では折らず、句読点のあとでは折れる", () => {
    const s = show("ここまで高い、まだ下がりそう");
    expect(s).toContain("、|まだ");
    expect(s).not.toContain("ま|だ");
  });
  it("文字は変えない：印を抜き、折れない空白をふつうの空白に戻すと、元の文に戻る", () => {
    for (const s of SAMPLES) expect(strip(String(kids("p", s))).replaceAll("\u00a0", " ")).toBe(s);
  });
  it("数の途中・数と単位・かっこの頭・句読点の前では折らない", () => {
    for (const s of SAMPLES) expect(show(s), s).not.toMatch(/\d\|[\d.℃%日月年時分]|[.（「]\||\|[、。）」℃]/);
    expect(show("11/10（火）の最高")).toContain("|（火）"); // かっこの前では折れる（長い日付がはみ出さない）
  });
  it("途中で折らない語（JOIN）は、文のどこにあっても割らない", () => {
    for (const w of JOIN) expect(show(`今日は${w}の話です`), w).toContain(w);
  });
  it("天気の変わり目と「ここまで」の前で折れる（狭い表の欄）", () => {
    expect(show("晴れのち一時曇り")).toBe("晴れ|のち|一時|曇り");
    expect(show("曇り時々晴れ")).toBe("曇り|時々|晴れ");
    expect(show("今日ここまでの最低")).toBe("今日|ここまでの|最低");
  });
  it("数と、それを受ける言葉（まで・から…）の間の空白では折らない", () => {
    expect(show("雨なし（21:20 まで。その先は一部予報なし）")).toContain("（21:20\u00a0まで。");
    expect(show("くもり・降水 40%")).toContain("降水\u00a040%"); // 項目の名前と数（12/25 の 2 本目の録画）
    expect(show("最低 −1.5℃")).toBe("最低\u00a0−1.5℃"); // 切れ目の無い短い文でも効く
    const parts = kids("p", ["日の出は ", 7, " ごろ、昼は晴れ"]) as ReactNode[];
    expect(strip(String(parts[2]))).toBe("\u00a0ごろ、昼は晴れ"); // 数が別の子でも同じ
    expect(show("11/10 の 最高")).not.toContain("\u00a0"); // ほかの空白は変えない
  });
  it("日本語の無い文字と、もう印のある文には入れない", () => {
    expect(cutsOf("2026-12-25 11:03")).toEqual([]);
    expect(cutsOf(`今日は${BREAK}晴れて、明日は雨`)).toEqual([]);
  });
});

describe("部品の子", () => {
  it("文が飾りで分かれていても、続きの 1 つの文として切れ目を決める", () => {
    const parts = kids("p", ["最高は", createElement("b", { key: "b" }, "12"), "℃の見込みです"]) as ReactNode[];
    expect(parts[0]).toBe(`最高は${BREAK}`);
    expect(isValidElement(parts[1])).toBe(true);
    expect(strip(String(parts[2]))).toBe("℃の見込みです");
    expect(String(parts[2]).startsWith(BREAK)).toBe(false); // 12 と ℃ のあいだ
  });
  it("自作の部品・選択肢・図の字には入れず、同じ props を返す。Fragment には入れる", () => {
    const props = { children: "ここまで高い、まだ下がりそう" };
    for (const t of [() => null, "option", "text", "title", "code"]) expect(withBreaks(t, props)).toBe(props);
    expect(kids(Fragment, props.children)).toContain(BREAK);
  });
  it("文字のほかの欄（aria-label など）は変えない", () => {
    const out = withBreaks("button", { "aria-label": "今日は、晴れです", children: "今日は、晴れです" });
    expect(out["aria-label"]).toBe("今日は、晴れです");
    expect(out.children).toContain(BREAK);
  });
});

describe("どの部品の文も通る（書き忘れようがない）", () => {
  it("jsx の入口は、本番用も開発用も印を入れる", () => {
    const children = "ここまで高い、まだ下がりそう";
    const made = [runtime.jsx("p", { children }), runtime.jsxs("p", { children: [children] }), dev.jsxDEV("p", { children }, undefined, false)];
    for (const el of made) expect(String((el.props as { children: ReactNode }).children)).toContain(BREAK);
  });
  it("vite の jsx の入口がこの仕組みを指し、body が印の所だけで折る", () => {
    const vite = readFileSync("vite.config.ts", "utf8");
    expect(vite).toMatch(/react\(\{ jsxImportSource: "@phrase" \}\)/);
    for (const f of ["jsx-runtime", "jsx-dev-runtime"]) expect(vite).toContain(`"@phrase/${f}": phraseJsx("${f}.ts")`);
    const body = appCss().match(/^body \{[^}]*\}/m)?.[0] ?? "";
    expect(body).toMatch(/word-break: keep-all;[^}]*overflow-wrap: break-word;/s);
  });
  it("jsx の入口を通らない道は、絵本の字幕と、文の無い絵（SVG）だけ", () => {
    expect(hits(/\.tsx?$/, /(?<!document\.)\bcreateElement\(|createElementNS\([^)]*text/)).toEqual([]);
    expect(files(/\.tsx?$/).filter((p) => /@jsxImportSource|@jsxRuntime/.test(readFileSync(p, "utf8"))).sort()).toEqual(["src/design/story/Book.tsx", "src/ui/MoonStory.tsx"]);
    const html = files(/\.tsx$/).flatMap((p) => readFileSync(p, "utf8").split("\n").filter((l) => l.includes("dangerouslySetInnerHTML")));
    expect(html.filter((l) => !(l.includes("aria-hidden") && /__html: (\w+Svg|draw)\b/.test(l)))).toEqual([]);
  });
});

/** 折り方を body から変えてよい所と、わけ。ここに無い所で変えると落ちる（部品ごとの直しに戻らないため）。 */
const OWN_WAY: Record<string, string> = {
  ".rd p": "読みものの本文は右端がそろう、ふだんの折り返し",
  ".moon-story": "満月の絵本は行の折れまで絵に合わせて作ってある",
  ".tg-xml": "気象庁の電文の生の文字（管理者の画面）",
  ".mt-errors code": "英字の記録（管理者の画面）",
};

function files(re: RegExp, dir = "src"): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = `${dir}/${n}`;
    return statSync(p).isDirectory() ? files(re, p) : re.test(n) ? [p] : [];
  });
}
function hits(name: RegExp, bad: RegExp): string[] {
  return files(name).flatMap((p) =>
    readFileSync(p, "utf8").split("\n").flatMap((l, i) => (bad.test(l.replace(/\/\/.*|\/\*.*?\*\/|^\s*\*.*/g, "")) ? [`${p}:${i + 1}`] : [])),
  );
}

describe("部品ごとに折り方を足さない", () => {
  it("auto-phrase（Chrome だけで効く）は使わない", () => {
    expect(hits(/\.(css|tsx?)$/, /auto-phrase/)).toEqual([]);
  });
  it("word-break を keep-all から変えるのは、わけを書いた所だけ", () => {
    const own = files(/\.css$/).flatMap((p) =>
      [...readFileSync(p, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter((m) => /word-break:(?!\s*(keep-all|inherit)\b)/.test(m[2]!))
        .map((m) => m[1]!.trim()),
    );
    expect(own.sort()).toEqual(Object.keys(OWN_WAY).sort());
  });
});
