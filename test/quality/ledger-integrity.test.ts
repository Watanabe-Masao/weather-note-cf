// 台帳の見張り（工程表 rd-18・rd-19、12/15）：壊し方の名前（mutations の id）が台帳の中でも台帳をまたいでも重ならないことと、落ちるはずの試験（catch）の名前が
// 試験のファイルに文字としてあることを、break-check を回す前に CI で止める（ledger-finds.test.ts と同じ考え）。
// 今日 2 つとも起きた：#1090 で足した D13-g が前からある D13-g と重なった。#1086 で試験の名前を変えて、台帳の S10-c を古いまま残した。
//
// 名前の読み方は break-check（scripts/break-check.mjs）に合わせる：vitest の名前（describe の名前と it の名前を空白でつないだもの）が
// catch.test を含めば当たり（t.name.includes(c.test)）。だから catch.test は、名前の途中から始まってよい。ここでは文字で確かめる：
//   - 終わりの部分が、ファイルの中の it（test・it.fails なども）の名前の頭（途中で切ってよい）。または catch.test 全体が 1 つの名前の一部。
//   - 残りの前の部分が、ファイルの中の describe の名前を空白でつないだ形（いちばん前の名前は途中からでよい）。
// 名前を式で作っている試験（テンプレート文字列の ${}、for の中の it(変数)）は、文字としては見つからない。それは下の「確かめない一覧」に
// 理由つきで書く（黙って外さない）。一覧にあるのに見つかるようになったものも落とす（一覧が古くならないように）。
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = "test/quality/rules";
const ledgers = readdirSync(DIR).filter((f) => f.endsWith(".json") && !f.endsWith(".result.json"));
type Catch = { file: string; test: string };
type Mutation = { id: string; catch?: Catch[] };
type Ledger = { rules?: { mutations?: Mutation[] }[] };
const read = (f: string) => JSON.parse(readFileSync(join(DIR, f), "utf8")) as Ledger;
const mutationsOf = (l: Ledger) => (l.rules ?? []).flatMap((r) => r.mutations ?? []);

/** 台帳の中で 2 回以上出る id（出た順）。 */
export function dupIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const id of ids) (seen.has(id) ? dup : seen).add(id);
  return [...dup];
}

type Named = { name: string; at: number };
/**
 * 台帳をまたいで同じ id（12/15 rd-19）：審査の資料や台帳の source・PR の本文は、壊し方を id だけで指すので、台帳をまたいでも重ねない。
 * 知らせは「id：台帳 と 台帳」（台帳は渡した順）。同じ台帳の中の重なりは dupIds で見るので、ここでは数えない。
 */
export function crossDupIds(byLedger: Record<string, string[]>): string[] {
  const where = new Map<string, string[]>();
  for (const [ledger, ids] of Object.entries(byLedger))
    for (const id of new Set(ids)) where.set(id, [...(where.get(id) ?? []), ledger]);
  return [...where].filter(([, ls]) => ls.length > 1).map(([id, ls]) => `${id}：${ls.join(" と ")}`);
}

/** ファイルの中の、文字で書いた名前（式の入らない文字列）と、書いてある位置。it 側（it・test とその .fails・.skip など）と describe 側に分ける。 */
export function literalNames(src: string): { its: Named[]; describes: Named[] } {
  const its: Named[] = [];
  const describes: Named[] = [];
  const re = /\b(it|test|describe)(?:\.(?:fails|skip|only|todo|concurrent|sequential))*\(\s*(?:"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\$]|\\.|\$(?!\{))*)`)/g;
  for (const m of src.matchAll(re)) {
    const name = (m[2] ?? m[3] ?? m[4] ?? "").replace(/\\(.)/g, "$1");
    (m[1] === "describe" ? describes : its).push({ name, at: m.index });
  }
  return { its, describes };
}

/**
 * 前の部分 prefix（終わりは空白）が、describe の名前を空白でつないだ形か（いちばん前の名前は途中からでよい）。
 * 外の describe はファイルの中で先に書いてあるので、並びは書いた位置の順で、どれも it（位置 before）より前。入れ子の深さまでは見ない。
 */
function chainOf(prefix: string, describes: Named[], before: number): boolean {
  if (prefix === "") return true;
  const memo = new Map<string, boolean>();
  const from = (i: number, after: number): boolean => {
    if (i === prefix.length) return true;
    const k = `${i} ${after}`;
    if (memo.has(k)) return memo.get(k)!;
    const ok = describes.some((d) => d.at > after && d.at < before && d.name !== "" && prefix.startsWith(d.name + " ", i) && from(i + d.name.length + 1, d.at));
    memo.set(k, ok);
    return ok;
  };
  return (
    from(0, -1) ||
    describes.some((d) => d.at < before && [...Array(d.name.length).keys()].some((k) => k > 0 && prefix.startsWith(d.name.slice(k) + " ") && from(d.name.length - k + 1, d.at)))
  );
}

/** catch.test が、ファイルの中の文字の名前で言えるか。 */
export function nameFound(test: string, src: string): boolean {
  const { its, describes } = literalNames(src);
  if ([...its, ...describes].some((n) => n.name.includes(test))) return true;
  // 終わりの部分 q は it の名前の頭（break-check は含むかで見るので、it の名前の途中で切ってよい）。q の前は空白で区切った describe の並び。
  for (let i = test.indexOf(" "); i >= 0; i = test.indexOf(" ", i + 1)) {
    const q = test.slice(i + 1);
    if (q !== "" && its.some((n) => n.name.startsWith(q) && chainOf(test.slice(0, i + 1), describes, n.at))) return true;
  }
  return false;
}

/**
 * 確かめない一覧（12/15 に、この試験が見つけられなかった 44 件を、試験のファイルを読んで理由を確かめて書いた）：名前を式で作っている試験。
 * 試験のファイルごとに理由と、そのファイルの catch（「壊し方の id｜catch.test」）。ここに書いた catch は、ファイルが有ることだけを確かめる。
 */
const SKIP: Record<string, { why: string; catches: string[] }> = {
  "test/quality/comparisons.test.ts": {
    why: "for の中の it：名前は比べの登録（REGISTRY の name）と場面の種類から作る（`${r.name} A：A 今日ここまで`）。12/15 D16・C24・D17 で足した",
    catches: [
      "D16-a｜層 2 差や比べの文を作る所（比べの登録） ひと目の日の値の棒（src/ui/DayBars.tsx DayBars） A：A 今日ここまで",
      "D16-b｜層 2 差や比べの文を作る所（比べの登録） ひと目の日の値の棒（src/ui/DayBars.tsx DayBars） A：A 今日ここまで",
      "D16-c｜層 2 差や比べの文を作る所（比べの登録） ひと目の日の値の棒（src/ui/DayBars.tsx DayBars） B：B 資料不足",
      "D16-d｜層 2 差や比べの文を作る所（比べの登録） ひと目の日の値の棒（src/ui/DayBars.tsx DayBars） B：B 資料不足",
      "C24-a｜層 2 差や比べの文を作る所（比べの登録） 比べのまとめ（src/ui/CompareSummary.tsx、src/compareSummaryRead.ts・chartDiff.ts summaryCells） A：A 今日ここまで",
      "C24-b｜層 2 差や比べの文を作る所（比べの登録） 比べのまとめ（src/ui/CompareSummary.tsx、src/compareSummaryRead.ts・chartDiff.ts summaryCells） A：A 今日ここまで",
      "C24-c｜層 2 差や比べの文を作る所（比べの登録） 比べる表の差の欄（src/ui/CompareBoard.tsx、src/compareBoardRead.ts boardDiffCell） A：A 今日ここまで",
      "C24-d｜層 2 差や比べの文を作る所（比べの登録） 比べる表の差の欄（src/ui/CompareBoard.tsx、src/compareBoardRead.ts boardDiffCell） A：A 今日ここまで",
      "D17-a｜層 2 差や比べの文を作る所（比べの登録） 日のまとめの札の差（src/ui/DaySummaryCard.tsx） A：A 今日ここまで",
      "D17-b｜層 2 差や比べの文を作る所（比べの登録） 1 日の画面の前後の比べと前後 1 か月（shared/insights の dayFlow・dayMonth、材料は dayInputOf） A：A 今日ここまで",
      "D25-d｜層 2 差や比べの文を作る所（比べの登録） 日のまとめの札の差（src/ui/DaySummaryCard.tsx） A：A 今日ここまで",
      "D25-e｜層 2 差や比べの文を作る所（比べの登録） 比べる表の差の欄（src/ui/CompareBoard.tsx、src/compareBoardRead.ts boardDiffCell） A：A 今日ここまで",
    ],
  },
  "test/quality/packages.test.ts": {
    why: "for の中の it：名前は登録の表（DIFF_TARGETS・SENTENCE_TARGETS・PERIOD_TARGETS・共通 C-a の表）から作る（`${t.name}：${…} つの確かめ`、it(t.name)）",
    catches: [
      "C04-a｜層 2 型「差」 signedDiff（format.ts）：4 つの確かめ",
      "C04-a｜層 2 型「差」 boardDiffCell（比べる表の差の欄）：4 つの確かめ",
      "C05-a｜層 1 共通 C-a（欠けを 0 として扱わない） signedDiff",
      "C16-b｜signedDiff（format.ts）：4 つの確かめ",
      "C19-a｜層 2 型「値から文」 diffSentence（差の 1 文、グラフの読み取り）：6 つの確かめ",
      "C19-b｜層 2 型「値から文」 diffSentence（差の 1 文、グラフの読み取り）：6 つの確かめ",
      "D4-a｜層 2 型「期間の代表」 hourlyExtreme 気圧の最低（要る 20 時間）",
      "D5-a｜層 2 型「期間の代表」 dailyRadiation 日の日射量（実績の日、24 時間）",
      "NEG-D5-a｜層 2 型「期間の代表」 dailyRadiation 日の日射量（実績の日、24 時間）",
    ],
  },
  "test/quality/sentences.test.ts": {
    why: "for の中の it：名前は文を作る所の登録から作る（`${r.name}：${SENTENCES.checks.length} つの確かめ`）",
    catches: [
      "C04-s1｜層 2 文を作る所（文の登録） 1 日の気づき（shared/insights の dayOwn・dayFlow・dayMonth、材料は dayInputOf）：5 つの確かめ",
      "C22-s1｜層 2 文を作る所（文の登録） 1 日の気づき（shared/insights の dayOwn・dayFlow・dayMonth、材料は dayInputOf）：5 つの確かめ",
      "C22-s1｜層 2 文を作る所（文の登録） 比較日の気づき（shared/insights/pair.ts、材料は pairInputOf）：5 つの確かめ",
      "C23-i1｜層 2 文を作る所（文の登録） 1 日の気づき（shared/insights の dayOwn・dayFlow・dayMonth、材料は dayInputOf）：5 つの確かめ",
      "C23-i2｜層 2 文を作る所（文の登録） 1 日の気づき（shared/insights の dayOwn・dayFlow・dayMonth、材料は dayInputOf）：5 つの確かめ",
      "C23-i3｜層 2 文を作る所（文の登録） 比較日の気づき（shared/insights/pair.ts、材料は pairInputOf）：5 つの確かめ",
      "C23-i6｜層 2 文を作る所（文の登録） 1 日の気づき（shared/insights の dayOwn・dayFlow・dayMonth、材料は dayInputOf）：5 つの確かめ",
      "C23-i7｜層 2 文を作る所（文の登録） 1 日の気づき（shared/insights の dayOwn・dayFlow・dayMonth、材料は dayInputOf）：5 つの確かめ",
      "C23-i8｜層 2 文を作る所（文の登録） 1 日のまとめの文（src/daySummaryLines.ts summaryLines）：5 つの確かめ",
      "C23-i9｜層 2 文を作る所（文の登録） 1 日のまとめの文（src/daySummaryLines.ts summaryLines）：5 つの確かめ",
      "C23-i12｜層 2 文を作る所（文の登録） 1 日の気づき（shared/insights の dayOwn・dayFlow・dayMonth、材料は dayInputOf）：5 つの確かめ",
      "C23-i13｜層 2 文を作る所（文の登録） 1 日のまとめの文（src/daySummaryLines.ts summaryLines）：5 つの確かめ",
    ],
  },
  "test/data/claims-consistency.test.ts": {
    why: "for の中の it：名前は場面の表（SCENES の name）から作る（it(s.name)）",
    catches: [
      "C22-f｜食い違い 0：同じ主張の言葉は、どの出す所でも同じ（段2 工程6） 資料不足の日（最高が「]」）",
      "D9-b｜食い違い 0：同じ主張の言葉は、どの出す所でも同じ（段2 工程6） 過ぎた日・丸めの境目",
      "D9-c｜食い違い 0：同じ主張の言葉は、どの出す所でも同じ（段2 工程6） 過ぎた日・丸めの境目",
      "D9-d｜食い違い 0：同じ主張の言葉は、どの出す所でも同じ（段2 工程6） 過ぎた日・丸めの境目",
      "D9-e｜食い違い 0：同じ主張の言葉は、どの出す所でも同じ（段2 工程6） 過ぎた日・丸めの境目",
      "RD18b｜食い違い 0：同じ主張の言葉は、どの出す所でも同じ（段2 工程6） 過ぎた日・丸めの境目",
      "RD19b｜食い違い 0：同じ主張の言葉は、どの出す所でも同じ（段2 工程6） 過ぎた日・丸めの境目",
      "RD20b｜食い違い 0：同じ主張の言葉は、どの出す所でも同じ（段2 工程6） 過ぎた日・丸めの境目",
    ],
  },
  "test/insights/ai-check-swaps.test.ts": {
    why: "for の中の it：名前は入れ替えの表（cases の 1 つ目）から作る（it(name)）",
    catches: [
      "Y9-b1｜1 文の検査は、向き・数の役の入れ替えを断る（SA-C-07） 側の入れ替え（外部の P4）",
      "Y9-r1｜1 文の検査は、向き・数の役の入れ替えを断る（SA-C-07） 順位と、予報の日数の入れ替え",
      "Y9-r2｜1 文の検査は、向き・数の役の入れ替えを断る（SA-C-07） 向きの入れ替え（数と相手はそのまま）",
      "Y9-r4｜月のふりかえりの検査は、側の入れ替えと向きの言い換えを断る（SA-C-07） 雨の日の、今年と前年同曜日の入れ替え",
    ],
  },
  "test/data/rule-versions.test.ts": {
    why: "for の中の it：名前は決まりの id と版から作る（`${id}：今の版（@${RULE_REV[id]}）…`）",
    catches: [
      "Y19-a｜band.complete：今の版",
      "Y19-b｜pair.calendar：今の版",
      "Y19-c｜day.target：今の版",
      "Y19-d｜day.target：今の版",
      "Y22-e｜pair.calendar：今の版",
      "NEG-RV-a｜band.complete：今の版",
      "NEG-RV-b｜pair.calendar：今の版",
      "NEG-RV-c｜day.target：今の版",
    ],
  },
  "test/data/visibility-diff.test.ts": {
    why: "for の中の it：名前は場面の値から作る（`${c.a} と ${c.b} → …`）",
    catches: ["C07-a｜20 と 12.04", "C07-b｜20 と 20"],
  },
  "test/data/digits-one-table.test.ts": {
    why: "it.each：名前は場面の値から作る（\"$key $a と $b → $diff\"）",
    catches: ["C16-a｜pMax 1016.4 と 1015.6 → +0.8"],
  },
};
const skipKeys = new Set(Object.entries(SKIP).flatMap(([file, v]) => v.catches.map((c) => `${file}｜${c}`)));

const catches = ledgers.flatMap((f) => mutationsOf(read(f)).flatMap((m) => (m.catch ?? []).map((c) => ({ ledger: f, id: m.id, ...c, key: `${c.file}｜${m.id}｜${c.test}` }))));

describe("見張りの部品（手で書いた例）", () => {
  it("重なる id を返す・重ならなければ空", () => {
    expect(dupIds(["D1-a", "D13-g", "D2", "D13-g"])).toEqual(["D13-g"]);
    expect(dupIds(["D1-a", "D1-b"])).toEqual([]);
  });
  it("台帳をまたいで重なる id を、どの台帳どうしかと一緒に返す（台帳の中だけの重なりは返さない）", () => {
    expect(crossDupIds({ "day.json": ["D1-a", "D2-a", "D2-a"], "month.json": ["Y1-a", "D1-a"], "state.json": ["S1-a", "D1-a"] })).toEqual(["D1-a：day.json と month.json と state.json"]);
    expect(crossDupIds({ "day.json": ["D1-a", "D1-a"], "month.json": ["Y1-a"] })).toEqual([]);
  });
  it("文字の名前を拾い、式の入った名前は拾わない", () => {
    const src = 'describe("外", () => { describe(`中の ${x}`, () => {}); it("あ い", () => {}); it.skip(\'う\', () => {}); it(`え`, () => {}); for (const f of fs) it(f, () => {}); });';
    expect(literalNames(src)).toEqual({ its: [{ name: "あ い", at: 53 }, { name: "う", at: 74 }, { name: "え", at: 98 }], describes: [{ name: "外", at: 0 }] });
  });
  const src = 'describe("見出し の組", () => { describe("中", () => { it("今日ここまで より高い", () => {}); }); });';
  it("describe と it をつないだ名前で見つかる（ネスト・途中から・it の一部も）", () => {
    expect(nameFound("見出し の組 中 今日ここまで より高い", src)).toBe(true);
    expect(nameFound("組 中 今日ここまで より高い", src)).toBe(true);
    expect(nameFound("中 今日ここまで より高い", src)).toBe(true);
    expect(nameFound("今日ここまで より高い", src)).toBe(true);
    expect(nameFound("ここまで", src)).toBe(true);
    expect(nameFound("中 今日ここまで より", src)).toBe(true);
  });
  it("1 字違う・describe が無い・順が違うと見つからない", () => {
    expect(nameFound("見出し の組 中 今日ここまで より低い", src)).toBe(false);
    expect(nameFound("外 今日ここまで より高い", src)).toBe(false);
    expect(nameFound("中 見出し の組 今日ここまで より高い", src)).toBe(false);
  });
});

describe("台帳の壊し方の id は、台帳の中で重ならない", () => {
  it("台帳を読めている（空なら、読み方が壊れている）", () => expect(ledgers.length).toBeGreaterThan(0));
  for (const f of ledgers) it(f, () => expect(dupIds(mutationsOf(read(f)).map((m) => m.id)).join("\n")).toBe(""));
});

describe("台帳の壊し方の id は、台帳をまたいでも重ならない（12/15 rd-19）", () => {
  it("どの 2 つの台帳にも同じ id が無い", () =>
    expect(crossDupIds(Object.fromEntries(ledgers.map((f) => [f, mutationsOf(read(f)).map((m) => m.id)]))).join("\n")).toBe(""));
});

describe("落ちるはずの試験は、ファイルが有り、名前がファイルの中に文字としてある", () => {
  it("catch を読めている", () => expect(catches.length).toBeGreaterThan(0));
  for (const f of ledgers)
    it(f, () => {
      const bad = catches
        .filter((c) => c.ledger === f)
        .flatMap((c) => {
          if (!existsSync(c.file)) return [`${c.id}：ファイルが無い ${c.file}`];
          if (skipKeys.has(c.key)) return [];
          return nameFound(c.test, readFileSync(c.file, "utf8")) ? [] : [`${c.id}：名前が無い ${c.file}「${c.test}」`];
        });
      expect(bad.join("\n")).toBe("");
    });
  it("確かめない一覧は古くない（どれも台帳にあり、まだ文字では見つからない）", () => {
    const stale = [...skipKeys].filter((k) => {
      const c = catches.find((x) => x.key === k);
      return !c || nameFound(c.test, readFileSync(c.file, "utf8"));
    });
    expect(stale.join("\n")).toBe("");
  });
  it("確かめない一覧の数（手で数えた 44 件、7 ファイル。12/15 D16・C24・D17 の 10 件・1 ファイルを足した）", () => {
    expect([skipKeys.size, Object.keys(SKIP).length]).toEqual([54, 8]);
  });
});
