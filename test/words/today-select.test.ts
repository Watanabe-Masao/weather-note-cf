// 今日の札の決まり（shared/todaySelect.ts）。12/22 渡辺さん「おすすめで」の 4 つ：
// 同じ項目は先の 1 枚／順は 急ぎ・出来事・記録に近い・ふつうから外れる・比べ・暦／上限は 2 枚／「このあと」は入れない。
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type CardEntry, STORY_ORDER, TODAY_CARDS, TODAY_MAX_CARDS, type TodayCardId, selectToday } from "../../shared/todaySelect";
import { ALWAYS_SAID } from "../layers/rules";
import { layerScope } from "../layers/scope";
import { appGraph } from "../structure/graph";

const on = (card: TodayCardId) => ({ card });
const ids = (s: { picked: readonly { card: string }[] }) => s.picked.map((c) => c.card);

describe("今日の札の決まり", () => {
  it("TS1 台帳：id は重ならず、種類は決まった順の中にある", () => {
    const all = TODAY_CARDS.map((e) => e.id);
    expect(new Set(all).size).toBe(all.length);
    for (const e of TODAY_CARDS) expect(STORY_ORDER).toContain(e.kind);
    expect(TODAY_MAX_CARDS).toBe(2);
  });

  it("TS2 作れた札が無い日は、1 枚も出さない。選んだ札は、渡した物のまま返す", () => {
    expect(selectToday([])).toEqual({ picked: [], dropped: [] });
    const c = { card: "minLow", main: "文" };
    expect(selectToday([c]).picked[0]).toBe(c);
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

  it("TS8 全部成り立つ日でも 2 枚（ほかの札に添える行は、数えずに最後に付く）", () => {
    const s = selectToday(TODAY_CARDS.map((e) => on(e.id)));
    expect(ids(s)).toEqual(["rainDry", "firstCold", "monthRainRank"]);
    expect(s.dropped).toEqual([
      { card: "firstWarm", why: "same-item" },
      { card: "edgeMax", why: "over-limit" },
      { card: "edgeMin", why: "over-limit" },
      { card: "nightFall", why: "over-limit" },
      { card: "spreadRange", why: "over-limit" },
      { card: "spreadSun", why: "over-limit" },
      { card: "spreadDew", why: "over-limit" },
      { card: "rainShape", why: "over-limit" },
      { card: "sinceMax", why: "over-limit" },
      { card: "sinceMin", why: "over-limit" },
      { card: "sinceRain", why: "over-limit" },
      { card: "minLow", why: "over-limit" },
      { card: "lastYearMax", why: "over-limit" },
      { card: "seasonTemp", why: "over-limit" },
      { card: "usualMax", why: "over-limit" },
      { card: "usualMin", why: "over-limit" },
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
    const c = (card: string) => ({ card });
    const s = selectToday([c("windy"), c("minLow"), c("gale"), c("rainDry")], ledger);
    expect(ids(s)).toEqual(["gale", "rainDry", "minLow"]);
    expect(s.dropped).toEqual([{ card: "windy", why: "same-item" }]);
  });

  it("TS10 台帳に無い札・2 度目の同じ札は、その札だけ外す（ほかの札は出る）。急ぎの札でも 2 度は出さない", () => {
    const first = { card: "minLow", n: 1 };
    const s = selectToday([{ card: "nope", n: 0 }, first, { card: "minLow", n: 2 }, { card: "solstice", n: 3 }]);
    expect(s.picked).toEqual([first, { card: "solstice", n: 3 }]);
    expect(s.dropped).toEqual([{ card: "minLow", why: "twice" }, { card: "nope", why: "not-listed" }]);
    const gale: CardEntry[] = [{ id: "gale", kind: "urgent", item: "wind", words: [] }];
    expect(ids(selectToday([{ card: "gale" }, { card: "gale" }], gale))).toEqual(["gale"]);
  });

  it("TS14 ほかの札に添える行は、同じ項目の札があっても残り、枠も項目も取らない", () => {
    const s = selectToday([on("monthRainRank"), on("rainDry"), on("solstice")]);
    expect(ids(s)).toEqual(["rainDry", "solstice", "monthRainRank"]);
    expect(ids(selectToday([on("monthRainRank"), on("monthRainDays")]))).toEqual(["monthRainDays", "monthRainRank"]);
  });

  it("TS13 どの組み合わせでも（台帳の札の全部の組）、項目は重ならず、2 枚まで、外れた札にはわけがある", () => {
    // 添える行は数に入らないので、ここでは外す（TS14 が見る）
    const cards = TODAY_CARDS.filter((e) => e.kind !== "aside");
    const itemOf = new Map<string, string>(TODAY_CARDS.map((e) => [e.id, e.item]));
    const said = cards.map((e) => on(e.id)).reverse();
    // 札が 20 枚で約 105 万組。組ごとに expect を呼ぶと時間切れになるので、比べるのはふつうの式で、合わなかった組だけを集める（見る決まりと組は減らしていない）。
    const wrong: string[][] = [];
    for (let bits = 0; bits < 2 ** cards.length; bits++) {
      const made = said.filter((_, i) => bits & (1 << i));
      const s = selectToday(made);
      const items = new Set(s.picked.map((c) => itemOf.get(c.card)));
      const all = new Set([...s.picked, ...s.dropped].map((c) => c.card));
      const ok =
        items.size === s.picked.length &&
        s.picked.length === Math.min(TODAY_MAX_CARDS, new Set(made.map((c) => itemOf.get(c.card))).size) &&
        s.picked.length + s.dropped.length === made.length &&
        all.size === made.length &&
        made.every((c) => all.has(c.card));
      if (!ok && wrong.length < 5) wrong.push(made.map((c) => c.card));
    }
    expect(wrong).toEqual([]);
  }, 120_000);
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
