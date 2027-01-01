/// <reference lib="dom" />
// tokens.ts also writes the tokens into the page (applyTokens), so it needs the DOM types.
// Guards for the design tokens (#142): every var(--…) names a token or a variable set on the spot,
// so a misspelt name can no longer fall back to a colour of its own.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cssVariables } from "../../src/design/tokens";

const SRC = join(__dirname, "../../src");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(css|tsx?)$/.test(f) ? [p] : [];
  });
}

const all = files(SRC).map((p) => ({ p: p.slice(SRC.length + 1), s: readFileSync(p, "utf8") }));
// Every stylesheet under src (styles.css and each screen's own, e.g. rainNow.css): the engine's rules hold in all
// of them, not only in styles.css (2026-11-18: the newer screens' sheets had slipped past these checks).
const ALL_CSS = all.filter(({ p }) => p.endsWith(".css")).map(({ s }) => s).join("\n");

describe("design tokens", () => {

  it("every var(--…) is a token or a variable set in the code", () => {
    const tokens = new Set(Object.keys(cssVariables()));
    // Set on the spot: `--col: …` in CSS, or the name as a string in TSX (`["--col" as string]: …`).
    const local = new Set(all.flatMap(({ s }) => [...s.matchAll(/["'](--[a-z0-9-]+)["']|(?:^|[\s{;])(--[a-z0-9-]+)\s*:/gm)].map((m) => m[1] ?? m[2])));
    const unknown = all.flatMap(({ p, s }) =>
      [...s.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1]).filter((v) => !tokens.has(v) && !local.has(v)).map((v) => `${p}: ${v}`),
    );
    expect([...new Set(unknown)]).toEqual([]);
  });

  it("a token is used without a fallback of its own (the fallback would drift from the token)", () => {
    const tokens = new Set(Object.keys(cssVariables()));
    const withFallback = all.flatMap(({ p, s }) =>
      [...s.matchAll(/var\((--[a-z0-9-]+)\s*,/g)].map((m) => m[1]).filter((v) => tokens.has(v)).map((v) => `${p}: ${v}`),
    );
    expect(withFallback).toEqual([]);
  });
});

describe("type scale", () => {
  const css = ALL_CSS;

  it("every font-size is a step of the scale (or inherits, or a step under its parent floored at xs)", () => {
    const sizes = [...css.matchAll(/font-size:\s*([^;}]+)/g)].map((m) => m[1].replace(/\s*!important/, "").trim());
    const ok = (v: string) => /^var\(--size-(xs|sm|base|md|lg|xl|input|title|display|story|story-title)\)$/.test(v) || v === "inherit" || /^max\(var\(--size-xs\), [0-9.]+em\)$/.test(v);
    expect(sizes.filter((v) => !ok(v))).toEqual([]);
  });

  it("the title and display sizes are used only in the full-screen story (満月の物語, .ms-*), 2026-11-20, and title in the door of 空の読みもの (.rd-term), 2026-12-21, and title of the 暦 book pages (候の名前・節気の名前, 2026-12-22 UI 担当の見本の字の段)", () => {
    const rules = [...css.matchAll(/([^{}]+)\{[^}]*font-size:\s*var\(--size-(title|display)\)/g)].map((m) => ({ sel: m[1].trim(), size: m[2] }));
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.filter((r) => !/\.ms-/.test(r.sel) && !(r.size === "title" && [".rd-term", ".koyomi-story-head h2", ".koyomi-door-head h2"].includes(r.sel))).map((r) => r.sel)).toEqual([]);
  });

  it("the story sizes (絵本の字幕・作品名, 2026-11-26) are used only in the full-screen story (.ms-*)", () => {
    const rules = [...css.matchAll(/([^{}]+)\{[^}]*font-size:\s*var\(--size-story(?:-title)?\)/g)].map((m) => m[1].trim());
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.filter((r) => !/\.ms-/.test(r))).toEqual([]);
  });

  it("weights and families come from the tokens, and the font shorthand is not used (it would hide a size)", () => {
    // @font-face は書体ファイルの宣言（名前と太さの範囲）なので除く（11/20 満月の物語の書体）。
    const css = ALL_CSS.replace(/@font-face\s*\{[^}]*\}/g, "");
    expect([...css.matchAll(/(?:^|[\s;{])font:\s*([^;}]+)/g)].map((m) => m[1].trim()).filter((v) => v !== "inherit")).toEqual([]);
    expect([...css.matchAll(/font-weight:\s*([^;}]+)/g)].map((m) => m[1].trim()).filter((v) => !/^var\(--weight-[a-z]+\)$/.test(v))).toEqual([]);
    expect([...css.matchAll(/font-family:\s*([^;}]+)/g)].map((m) => m[1].trim()).filter((v) => !/^var\(--font-[a-z]+\)$/.test(v) && v !== "inherit")).toEqual([]);
  });

  it("the input size is used only on inputs (16px keeps iPhone from zooming)", () => {
    const rules = [...css.matchAll(/([^{}]+)\{[^}]*font-size:\s*var\(--size-input\)/g)].map((m) => m[1].trim());
    expect(rules.filter((r) => !/input/.test(r))).toEqual([]);
  });
});

describe("faces: colour, corners, depth", () => {
  const css = ALL_CSS.replace(/\/\*[\s\S]*?\*\//g, "");

  it("no colour is written in the stylesheet (tokens or color-mix of tokens only)", () => {
    expect(css.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g) ?? []).toEqual([]);
  });

  it("no colour is written in the screens' code (src/ui, src/App.tsx): it comes from the tokens", () => {
    const code = all.filter(({ p }) => /\.tsx?$/.test(p) && !p.startsWith("design/"));
    const hits = code.flatMap(({ p, s }) => (s.match(/["'`]#[0-9a-fA-F]{3,8}["'`]|rgba?\([0-9][^)]*\)/g) ?? []).map((m) => `${p}: ${m}`));
    expect(hits).toEqual([]);
  });

  it("corners are steps of the radius scale (or 0, or a circle)", () => {
    const values = [...css.matchAll(/border-radius:\s*([^;}]+)/g)].map((m) => m[1].trim());
    const ok = (v: string) => v.split(/\s+/).every((p) => /^var\(--radius-[a-z]+\)$/.test(p) || p === "0" || p === "50%");
    expect(values.filter((v) => !ok(v))).toEqual([]);
  });

  it("stacking uses the layers (a small local order inside one part is fine)", () => {
    const values = [...css.matchAll(/z-index:\s*([^;}]+)/g)].map((m) => m[1].trim());
    expect(values.filter((v) => !/^var\(--layer-[a-z-]+\)$/.test(v) && !/^[0-3]$/.test(v))).toEqual([]);
  });
});

describe("faces: 地・札・重ねる面 (design-system 4.13, 2027-01-01)", () => {
  const css = ALL_CSS.replace(/\/\*[\s\S]*?\*\//g, "");
  const CARDS = ["compare-summary", "band-summary", "lt-head", "cal-pair", "set-group", "cond-list", "cond-table", "ds-lead", "predict-card", "sun-card", "ds-wind"];
  const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));

  it("each card's surface, corner and edge are set in the one card rule, not again on its own", () => {
    const again = rules.flatMap(({ sel, body }) => {
      const parts = sel.split(",").map((p) => p.trim());
      const own = CARDS.filter((c) => parts.includes(`.${c}`));
      // The card rules list several cards; a rule naming one card alone must not redo its face.
      if (own.length !== 1 || parts.length > 1) return [];
      return /(^|;)\s*(background|border-radius|box-shadow)\s*:/.test(body) ? [`.${own[0]}`] : [];
    });
    expect(again).toEqual([]);
  });

  // 見つけたい故障：札に縁・影・光沢が戻る／選んだ印に光が戻る／表や読み取りがまた箱に入る。
  it("a card is a flat face: no edge line, no shadow, no gloss in the one card rule", () => {
    const face = rules.filter(({ sel }) => CARDS.every((c) => sel.includes(`.${c}`) || c === "compare-summary"));
    expect(face.length).toBe(1);
    expect(face[0].body).toMatch(/background:\s*var\(--face\)/);
    expect(face[0].body).not.toMatch(/box-shadow|border:|gradient/);
  });

  it("nothing glows: what is chosen is a filled wash (the focus ring of a slider is the one use)", () => {
    expect(css).not.toMatch(/--shadow-glow/);
    expect((css.match(/var\(--accent-glow\)/g) ?? []).length).toBeLessThanOrEqual(1);
  });

  it("the table, the day page and the readout sit on the ground (no face of their own)", () => {
    for (const s of [".side", ".side-compare", ".day-detail", ".readout-card", ".compare-summary"]) {
      const own = rules.filter(({ sel }) => sel.split(",").some((p) => p.trim() === s));
      expect(own.filter(({ body }) => /(^|;)\s*(background|border)\s*:/.test(body)).map(() => s)).toEqual([]);
    }
  });
});

describe("marks are drawn, not typed (#151)", () => {
  // ◀ ▶ ＋ − ↔ ● ○ ▾ ☀ ☁ typed as a button's or a tag's whole content sit at the height each font
  // chooses (low on one phone, centred on another). They are drawn with kit's Glyph instead. A mark
  // inside a sentence (確かさは ●●● ほど) is text and stays.
  const MARK = "[◀▶◁▷＋−↔⇄●○▾▴▼▲☀☁]";
  it("no mark is typed as the whole content of an element", () => {
    // A − or ＋ chosen in a ternary is a number's sign (−4.9), which is text; the marks below are not.
    const ICON = "[◀▶◁▷↔⇄●○▾▴▼▲☀☁]";
    const alone = new RegExp(`(>\\s*${MARK}+\\s*<)|(\\{\\s*"${MARK}+"(\\.repeat\\([^)]*\\))?\\s*\\})|(\\?\\s*"${ICON}+"\\s*:)|(:\\s*"${ICON}+"\\s*\\})`, "g");
    const code = all.filter(({ p }) => /\.tsx$/.test(p));
    const hits = code.flatMap(({ p, s }) => (s.replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, "").match(alone) ?? []).map((m) => `${p}: ${m.trim()}`));
    expect(hits).toEqual([]);
  });
  it("and not as a CSS content mark", () => {
    const css = ALL_CSS;
    expect(css.match(new RegExp(`content:\\s*"${MARK}+"`, "g")) ?? []).toEqual([]);
  });
});
