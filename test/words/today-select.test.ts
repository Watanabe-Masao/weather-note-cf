// 今日の札の決まり（shared/todaySelect.ts）。12/22 渡辺さん「おすすめで」の 4 つ：
// 同じ項目は先の 1 枚／順は 急ぎ・出来事・記録に近い・ふつうから外れる・比べ・暦／何もない日は quiet／「このあと」は入れない。
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type CardEntry, type Candidate, STORY_ORDER, TODAY_CARDS, TODAY_MAX_CARDS, type TodayCardId, selectToday } from "../../shared/todaySelect";
import { say } from "../../shared/said";
import type { WordResult } from "../../shared/words/rule";
import { ALWAYS_SAID } from "../layers/rules";
import { layerScope } from "../layers/scope";
import { appGraph } from "../structure/graph";

const said = (id: string): WordResult => ({ kind: "accepted", wordId: id, version: 1, step: 0, said: say`札`, text: id, form: "observed", bindings: {}, evidence: [], tried: [id] });
const silent: WordResult = { kind: "suppressed", tried: [], verdicts: {}, reason: "test" };
const on = (card: TodayCardId, shown = true): Candidate => ({ card, result: said(card), shown });
const ids = (s: { picked: readonly Candidate<string>[] }) => s.picked.map((c) => c.card);

describe("今日の札の決まり", () => {
  it("TS1 台帳：id は重ならず、種類は決まった順の中にある", () => {
    const all = TODAY_CARDS.map((e) => e.id);
    expect(new Set(all).size).toBe(all.length);
    for (const e of TODAY_CARDS) expect(STORY_ORDER).toContain(e.kind);
    expect(TODAY_MAX_CARDS).toBe(2);
  });

  it("TS2 候補が無い日・どれも成り立たない日は quiet", () => {
    expect(selectToday([])).toEqual({ picked: [], dropped: [], quiet: true });
    const s = selectToday([{ card: "rainDry", result: silent, shown: true }, on("minLow", false)]);
    expect(s.quiet).toBe(true);
    expect(s.dropped).toEqual([{ card: "rainDry", why: "not-said" }, { card: "minLow", why: "below-line" }]);
  });

  it("TS3 渡す順に依らず、話の種類の順で選ぶ", () => {
    const a = selectToday([on("solstice"), on("monthRainDays"), on("minLow")]);
    const b = selectToday([on("minLow"), on("solstice"), on("monthRainDays")]);
    expect(ids(a)).toEqual(["minLow", "monthRainDays"]);
    expect(ids(b)).toEqual(ids(a));
    expect(a.dropped).toEqual([{ card: "solstice", why: "over-limit" }]);
  });

  it("TS4 出来事は記録に近いより先", () => {
    expect(ids(selectToday([on("lastYearMax"), on("rainDry"), on("solstice")]))).toEqual(["rainDry", "lastYearMax"]);
  });

  it("TS5 同じ項目は先の 1 枚だけ（去年 → 季節・流れは外れる）", () => {
    const s = selectToday([on("seasonTemp"), on("maxFlow"), on("lastYearMax")]);
    expect(ids(s)).toEqual(["lastYearMax"]);
    expect(s.dropped).toEqual([{ card: "seasonTemp", why: "same-item" }, { card: "maxFlow", why: "same-item" }]);
  });

  it("TS6 同じ項目で外れた札があっても、空いた枠は別の項目で埋まる", () => {
    expect(ids(selectToday([on("seasonTemp"), on("lastYearMax"), on("solstice")]))).toEqual(["lastYearMax", "solstice"]);
  });

  it("TS7 線を越えない札は、同じ項目の後の札を止めない", () => {
    expect(ids(selectToday([on("lastYearMax", false), on("seasonTemp")]))).toEqual(["seasonTemp"]);
  });

  it("TS8 全部成り立つ日でも 2 枚", () => {
    const s = selectToday(TODAY_CARDS.map((e) => on(e.id)));
    expect(ids(s)).toEqual(["rainDry", "minLow"]);
    expect(s.dropped).toEqual([
      { card: "lastYearMax", why: "over-limit" },
      { card: "seasonTemp", why: "over-limit" },
      { card: "usualMax", why: "over-limit" },
      { card: "usualMin", why: "same-item" },
      { card: "monthRainDays", why: "same-item" },
      { card: "maxFlow", why: "over-limit" },
      { card: "solstice", why: "over-limit" },
    ]);
  });

  it("TS8b ふつうから外れる：季節の札が先、同じ最高のふつうの札は外れ、最低のふつうの札は残る", () => {
    const s = selectToday([on("usualMax"), on("usualMin"), on("seasonTemp")]);
    expect(ids(s)).toEqual(["seasonTemp", "usualMin"]);
    expect(s.dropped).toEqual([{ card: "usualMax", why: "same-item" }]);
    expect(ids(selectToday([on("usualMax"), on("minLow")]))).toEqual(["minLow", "usualMax"]);
  });

  it("TS9 急ぎは上限に数えず先頭、同じ項目の後の札を止める", () => {
    const ledger: CardEntry[] = [{ id: "gale", kind: "urgent", item: "wind", words: [] }, ...TODAY_CARDS, { id: "windy", kind: "compare", item: "wind", words: [] }];
    const c = (card: string): Candidate<string> => ({ card, result: said(card), shown: true });
    const s = selectToday([c("windy"), c("minLow"), c("gale"), c("rainDry")], ledger);
    expect(ids(s)).toEqual(["gale", "rainDry", "minLow"]);
    expect(s.dropped).toEqual([{ card: "windy", why: "same-item" }]);
  });

  it("TS10 台帳に無い札・同じ札の 2 回は落とす", () => {
    expect(() => selectToday([{ card: "nope" as TodayCardId, result: said("x"), shown: true }])).toThrow(/台帳に無い/);
    expect(() => selectToday([on("minLow"), on("minLow")])).toThrow(/2 回/);
  });
});

describe("見張り：今日のページの札が読む言葉は台帳にある", () => {
  const listed = new Set<string>(TODAY_CARDS.flatMap((e) => e.words));
  const NOT_CARDS = new Set(["shared/words/rule.ts", "shared/words/verdict.ts", "shared/words/fallback.ts", ...Object.keys(ALWAYS_SAID)]);

  // 範囲はフォルダの名前でなく、今日のページから読み込みをたどって決める（test/layers/scope.ts）。前は src/ui/todayAnswer・src/ui/today の
  // 直の import だけを見ていて、別のフォルダの札と、間に 1 ファイル挟んだ読み込みが抜けた（12/23 棚卸し B17・B18）。
  it("TS11 今日のページからたどれるファイルが import する shared/words の言葉は、どれも台帳の words にある", () => {
    const g = appGraph();
    const scope = layerScope(g);
    const WORDS = "shared/words/";
    const used = new Map<string, string>();
    for (const e of g.edges) if (e.to.startsWith(WORDS) && !e.from.startsWith(WORDS) && scope.areaOf(e.from) === "target") used.set(e.to, e.from);
    expect(used.size).toBeGreaterThan(0);
    const missing = [...used].filter(([p]) => !NOT_CARDS.has(p) && !listed.has(p)).map(([p, from]) => `${from} → ${p}`);
    expect(missing).toEqual([]);
  });

  it("TS12 台帳の words はどれもある", () => {
    for (const p of listed) expect(existsSync(p), p).toBe(true);
  });
});
