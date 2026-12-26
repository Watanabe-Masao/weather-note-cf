// 画面を写す道具（scripts/shot.mjs、docs/screen-shots.md）の部品：引数の読み方、画面の一覧と文書、アプリの覚え書きの名前とのつながり。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { THEME_NAMES } from "../src/design/tokens";
// @ts-expect-error 型の無い .mjs
import { DAYS_KEY, fileOf, hider, madeUpToday, PAGE_KEY, readArgs, SCREENS, THEME_KEY, THEMES, VIEW_KEY } from "../scripts/shot-lib.mjs";

const why = (args: string[], env = {}) => readArgs(args, env).why as string | undefined;

describe("画面を写す道具の引数", () => {
  it("何も書かなければ、今日のページを幅390で、暗いと明るいの両方", () => {
    expect(readArgs([])).toMatchObject({ screens: ["today"], widths: [390], themes: ["navy", "warm"], view: false, build: true, real: false });
  });
  it("画面・幅・表示を並べて書ける", () => {
    expect(readArgs(["day", "issue", "--width", "390,320", "--theme", "light", "--no-build"])).toMatchObject({ screens: ["day", "issue"], widths: [390, 320], themes: ["warm"], build: false });
  });
  it("読めない指定は、黙って既定に戻さずに断る", () => {
    expect(why(["nani"])).toContain("知らない画面");
    expect(why(["toString"])).toContain("知らない画面");
    expect(why(["--theme", "akarui"])).toContain("知らない表示");
    expect(why(["--width", "abc"])).toContain("幅");
    expect(why(["--date", "2026-02-30"])).toContain("--date");
    expect(why(["--date"])).toContain("値がありません");
    expect(why(["--hen"])).toContain("知らない指定");
  });
  it("記事の面は、作りものの値のときは記事と日付が要る", () => {
    expect(why(["lookback"])).toContain("--articles");
    expect(why(["lookback", "--wire", "a.json"])).toContain("--date");
    expect(why(["lookback", "--date", "2026-12-08", "--wire", "a.json"])).toBeUndefined();
    expect(why(["lookback"], { WN_APP_URL: "https://himitsu.example.test" })).toBeUndefined();
  });
});

it("作りものの値の今日は、見る日が 11/10 以後ならその次の日", () => {
  expect(madeUpToday({})).toBe("2026-11-10");
  expect(madeUpToday({ date: "2026-11-05" })).toBe("2026-11-10");
  expect(madeUpToday({ date: "2026-12-31" })).toBe("2027-01-01");
  expect(madeUpToday({ date: "2026-12-08", today: "2026-12-20" })).toBe("2026-12-20");
});

it("アプリの場所は出力から消す", () => {
  const hide = hider("https://himitsu.example.test/");
  expect(hide("https://himitsu.example.test/api/x と himitsu.example.test")).toBe("***/api/x と ***");
  expect(hider(undefined)("そのまま")).toBe("そのまま");
});

it("ファイルの名前に、画面・日・表示・幅が入る", () => {
  expect(fileOf({ screen: "day", date: "2026-12-08", theme: "warm", width: 320, view: true })).toBe("day-2026-12-08-warm-320-view.png");
});

describe("アプリと文書とのつながり", () => {
  const read = (f: string) => readFileSync(f, "utf8");
  it("テーマの名前と、覚え書きの名前は、アプリの物と同じ", () => {
    expect([...new Set(Object.values(THEMES))].sort()).toEqual([...THEME_NAMES].sort());
    expect(read("src/design/theme.ts")).toContain(`"${THEME_KEY}"`);
    expect(read("src/App.tsx")).toContain(`"${PAGE_KEY}"`);
    for (const k of [VIEW_KEY, DAYS_KEY]) expect(read("src/state.ts")).toContain(`"${k}"`);
  });
  it("写せる画面は、どれも使い方の表にある", () => {
    const doc = read("docs/screen-shots.md");
    const table = doc.slice(doc.indexOf("## 写せる画面"), doc.indexOf("## 指定"));
    expect(Object.keys(SCREENS).filter((s) => !table.includes(`\`${s}\``))).toEqual([]);
  });
});
