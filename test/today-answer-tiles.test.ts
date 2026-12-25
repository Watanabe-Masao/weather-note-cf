// 今日の答えの札（矢印の 3 枠、12/18 渡辺さん 案 B）：札の部品（数・矢印・添え書き・図の点）と読み上げの 1 文が、同じことを言う。
// どちらも 1 つの状態（shared/claims/todayPair.ts）から言葉の層（shared/words/todayPair.ts）が作る。前は、画面が日本語の文を読み取って作っていた（12/24 まで）。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../shared/types";
import { digitsOf, UNIT } from "../src/design/format";
import { day } from "./support/stage2Examples";
import { todayText } from "./support/todayText";

const T = "2026-11-10";
const B = "2025-11-10";
type V = number | null;
type Kind = "forecast" | "actual" | "soFar" | "early";
const ready = (row: WeatherRow | null) => ({ row, state: "ready" as const });
/** 今日の行。soFar は最高・最低が今日ここまでの観測、early は 0 時の締めの前の速報。 */
function rowOf(kind: Kind, [max, min, rain]: readonly [V, V, V]): WeatherRow {
  const row = day(T, kind === "forecast" || kind === "soFar" ? "forecast" : "actual", max as number, min as number, rain as number);
  if (kind === "early") return { ...row, provider: "JMA-recent", quality: { max: "partial", min: "partial" } } as unknown as WeatherRow;
  return kind === "soFar" ? ({ ...row, observed: { upTo: 12, max: { n: 12 }, min: { n: 5 } } } as unknown as WeatherRow) : row;
}
const partner = (v: readonly [V, V, V], quality?: object) => ({ ...day(B, "actual", v[0] as number, v[1] as number, v[2] as number), ...(quality ? { quality } : {}) }) as unknown as WeatherRow;
/** 12 時まで観測、このあとは temp ℃ の予報（12 時に見る）。 */
const hoursTo = (temp: number) => Array.from({ length: 24 }, (_, i) => ({ ...day(T, i < 12 ? "actual" : "forecast", 0, 0, 0), n: i + 1, temp: i < 12 ? 15 : temp }) as unknown as WeatherRow);
const cardsOf = (kind: Kind, a: readonly [V, V, V], b: readonly [V, V, V], opt: { quality?: object; rest?: number } = {}) => todayText(T, ready(rowOf(kind, a)), ready(partner(b, opt.quality)), opt.rest === undefined ? {} : { hours: hoursTo(opt.rest) });

describe("今日の答えの札：状態ごとの、読み上げの文と札の部品（全文）", () => {
  const say = (r: ReturnType<typeof cardsOf>) => r.cards.map((c) => [c.say, `${c.label}｜${c.value}${c.unit ?? ""}｜${c.delta ?? "差なし"}｜○ ${c.partner ?? "なし"}｜${c.note}`]);
  it("予報：高い・低い・少ないを、見込みで言う", () =>
    expect(say(cardsOf("forecast", [25.1, 10, 0], [23.8, 13.9, 5.1]))).toEqual([
      ["最高は前年より 1.3℃ 高い見込み", "最高｜25.1℃｜↑1.3｜○ 23.8℃｜高い見込み"],
      ["最低は前年より 3.9℃ 低い見込み", "最低｜10.0℃｜↓3.9｜○ 13.9℃｜低い見込み"],
      ["降水は前年より 5.1mm 少ない見込み", "降水｜0.0mm｜↓5.1｜○ 5.1mm｜少ない見込み"],
    ]));
  it("1 日の観測：見込みを付けない", () =>
    expect(say(cardsOf("actual", [25.1, 10, 7], [23.8, 10, 5.1]))).toEqual([
      ["最高は前年より 1.3℃ 高い", "最高｜25.1℃｜↑1.3｜○ 23.8℃｜高い"],
      ["最低はどちらも 10.0℃", "最低｜10.0℃｜＝｜○ 10.0℃｜最低はどちらも 10.0℃"],
      ["降水は前年より 1.9mm 多い", "降水｜7.0mm｜↑1.9｜○ 5.1mm｜多い"],
    ]));
  it("今日ここまで：このあとの予報が越えうるときと、時間の行が無いとき", () => {
    expect(say(cardsOf("soFar", [20, 10, 0], [23.8, 7, 0], { rest: 21 })).slice(0, 2)).toEqual([
      ["今日ここまでの最高は前年より 3.8℃ 低い（まだ上がりそう）", "最高｜20.0℃｜↓3.8｜○ 23.8℃｜ここまで低い、まだ上がりそう"],
      ["今日ここまでの最低は前年より 3.0℃ 高い", "最低｜10.0℃｜↑3.0｜○ 7.0℃｜ここまで高い"],
    ]);
    expect(say(cardsOf("soFar", [20, 10, 0], [23.8, 7, 0])).slice(0, 2)).toEqual([
      ["今日ここまでの最高は前年より 3.8℃ 低い（このあと変わることがある）", "最高｜20.0℃｜↓3.8｜○ 23.8℃｜ここまで低い、このあと変わることがある"],
      ["今日ここまでの最低は前年より 3.0℃ 高い（このあと変わることがある）", "最低｜10.0℃｜↑3.0｜○ 7.0℃｜ここまで高い、このあと変わることがある"],
    ]);
  });
  it("今日ここまでで同じ値：このあとの言葉は 1 回だけ言う（12/24 まで 2 回出ていた）", () =>
    expect(say(cardsOf("soFar", [20, 10, 0], [20, 10, 0], { rest: 9 })).slice(0, 2)).toEqual([
      ["今日ここまでの最高はどちらも 20.0℃", "最高｜20.0℃｜＝｜○ 20.0℃｜今日ここまでの最高はどちらも 20.0℃"],
      ["今日ここまでの最低はどちらも 10.0℃（まだ下がりそう）", "最低｜10.0℃｜＝｜○ 10.0℃｜今日ここまでの最低はどちらも 10.0℃（まだ下がりそう）"],
    ]));
  it("氷点下で同じ値も、ほかの日と同じ札にする（12/24 まで、図の無い文だけの札になっていた）", () => {
    const c = cardsOf("forecast", [5, -3.2, 0], [5, -3.2, 0]).cards[1]!;
    expect(c).toMatchObject({ item: "min", say: "最低はどちらも -3.2℃", value: "-3.2", unit: "℃", delta: "＝", dots: [-3.2, -3.2] });
  });
  it("資料不足の日：今日の値も相手の値も表と同じに出し、資料不足の側だけに「]」を添える。差と今日の点は出さない（12/25 渡辺さん）", () => {
    const of = (today: object, other: object) => todayText(T, ready({ ...rowOf("actual", [13, 6, 3]), quality: today } as unknown as WeatherRow), ready(partner([17.5, 6.5, 7.5], other)));
    const card = (r: ReturnType<typeof todayText>, i: number) => `${r.cards[i]!.value}${r.cards[i]!.unit ?? ""}｜${r.cards[i]!.delta ?? "差なし"}｜○ ${r.cards[i]!.partner}｜${r.cards[i]!.note}`;
    const why = "資料不足のため差は出せません";
    const own = of({ max: "insufficient", min: "insufficient", rain: "insufficient" }, {});
    expect([0, 1, 2].map((i) => card(own, i))).toEqual([`13.0]℃｜差なし｜○ 17.5℃｜${why}`, `6.0]℃｜差なし｜○ 6.5℃｜${why}`, `3.0]mm｜差なし｜○ 7.5mm｜${why}`]);
    expect(own.cards[0]!.dots).toEqual([null, 17.5]);
    expect(card(of({ max: "insufficient" }, { max: "insufficient" }), 0)).toBe(`13.0]℃｜差なし｜○ 17.5]℃｜${why}`);
    // 差を出せないわけが別でも、相手の値の印は落とさない。
    const noToday = todayText(T, ready(rowOf("forecast", [null, 6, 3])), ready(partner([17.5, 6.5, 7.5], { max: "insufficient" })));
    expect(card(noToday, 0)).toBe("―｜差なし｜○ 17.5]℃｜今日の値を確認できず、差は出せません");
  });
  it("差を出せないとき：わけを言い、矢印・今日の点を出さない（資料不足のほかは、数も出さない）。相手の値は単位を付けて残す（12/24 まで単位が落ちていた）", () => {
    expect(say(cardsOf("forecast", [13, 6, 3], [17.5, 6, 7.5], { quality: { max: "insufficient", rain: "insufficient" } }))).toEqual([
      ["最高は資料不足の値があるため、差は出せません", "最高｜13.0℃｜差なし｜○ 17.5]℃｜資料不足のため差は出せません"],
      ["最低はどちらも 6.0℃", "最低｜6.0℃｜＝｜○ 6.0℃｜最低はどちらも 6.0℃"],
      ["降水は資料不足の値があるため、差は出せません", "降水｜3.0mm｜差なし｜○ 7.5]mm｜資料不足のため差は出せません"],
    ]);
    const early = cardsOf("early", [20, 10, 2], [23.8, 13.9, 5.1]);
    expect(say(early).slice(0, 2)).toEqual([
      ["最高は、0 時の締めの前の値なので、差はまだ出せません", "最高｜―｜差なし｜○ 23.8℃｜0 時の締めの前の値で、差はまだ出せません"],
      ["最低は、0 時の締めの前の値なので、差はまだ出せません", "最低｜―｜差なし｜○ 13.9℃｜0 時の締めの前の値で、差はまだ出せません"],
    ]);
    expect(early.cards[0]!.dots).toEqual([null, 23.8]);
    expect(say(cardsOf("forecast", [null, 10, 0], [23.8, null, null]))).toEqual([
      ["この日の最高を確認できず、差は出せません", "最高｜―｜差なし｜○ 23.8℃｜今日の値を確認できず、差は出せません"],
      ["前年の最低を確認できず、差は出せません", "最低｜―｜差なし｜○ なし｜前年の値を確認できず、差は出せません"],
      ["前年の降水を確認できず、差は出せません", "降水｜―｜差なし｜○ なし｜前年の値を確認できず、差は出せません"],
    ]);
  });
  it("どちらの値も無い項目は、札を出さない", () => expect(cardsOf("forecast", [20, null, 0], [18, null, 0]).cards.map((c) => c.item)).toEqual(["max", "rain"]));
});

describe("今日の答えの札：矢印・数・図の点・文が、いつも同じ向きを言う", () => {
  it("値と範囲の組を全部（4 つの範囲 × 36 組 × 3 項目）", () => {
    const vs: V[] = [-3.2, 0, 10, 10.1, 23.8, null];
    let n = 0;
    for (const kind of ["forecast", "actual", "soFar", "early"] as const)
      for (const a of vs)
        for (const b of vs)
          for (const c of cardsOf(kind, [a, a, a], [b, b, b]).cards) {
            n++;
            const [x, y] = c.dots as [V, V];
            expect(y).toBe(b);
            if (c.delta == null) {
              expect([x, c.value, c.unit, /出せません$/.test(c.say)]).toEqual([null, "―", null, true]);
              continue;
            }
            const d = x! - y!;
            expect(x).toBe(a);
            expect(c.value).toBe(a!.toFixed(1));
            expect(c.delta).toBe(d === 0 ? "＝" : `${d > 0 ? "↑" : "↓"}${Math.abs(d).toFixed(1)}`);
            expect(/ (高い|多い)/.test(c.say)).toBe(d > 0);
            expect(/ (低い|少ない)/.test(c.say)).toBe(d < 0);
            // 今日ここまでの日も、雨は 1 日の予報のまま（観測に替えるのは最高・最低だけ）。
            const expected = d !== 0 && (kind === "forecast" || (kind === "soFar" && c.item === "rain"));
            expect([/見込み/.test(c.say), /見込み/.test(c.note)]).toEqual([expected, expected]);
            expect(c.say.startsWith("今日ここまでの")).toBe(kind === "soFar" && c.item !== "rain");
          }
    expect(n).toBeGreaterThan(400);
  });
  it("札に出す桁は、画面の桁の決まり（src/design/format.ts）と同じ", () => expect([digitsOf(UNIT.temp), digitsOf(UNIT.rain)]).toEqual([1, 1]));
});

// 一言（12/18 夜 見本2）：札と同じ向き・同じ見込み／ここまで。
describe("今日の答えの一言", () => {
  const one = (kind: Kind, a: readonly [V, V, V], b: readonly [V, V, V], opt = {}) => cardsOf(kind, a, b, opt).headline;
  it("最高も最低も同じ向き・同じ範囲なら 1 つにまとめる", () => {
    expect(one("forecast", [20, 10, 0], [23.8, 13.9, 5.1])).toBe("最高も最低も、前年より低い見込み");
    expect(one("actual", [20, 10, 0], [18, 9, 0])).toBe("最高も最低も、前年より高い");
    expect(one("soFar", [20, 10, 0], [23.8, 13.9, 5.1])).toBe("最高も最低も、前年よりここまで低い");
  });
  it("最低だけ今日ここまでなら「ここまで」と分けて言う（札の言葉と同じ）", () => {
    const row = { ...rowOf("forecast", [20, 10, 0]), observed: { upTo: 12, min: { n: 5 } } } as unknown as WeatherRow;
    expect(todayText(T, ready(row), ready(partner([23.8, 14.1, 0]))).headline).toBe("最高は前年より低い見込み、最低もここまで低い");
  });
  it("向きが違えば「最高は…、最低は…」", () => {
    expect(one("forecast", [20, 10, 0], [18.8, 10.4, 0])).toBe("最高は前年より高い見込み、最低は低い見込み");
    expect(one("actual", [18, 11, 0], [18.8, 10.4, 0])).toBe("最高は前年より低い、最低は高い");
  });
  it("同じ・差を出せない札があれば一言にしない（札だけで言う）", () => {
    expect(one("forecast", [20, 10, 0], [20, 13.9, 0])).toBeNull();
    expect(one("forecast", [20, 10, 0], [23.8, 13.9, 0], { quality: { max: "insufficient" } })).toBeNull();
    expect(one("forecast", [20, null, 0], [23.8, null, 0])).toBeNull();
  });
  it("相手の呼び方は、比べ方に合わせる", () => {
    const of = (mode: "yesterday" | "lastWeek" | "custom", date: string) => todayText(T, ready(rowOf("forecast", [20, 10, 0])), ready({ ...partner([18, 9, 0]), date } as WeatherRow), { mode, partner: date });
    expect([of("yesterday", "2026-11-09").headline, of("lastWeek", "2026-11-03").headline, of("custom", "2005-03-07").headline]).toEqual(["最高も最低も、昨日より高い見込み", "最高も最低も、先週より高い見込み", "最高も最低も、’05/3/7より高い見込み"]);
    expect(of("custom", "2005-03-07")).toMatchObject({ name: "’05/3/7", head: "’05/3/7と比べて" });
  });
});
