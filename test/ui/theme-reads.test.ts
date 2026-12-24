// テーマで入れ替わる色は、描くときに読む（design-system 2.0b、2026-12-24）。
// ファイルの頭や useMemo の中で値を取り出すと、テーマを替えても前の色が残る。直し方：頭には色の名前（"hot" など、DataColor）だけを置き、
// 描く所で DATA[名前] と読む。月の概要の旬の表・出した日ごとの表・1日のひと目のグラフの 3 か所で起きていた。
import { describe, expect, it } from "vitest";
import { allThemeReads, themeNames, themeReadsIn } from "./themeReads";

describe("拾う道具が読めること（反証の試験）", () => {
  const theme = themeNames();
  const at = (body: string) => themeReadsIn("src/ui/X.tsx", `import { DATA, FEEL_LEVELS as F, lineLook, RADIUS } from "../design/tokens";\n${body}`, theme).map((h) => `${h.at}:${h.line}:${h.name}`);

  it("見る名前は tokens.ts の applyTheme から作る：入れ替わる物と、それを読む関数。入れ替わらない物は入らない", () => {
    for (const n of ["DATA", "LINE", "ICON", "FEEL_LEVELS", "FEEL_SCALE_COLORS", "FEEL_EDGES", "BAND_LINES", "lineLook", "barLook", "feelFillLook", "feelEdgeOf", "currentTheme"]) expect(theme.has(n), n).toBe(true);
    for (const n of ["RADIUS", "STROKE", "SHAPE", "MOTION", "SKY_ICON", "TWILIGHT_BAND", "LIGHT_LEVELS", "onSkyVars", "themePalette", "barPath"]) expect(theme.has(n), n).toBe(false);
  });
  it.each([
    ["直した 3 か所の形（物）", "const COLOR = { max: DATA.hot } as const;", ["load:2:DATA"]],
    ["直した 3 か所の形（並び）", 'const COLS = [["max", DATA.hot]] as const;', ["load:2:DATA"]],
    ["1 つだけ", "export const c = DATA.hot;", ["load:2:DATA"]],
    ["写し", "const C = { ...DATA };", ["load:2:DATA"]],
    ["別の名前で取り込む", "const c = F[0];", ["load:2:F"]],
    ["色を読む関数を頭で呼ぶ", 'const look = lineLook("target", "x");', ["load:2:lineLook"]],
    ["頭でその場で動く関数", 'const C = ["hot"].map((k) => DATA[k]);', ["load:2:DATA"]],
    ["同じファイルの関数を頭で呼ぶ", "const pick = () => DATA.hot;\nconst c = pick();", ["load:3:pick"]],
    ["useMemo の中", "function A() { return useMemo(() => DATA.hot, []); }", ["hook:2:DATA"]],
    ["useState の始めの値", "function A() { return useState(DATA.hot); }", ["hook:2:DATA"]],
  ])("拾う：%s", (_, body, want) => expect(at(body)).toEqual(want));
  it.each([
    ["入れ物に別の名前", "const COLORS = DATA;"],
    ["色の名前だけ", 'const TONE = { max: "hot" } as const; const A = () => DATA[TONE.max];'],
    ["部品の中", "export function A() { const c = DATA.hot; return <i style={{ color: c }} />; }"],
    ["包んだ部品の中", "const A = memo(() => <i style={{ color: DATA.hot }} />);"],
    ["型だけ", "type K = keyof typeof DATA; const k: keyof typeof DATA = \"hot\";"],
    ["テーマで替わらない物", "const r = RADIUS.sm;"],
  ])("拾わない：%s", (_, body) => expect(at(body)).toEqual([]));
});

it("テーマで入れ替わる色を、ファイルの頭や useMemo などで取り出している所が無い（src 全部）", () => {
  const { files, hits } = allThemeReads();
  expect(files).toBeGreaterThan(300); // 読む所を間違えて 0 件で通らない
  expect(hits.map((h) => `${h.file}:${h.line} ${h.name}（${h.at}）`), "頭には色の名前だけを置き、描く所で DATA[名前] と読む（design-system 2.0b）").toEqual([]);
});
