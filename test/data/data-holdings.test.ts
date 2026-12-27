// 高知のデータの一覧（shared/dataHoldings.ts）と、実際に保存している物のずれの見張り。
// 倉庫の種類・棚・気象の表を足したのに一覧へ足していなければ、ここで落ちる。人が読む表 docs/data-holdings.md もここが作る（npm run ledgers）。
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { KINDS } from "../../scripts/archive.mjs";
// @ts-expect-error 型の無い .mjs
import { SHELVES } from "../../scripts/shelf.mjs";
import { endOf, HOLDINGS, type Holding, holdingOn, isFetchLog, KIND_NAME, NOT_HELD_TABLES, placeName, type Span } from "../../shared/dataHoldings";

const DOC = "docs/data-holdings.md";
/** 旧い表。名前を shared に書かない（test/legacy-sky-tables.test.ts が、読み始めた合図として見る）。 */
const LEGACY = "sky_forecast_history";
const TODAY = "2026-12-28";
const of = (id: string): Holding => HOLDINGS.find((h) => h.id === id)!;
const ids = (at: Span["at"]) => new Set(HOLDINGS.flatMap((h) => h.spans.filter((s) => s.at === at).map((s) => s.id)));
const sorted = (xs: Iterable<string>) => [...xs].sort();

describe("保存している物は、どれも一覧にある", () => {
  it("倉庫の控えの種類", () => expect(sorted(ids("archive"))).toEqual(sorted(KINDS.map((k: { id: string }) => k.id))));
  it("倉庫の棚。始まりの月も同じ", () => {
    expect(sorted(ids("shelf"))).toEqual(sorted(Object.keys(SHELVES)));
    for (const s of HOLDINGS.flatMap((h) => h.spans).filter((x) => x.at === "shelf")) expect(s.from, s.id).toBe(SHELVES[s.id].daily ? SHELVES[s.id].first : `${SHELVES[s.id].first}-01`);
  });
  it("気象の表（docs/data-map.md 5章）。載せない表は、わけつき", () => {
    const made = new Set((readdirSync("worker/src", { recursive: true }) as string[]).filter((f) => f.endsWith(".ts")).flatMap((f) => [...readFileSync(`worker/src/${f}`, "utf8").matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map((m) => m[1])));
    const row = readFileSync("docs/data-map.md", "utf8").split("\n").find((l) => l.startsWith("| 気象 |"))!;
    const weather = [...row.split("|")[2].matchAll(/`(\w+)`/g)].map((m) => m[1]).filter((t) => made.has(t) && !isFetchLog(t) && t !== LEGACY);
    expect(weather.length).toBeGreaterThan(20);
    const held = ids("app");
    expect(weather.filter((t) => !held.has(t) && !NOT_HELD_TABLES[t]), "shared/dataHoldings.ts に足す").toEqual([]);
    expect([...held, ...Object.keys(NOT_HELD_TABLES)].filter((t) => !weather.includes(t)), "もう無い表").toEqual([]);
    expect(Object.keys(NOT_HELD_TABLES).filter((t) => held.has(t)), "両方に書いてある").toEqual([]);
  });
  it("id は重ならず、期間の始まりは終わりより前で、無いわけがある", () => {
    expect(new Set(HOLDINGS.map((h) => h.id)).size).toBe(HOLDINGS.length);
    for (const h of HOLDINGS) {
      expect(h.none, h.id).not.toBe("");
      for (const s of h.spans) {
        expect(s.from, `${h.id} ${s.id}`).toMatch(/^\d{4}-\d\d-\d\d$/);
        expect(s.from <= endOf(s.until, TODAY), `${h.id} ${s.id}`).toBe(true);
      }
    }
  });
});

describe("その日の物があるか", () => {
  const state = (id: string, date: string, today = TODAY) => holdingOn(of(id), date, today);
  it("12/8：天気図は手元にある。周りの地点と高層は取れる。高知の真上の風と雲の量は無い（わけつき）", () => {
    expect(state("chart", "2026-12-08")).toMatchObject({ state: "held", span: { at: "archive", id: "chart" } });
    expect(state("neighbors", "2026-12-08").state).toBe("site");
    expect(state("upper-air", "2026-12-08").state).toBe("site");
    expect(state("wind", "2026-12-08")).toEqual({ state: "none", why: expect.stringContaining("もう取れない") });
    expect(state("cloud-cover", "2026-12-08")).toEqual({ state: "none", why: expect.stringContaining("観測していない") });
  });
  it("期間の両はし：始まりの日は入り、前の日は入らない。きのうは入り、きょうは「まだ」", () => {
    expect(state("wind", "2026-12-22").state).toBe("none");
    expect(state("wind", "2026-12-23").state).toBe("held");
    expect(state("radar", "2026-12-25").state).toBe("held");
    expect(state("radar", TODAY)).toEqual({ state: "none", why: "まだ置かれていない" });
  });
  it("手元の期間が切れても、出どころから取れる日は「取れる」", () => {
    expect(state("obs-hourly", "2026-11-30").state).toBe("held");
    expect(state("obs-hourly", "2026-12-01").state).toBe("site");
  });
  it("終わりの決まり：年をまたぐ日・先月の終わり", () => {
    expect(endOf({ lag: 1 }, "2027-01-01")).toBe("2026-12-31");
    expect(endOf({ month: 1 }, "2027-01-15")).toBe("2026-12-31");
    expect(endOf({ month: 1 }, "2028-03-31")).toBe("2028-02-29");
  });
});

const until = (s: Span) => ("day" in s.until ? s.until.day : "month" in s.until ? "先月の終わり" : s.until.lag === 1 ? "きのう" : `${s.until.lag}日前`);
export function holdingsDoc(): string {
  const table = (kind: Holding["kind"]) => {
    const rows = HOLDINGS.filter((h) => h.kind === kind).map((h) => {
      const where = h.spans.map((s) => `${s.from}〜${until(s)}：${placeName(s)}${s.note ? `（${s.note}）` : ""}`).join("<br>") || "無い";
      return `| ${h.name}<br>\`${h.id}\` | ${h.what}${h.sometimes ? "。出たときだけ" : ""}${h.note ? `。${h.note}` : ""} | ${where} | ${h.none} |`;
    });
    return [`## ${KIND_NAME[kind]}`, "", "| 物 | 中身 | いつからいつまで・どこに | それ以外の日が無いわけ |", "| --- | --- | --- | --- |", ...rows, ""];
  };
  return [
    "# 高知のデータの一覧：何を、いつからいつまで、どこに持っているか",
    "",
    "この文書は `shared/dataHoldings.ts` から作ります（`npm run ledgers`）。手で直しません。期間の正本はその一覧だけで、ほかの文書には書きません。",
    "",
    "- **倉庫の控え・倉庫の棚・アプリの表**にある物は、手元にあります。取り出し方は `docs/archive.md`、取り方と間隔は `docs/data-map.md`。",
    "- **出どころの頁**だけの物は、手元には無くても、いまも取りに行けます。「無い」ではありません。",
    "- 期間の外の日と、期間が「無い」の物だけが、取れない物です。わけは右の欄です。",
    "- 日付は物の日付（日本時間）です。倉庫の実物と合っているかは `npm run archive -- check` で照らします。",
    "",
    ...(["obs", "chart", "forecast", "model", "doc"] as const).flatMap(table),
  ].join("\n");
}

it("docs/data-holdings.md は、一覧と同じ（違えば npm run ledgers）", () => {
  const now = holdingsDoc();
  if (process.env.HOLDINGS_WRITE) writeFileSync(DOC, now);
  expect(readFileSync(DOC, "utf8")).toBe(now);
});
