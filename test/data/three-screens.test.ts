// @vitest-environment jsdom
// 今日・比べる・日ごとの 3 画面を、同じ 2 日（今日と前年の同じ日）で描いて、値・相手の値・差・矢印・文の向きが同じかを見る
// （PR 1278 の外部レビューの勧め、12/25 渡辺さん「進めてください」）。1 つの画面の中の試験だけでは、画面どうしの食い違いを見つけられない。
// 答えは手で書いた。差は「+3.0」「−0.8」「±0.0」の形にそろえて比べる（今日のページの ↑3.0・↓0.8・＝ と、文の「より 3.0℃ 高い」も同じ形に直す）。
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { type MetricId, metricById } from "../../src/metrics";
import { Column, rowsOf } from "../../src/ui/CompareBoard";
import { CompareSummary } from "../../src/ui/CompareSummary";
import { DaySummaryCard } from "../../src/ui/DaySummaryCard";
import { TodayBoard } from "../../src/ui/today/TodayBoard";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { row } from "../support/weather";

const STATION = "47893";
const TODAY = "2026-12-13";
const LAST_YEAR = "2025-12-13";
const ITEMS = ["max", "min", "rain", "sun", "wind", "humidity"] as const;
type Item = (typeof ITEMS)[number];
/** 項目ごとの「今日の値｜差｜相手の値」。その画面に無い項目は入れない。 */
type Read = Partial<Record<Item, string>>;
type Values = Partial<Record<Item, number>> & { quality?: Record<string, string> };

const N = "[\\d.]+\\]?";
const zero = (v: string) => (v.includes(".") ? "±0.0" : "±0");
const line = (m: RegExpMatchArray | null, order: [a: number, diff: number, b: number]) => (m ? order.map((i) => m[i]).join("｜") : "取り出せない");
const storeOf = (a: WeatherRow, b: WeatherRow) => storeWith(FIXED, { [TODAY]: a, [LAST_YEAR]: b });
type Store = ReturnType<typeof storeOf>;

function todayPage(store: Store): Read {
  const names: Record<Item, string> = { max: "最高", min: "最低", rain: "降水", sun: "日照", wind: "風", humidity: "湿度" };
  return Object.fromEntries(
    ITEMS.map((k) => {
      // 値と差はチップに、相手の値は選んだときの根拠の行に出る（12/28 6 つの値を 1 枚に）。
      const t = renderPart(TodayBoard, { store, station: STATION, today: TODAY }, (b) => b.querySelector<HTMLElement>(`[data-tile="${k}"]`)!.click());
      const m = t.match(new RegExp(` ${names[k]} (?:(↑|↓|＝) ?([\\d.]*) )?(${N})(?:℃|mm|h|m/s|%) `));
      const other = t.slice(t.indexOf("今日の値")).match(new RegExp(`○ (${N})`));
      if (!m || !other) return [k, "取り出せない"];
      const diff = m[1] === undefined ? "—" : m[1] === "＝" ? zero(m[3]) : `${m[1] === "↑" ? "+" : "−"}${m[2]}`;
      return [k, `${m[3]}｜${diff}｜${other[1]}`];
    }),
  );
}
/** 今日のページの札の文（最高・最低・降水だけにある）が言う差。 */
function todaySentence(store: Store): Read {
  const t = renderPart(TodayBoard, { store, station: STATION, today: TODAY });
  return Object.fromEntries(
    (["max", "min", "rain"] as const).map((k) => {
      const name = { max: "最高", min: "最低", rain: "降水" }[k];
      const m = t.match(new RegExp(`${name}は前年より ([\\d.]+)(?:℃|mm) (高い|低い|多い|少ない)`));
      const same = t.match(new RegExp(`${name}はどちらも ([\\d.]+)`));
      return [k, m ? `${/高い|多い/.test(m[2]) ? "+" : "−"}${m[1]}` : same ? zero(same[1]) : "取り出せない"];
    }),
  );
}
function compareSummary(store: Store): Read {
  const t = renderPart(CompareSummary as never, { store, station: STATION, target: TODAY, other: LAST_YEAR, today: TODAY, all: true } as never);
  const names: Record<Item, string> = { max: "最高の見込み℃", min: "最低の見込み℃", rain: "降水mm", sun: "日照h", wind: "風速m/s", humidity: "湿度%" };
  return Object.fromEntries(ITEMS.map((k) => [k, line(t.match(new RegExp(`(${N}) ${names[k]} (?:([+−±][\\d.]+) )?(${N})`)), [1, 2, 3])]));
}
/** 比べる画面の表の 1 列（値と、対象の日との差）。日照の表はこの形で出ないので見ない。 */
function compareTable(store: Store): Read {
  const cells = (id: MetricId, date: string, against?: string) => {
    const metric = metricById(id);
    return renderPart(Column, { store, station: STATION, today: TODAY, date, metric, rows: rowsOf(metric), feelRow: false, against }, null, (b) => [...b.querySelectorAll(".cell-value")].map((e) => (e.textContent ?? "").trim()).join("/")).split("/");
  };
  const read = (id: MetricId, i: number, diffAt: number) => `${cells(id, TODAY)[i]}｜${cells(id, LAST_YEAR, TODAY)[rowsOf(metricById(id)).length + diffAt]}｜${cells(id, LAST_YEAR)[i]}`;
  return { max: read("temp", 0, 0), min: read("temp", 1, 1), rain: read("rain", 0, 0), wind: read("wind", 0, 0), humidity: read("humidity", 0, 0) };
}
function dayCard(store: Store): Read {
  const t = renderPart(DaySummaryCard, { store, station: STATION, ask: { date: TODAY, other: LAST_YEAR }, typhoons: [] as never, onClose: () => {} });
  const names = { max: "最高℃", min: "最低℃", rain: "降水mm", sun: "日照h", wind: "平均風速m/s" };
  return Object.fromEntries(Object.entries(names).map(([k, name]) => [k, line(t.match(new RegExp(`${name} (${N}) (${N}) ([+−±][\\d.]+|—)`)), [1, 3, 2])]));
}
const SCREENS = { "今日のページの札": todayPage, "比べるのまとめ": compareSummary, "比べるの表": compareTable, "日ごとのまとめの札": dayCard };

const rowsFor = (a: Values, b: Values) => storeOf(row({ date: TODAY, n: 13, type: "forecast", provider: "JMA", ...a } as never), row({ date: LAST_YEAR, n: 13, type: "actual", provider: "JMA", ...b } as never));

const SCENES: { name: string; a: Values; b: Values; want: Record<Item, string> }[] = [
  {
    name: "向きがいろいろな 2 日（丸めてから引く：15.44 と 12.36 は 15.4 と 12.4 の差）",
    a: { max: 15.44, min: 6.25, rain: 2.5, sun: 5.2, wind: 2.3, humidity: 62 },
    b: { max: 12.36, min: 7.1, rain: 0, sun: 6.1, wind: 3.1, humidity: 60 },
    want: { max: "15.4｜+3.0｜12.4", min: "6.3｜−0.8｜7.1", rain: "2.5｜+2.5｜0.0", sun: "5.2｜−0.9｜6.1", wind: "2.3｜−0.8｜3.1", humidity: "62｜+2｜60" },
  },
  {
    name: "見せる桁で同じ値になる 2 日（18.04 と 17.96 は、どちらも 18.0）",
    a: { max: 18.04, min: 6.25, rain: 0, sun: 5.2, wind: 2.34, humidity: 62.4 },
    b: { max: 17.96, min: 6.35, rain: 0, sun: 5.2, wind: 2.26, humidity: 61.6 },
    want: { max: "18.0｜±0.0｜18.0", min: "6.3｜−0.1｜6.4", rain: "0.0｜±0.0｜0.0", sun: "5.2｜±0.0｜5.2", wind: "2.3｜±0.0｜2.3", humidity: "62｜±0｜62" },
  },
];

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00+09:00`));
});
afterAll(() => vi.useRealTimers());

describe("今日・比べる・日ごとで、同じ 2 日の値と差が同じ", () => {
  for (const { name, a, b, want } of SCENES) {
    it.each(Object.entries(SCREENS))(`${name}：%s`, (_screen, read) => {
      const got = read(rowsFor(a, b));
      expect(Object.entries(got).map(([k, v]) => `${k} ${v}`)).toEqual(Object.keys(got).map((k) => `${k} ${want[k as Item]}`));
    });
    it(`${name}：今日のページの文の向きと大きさ`, () => {
      const said = todaySentence(rowsFor(a, b));
      expect(said).toEqual({ max: want.max.split("｜")[1], min: want.min.split("｜")[1], rain: want.rain.split("｜")[1] });
    });
  }

  it.each([
    ["相手", {}, { max: "insufficient", rain: "insufficient" }, { max: "18.0｜—｜17.0]", rain: "1.0｜—｜3.0]" }],
    ["今日", { max: "insufficient", rain: "insufficient" }, {}, { max: "18.0]｜—｜17.0", rain: "1.0]｜—｜3.0" }],
  ])("%sの最高と降水が資料不足（「]」）なら、どの画面も値は両方出して印を付け、差は出さない。最低の差はそのまま出す（DS-10、12/25 渡辺さん）", (_side, a, b, want) => {
    const store = rowsFor({ max: 18, min: 6, rain: 1, quality: a }, { max: 17, min: 6.5, rain: 3, quality: b });
    for (const [screen, read] of Object.entries(SCREENS)) {
      const got = read(store);
      const shown = (v?: string) => v?.replace("｜｜", "｜—｜"); // 比べるのまとめと表は、差の無い欄を空けておく
      expect({ screen, max: shown(got.max), rain: shown(got.rain), min: got.min }).toEqual({ screen, ...want, min: "6.0｜−0.5｜6.5" });
    }
    expect(todaySentence(store)).toMatchObject({ max: "取り出せない", rain: "取り出せない", min: "−0.5" });
  });

});
