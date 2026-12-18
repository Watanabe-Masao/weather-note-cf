// 今日の答えの見た目（矢印の 3 枠、12/18 渡辺さん 案 B、src/ui/todayAnswer/tiles.ts）：枠は文の言い換えで、意味を変えない。
// 文を作る所（todayAnswer・diffSentence・aheadAnswer）が出しうる形を全部作って、枠が文と同じことを言うかを見る：
// 向き（高い・多い ↔ ↑、低い・少ない ↔ ↓、どちらも ↔ ＝）、数、見込みの有無、主語（今日ここまで）、添え書き、差を出せないわけ。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../shared/types";
import { aheadAnswer, aheadPairs } from "../src/aheadAnswer";
import { overlayObserved } from "../src/data/observed";
import { todayAnswer } from "../src/todayAnswer";
import { diffSentence } from "../src/ui/chartDiff";
import { aheadDays, answerTile, headlineOf, pairLayout, tileValue } from "../src/ui/todayAnswer/tiles";
import { day, STATION } from "./support/stage2Examples";

const T = "2026-11-10";
const B = "2025-11-10";
const ready = (row: WeatherRow | null) => ({ row, state: "ready" as const });

/** 枠が文と同じことを言うか（外れた所を返す）。 */
function agrees(say: string): string[] {
  const t = answerTile(say);
  if (!t) return [`枠にできない文：${say}`];
  const out: string[] = [];
  const all = [t.label, t.value, t.unit, t.sub, t.note ?? ""].join(" ");
  if (!say.startsWith(t.label) && !say.includes(`の${t.label}を`)) out.push(`主語が文と違う：${t.label}／${say}`);
  if (/今日ここまで/.test(say) !== /今日ここまで/.test(t.label)) out.push(`今日ここまでが枠で落ちた・増えた：${say}`);
  if (/見込み/.test(say) !== /見込み/.test(all)) out.push(`見込みが枠で落ちた・増えた：${say}`);
  const up = /より [\d.]+\S+ (高い|多い)/.test(say);
  const down = /より [\d.]+\S+ (低い|少ない)/.test(say);
  const same = /どちらも/.test(say);
  if ((t.arrow === "↑") !== up || (t.arrow === "↓") !== down || (t.arrow === "＝") !== same) out.push(`向きが文と違う（${t.arrow || "なし"}）：${say}`);
  const n = /(?:より|どちらも) ([\d.]+)/.exec(say)?.[1];
  if (n ? t.value !== n : t.value !== "―") out.push(`数が文と違う（${t.value}）：${say}`);
  const note = /（(.+)）$/.exec(say)?.[1];
  if ((note ?? "") !== (t.note ?? "")) out.push(`添え書きが文と違う：${say}`);
  if (/資料不足/.test(say) !== /資料不足/.test(all)) out.push(`資料不足が枠で落ちた：${say}`);
  if (/締めの前/.test(say) !== /締めの前/.test(all)) out.push(`締めの前が枠で落ちた：${say}`);
  if (/確認できず/.test(say) !== /確認できず/.test(all)) out.push(`確認できずが枠で落ちた：${say}`);
  if (/出せません/.test(say) && t.arrow) out.push(`差を出せないのに矢印がある：${say}`);
  return out;
}

describe("今日の答えの枠：文と同じことを言う", () => {
  it("差の文が出しうる形（向き・同じ・見込み・添え書き・資料不足・確認できず）を全部、枠にでき、意味が同じ", () => {
    const says: string[] = [];
    for (const [label, unit] of [["最高", "℃"], ["最低", "℃"], ["降水", "mm"], ["今日ここまでの最高", "℃"], ["今日ここまでの降水", "mm"]] as const)
      for (const [a, b] of [[20, 18.7], [15, 18.9], [0, 0], [3.5, 0], [null, 2], [2, null]] as const)
        for (const future of [true, false])
          for (const note of [undefined, "このあと上がることがある"])
            for (const insufficient of [false, true]) {
              const s = diffSentence(label, unit, a, b, 1, "前年", future, undefined, false, insufficient, note);
              if (s) says.push(s);
            }
    expect(says.length).toBeGreaterThan(100);
    expect(says.flatMap(agrees)).toEqual([]);
  });
  it("今日の答えの文（予報・今日ここまで・締めの前・資料不足・前年の値なし）も、全部枠にでき、意味が同じ", () => {
    const obs = (n: number, temp: number) => ({ ...day(T, "actual", 0, 0, 0), n, temp, provider: "JMA-amedas" }) as unknown as WeatherRow;
    const soFar = overlayObserved(day(T, "forecast", 15, 7, 3), [obs(9, 20), obs(13, 17)])!;
    const early = { ...day(T, "actual", 20, 10, 2), provider: "JMA-recent", quality: { max: "partial", min: "partial" } } as unknown as WeatherRow;
    const insB = { ...day(B, "actual", 17.5, 6, 7.5), quality: { max: "insufficient", rain: "insufficient" } } as unknown as WeatherRow;
    const lines = [
      todayAnswer(T, STATION, ready(day(T, "forecast", 20, 10, 0)), ready(day(B, "actual", 23.8, 13.9, 5.1)), null),
      todayAnswer(T, STATION, ready(soFar), ready(day(B, "actual", 24, 7, 0)), null),
      todayAnswer(T, STATION, ready(soFar), ready(day(B, "actual", 12, 7, 0)), null),
      todayAnswer(T, STATION, ready(early), ready(day(B, "actual", 23.8, 13.9, 5.1)), null),
      todayAnswer(T, STATION, ready(day(T, "forecast", 13, 6, 3)), ready(insB), null),
      todayAnswer(T, STATION, ready(day(T, "forecast", 20, 10, 0)), ready(day(B, "actual", 23.8, 13.9, null as never)), null),
    ].flatMap((a) => a.lines);
    expect(lines.length).toBe(18);
    expect(lines.flatMap(agrees)).toEqual([]);
  });
  it("例：最高 1.3℃ 高い見込み → ↑ 1.3℃ 高い見込み。3 以上は太字。どちらも 0.0mm → ＝ 0.0mm どちらも", () => {
    expect(answerTile("最高は前年より 1.3℃ 高い見込み")).toMatchObject({ key: "max", label: "最高", arrow: "↑", value: "1.3", unit: "℃", sub: "高い見込み" });
    expect(answerTile("最高は前年より 1.3℃ 高い見込み")?.strong).toBeUndefined();
    expect(answerTile("今日ここまでの最低は前年より 3.9℃ 低い")).toMatchObject({ key: "min", arrow: "↓", sub: "低い", strong: true });
    expect(answerTile("降水はどちらも 0.0mm")).toMatchObject({ key: "rain", arrow: "＝", value: "0.0", unit: "mm", sub: "どちらも" });
  });
  it("読み取れない形の文は枠にしない（文のまま出す。言い換えを推測しない）", () => {
    expect(answerTile("最高は前年とほぼ同じ")).toBeNull();
  });
});

describe("この先 3 日の印：文と同じ数を言う", () => {
  const days = (fc: (number | null)[], pv: (number | null)[]) =>
    aheadPairs(T).map((p, i) => ({ a: ready(fc[i] == null ? null : day(p.day, "forecast", fc[i]!, 5, 0)), b: ready(pv[i] == null ? null : day(p.partner!, "actual", pv[i]!, 5, 0)) }));
  const cases: [(number | null)[], (number | null)[]][] = [
    [[20, 18, 15], [18, 16, 17]],
    [[20, 18, 15], [18, 18, 17]],
    [[20, 21, 22], [18, 16, 17]],
    [[20, 18, 15], [18, null, 17]],
    [[16, 16, 16], [16, 16, 16]],
    [[null, 18, 15], [18, null, 17]],
  ];
  it("日ごとの矢印を数えると、文の向きごとの日の数・比べられた日の数と同じ（0 日の向きは文にも並びにも出ない）", () => {
    for (const [fc, pv] of cases) {
      const a = aheadAnswer(days(fc, pv));
      const d = aheadDays(a.dirs)!;
      const line = a.line!;
      for (const w of ["高い", "同じ", "低い"]) {
        const n = d.filter((x) => x.word === w).length;
        const said = line.includes(`日とも`) && new RegExp(`より${w}|と${w}見込み`).test(line) ? d.filter((x) => x.word !== "―").length : Number(new RegExp(`${w}日が(\\d)日`).exec(line)?.[1] ?? (new RegExp(`より${w}|と${w}見込み`).test(line) ? 1 : 0));
        expect([line, w, n]).toEqual([line, w, said]);
      }
      const k = /比べられた(\d)日/.exec(line)?.[1];
      expect([line, d.filter((x) => x.word !== "―").length]).toEqual([line, k ? Number(k) : 3]);
    }
  });
  it("明日・あさって・しあさっての順。比べられない日は「―」で矢印なし", () => {
    const d = aheadDays(aheadAnswer(days([20, 18, 15], [18, null, 17])).dirs)!;
    expect(d).toEqual([
      { name: "明日", arrow: "↑", word: "高い" },
      { name: "あさって", arrow: "", word: "―" },
      { name: "しあさって", arrow: "↓", word: "低い" },
    ]);
  });
  it("比べられた日が無い・読み込み中は並びにしない（文のまま）", () => {
    expect(aheadDays(aheadAnswer(days([null, null, null], [1, 2, 3])).dirs)).toBeNull();
    expect(aheadDays(undefined)).toBeNull();
  });
});

describe("今日の答えの枠：比べ方の相手でも文と同じことを言う（12/18）", () => {
  it("昨日・先週・日付を選んだ相手の文も枠にでき、意味が同じ", () => {
    const says: string[] = [];
    for (const who of ["昨日", "先週", "来週", "10/31"])
      for (const [a, b] of [[20, 18.7], [15, 18.9], [0, 0], [null, 2], [2, null]] as const)
        for (const future of [true, false]) {
          const s = diffSentence("最高", "℃", a, b, 1, who, future, undefined, false, false, undefined);
          if (s) says.push(s);
        }
    expect(says.flatMap(agrees)).toEqual([]);
  });
});

// 一言と、今年と相手の点（12/18 夜 見本2）：一言は札と同じ向き・同じ見込み／ここまで、点の離れ具合は札の数と同じ。
describe("今日の答えの一言（headlineOf）", () => {
  it("最高も最低も同じ向き・同じ見込みなら 1 つにまとめる", () => {
    expect(headlineOf(["最高は前年より 3.8℃ 低い見込み", "最低は前年より 4.1℃ 低い見込み", "降水は前年より 5.1mm 少ない見込み"])).toBe("最高も最低も、前年より低い見込み");
  });
  it("最低が今日ここまでなら「ここまで」と分けて言う（札の言葉と同じ）", () => {
    expect(headlineOf(["最高は前年より 3.8℃ 低い見込み", "今日ここまでの最低は前年より 4.1℃ 低い"])).toBe("最高は前年より低い見込み、最低もここまで低い");
  });
  it("向きが違えば「最高は…、最低は…」", () => {
    expect(headlineOf(["最高は前年より 1.2℃ 高い見込み", "最低は前年より 0.4℃ 低い見込み"])).toBe("最高は前年より高い見込み、最低は低い見込み");
  });
  it("相手の名前は文のまま（比べ方に合わせる）", () => {
    expect(headlineOf(["最高は平年より 2.0℃ 高い", "最低は平年より 1.0℃ 高い"])).toBe("最高も最低も、平年より高い");
  });
  it("同じ・差を出せない札があれば一言にしない（札だけで言う）", () => {
    expect(headlineOf(["最高はどちらも 20.0℃", "最低は前年より 1.0℃ 低い"])).toBeNull();
    expect(headlineOf(["最高は資料不足の値があるため、差は出せません", "最低は前年より 1.0℃ 低い"])).toBeNull();
    expect(headlineOf(["最高は前年より 1.0℃ 低い"])).toBeNull();
  });
  it("一言の向きは札の矢印と同じ（作れる文を全部）", () => {
    for (const mx of ["高い", "低い"]) for (const mn of ["高い", "低い"]) {
      const h = headlineOf([`最高は前年より 1.0℃ ${mx}`, `最低は前年より 2.0℃ ${mn}`])!;
      expect(h).toContain(mx === mn ? `前年より${mx}` : `最高は前年より${mx}`);
      if (mx !== mn) expect(h.endsWith(`最低は${mn}`)).toBe(true);
    }
  });
});

describe("今年と相手の点（tileValue・pairLayout）", () => {
  it("今年の値は相手の値と札の差から作る（離れ具合が札の数と同じ）", () => {
    expect(tileValue(answerTile("最高は前年より 3.8℃ 低い見込み")!, 23.8)).toBeCloseTo(20.0);
    expect(tileValue(answerTile("降水は前年より 5.1mm 多い見込み")!, 0)).toBeCloseTo(5.1);
    expect(tileValue(answerTile("最高はどちらも 20.0℃")!, 20)).toBe(20);
    expect(tileValue(answerTile("最高は資料不足の値があるため、差は出せません")!, 20)).toBeNull();
    expect(tileValue(answerTile("最高は前年より 3.8℃ 低い見込み")!, null)).toBeNull();
  });
  it("点は値の順に並び、数は重ならず端で切れない", () => {
    for (const [a, b] of [[20, 23.8], [23.8, 20], [9.8, 13.9], [0, 5.1], [10, 10.1], [0, 0]]) {
      const { pa, pb, la, lb } = pairLayout(a, b, Math.min(a, b) - 2, Math.max(a, b) + 2);
      if (a < b) expect(pa).toBeLessThan(pb);
      if (a > b) expect(pa).toBeGreaterThan(pb);
      expect(Math.abs(la - lb)).toBeGreaterThanOrEqual(44 - 1e-9);
      for (const v of [la, lb]) expect(v >= 16 && v <= 84).toBe(true);
      for (const v of [pa, pb]) expect(v >= 4 && v <= 96).toBe(true);
      expect(Math.sign(la - lb) || 0).toBe(a === b ? Math.sign(la - lb) : Math.sign(pa - pb));
    }
  });
});
