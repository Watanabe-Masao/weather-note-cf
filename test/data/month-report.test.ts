// 月の報告（上旬・中旬・下旬、気温・雨と日差しの文）は、資料不足の値を外す（WPE M6 Phase 7 P5b、DS-10。月の集計 statsOf と同じ扱い）。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { MonthReport } from "../../src/ui/month/MonthReport";
import { statsOf } from "../../src/monthStats";
import type { WeatherStore } from "../../src/data/store";
import { sameWeekdayBack } from "../../shared/prevYear";

// 旬の表は月の表と同じ入口（statsOf・pairsOf）を通す（M-02）：行を日付で引ける小さな store を作る。前年同曜日は 364 日前。
type Props = Omit<Parameters<typeof MonthReport>[0], "store" | "daysB" | "parts" | "mo" | "moB"> & { rows: (WeatherRow | null)[]; rowsB: (WeatherRow | null)[] };
const mr = (p: Props) => {
  const daysB = p.days.map((d) => sameWeekdayBack(d));
  const by = new Map<string, WeatherRow | null>([...p.days.map((d, i) => [d, p.rows[i]] as const), ...daysB.map((d, i) => [d, p.rowsB[i] ? { ...p.rowsB[i]!, date: d } : null] as const)]);
  const store = { getDay: (_s: string, d: string) => ({ date: d, state: "ready", row: by.get(d) ?? null, kind: "fixed", fetchedAt: Date.parse("2027-02-01T00:00:00Z") }) } as unknown as WeatherStore;
  const { rows: _r, rowsB: _rb, ...rest } = p;
  return createElement(MonthReport, { ...rest, store, daysB, parts: null, mo: statsOf(store, p.station, p.days), moB: statsOf(store, p.station, daysB) });
};

const days = Array.from({ length: 10 }, (_, i) => `2026-08-${String(i + 1).padStart(2, "0")}`);
const row = (d: string, o: Partial<WeatherRow> = {}) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 25, max: 29, min: 22, rain: 2, sun: 7, ...o }) as WeatherRow;
const text = (rows: (WeatherRow | null)[]) =>
  renderToStaticMarkup(mr({ station: "47893", days, rows, rowsB: days.map(() => null), picked: false, standouts: [], typhoons: new Map(), typhoonsB: new Map(), typhoonKnown: null }))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

describe("月の報告と資料不足（P5b）", () => {
  // 8/5 は最高 40℃・雨 99 mm・日照 0 時間だが、どれも資料不足。
  const rows = days.map((d) => (d === "2026-08-05" ? row(d, { max: 40, min: 20, rain: 99, sun: 0, quality: { max: "insufficient", rain: "insufficient", sun: "insufficient" } }) : row(d)));
  const t = text(rows);
  it("旬の平均・合計は資料不足の値を外す（最高の平均 29.0℃、雨 18 mm、日照 63 時間。最低は資料不足でないので入る）。合計は取れた日の分なので「少なくとも」（M-02、月の表と同じ入口）", () => {
    expect(t).toContain("上旬 29.0 — 21.8 — 少なくとも 18 — 少なくとも 63 —");
  });
  it("日数（夏日・晴れの日）は資料不足の日を数えない。資料不足の日があるので「少なくとも」（P5c-1）。前年同曜日の行が無いので前年の日数は言わない（0 日と言わない）", () => {
    expect(t).toContain("夏日（25℃以上）は 少なくとも 9日。");
    expect(t).toContain("晴れの日は 少なくとも 9日");
    expect(t).not.toContain("前年同曜日は 0日");
    expect(t).not.toContain("前年同曜日 0日");
  });
  it("いちばん続いた雨の日・晴れの日は、資料不足の日で切れる（値の無い日と同じ）。そろっていないので、雨も晴れも「少なくとも」（M-01、12/13 F-01）", () => {
    expect(t).toContain("雨（1mm以上）がいちばん続いたのは 少なくとも 5日（8/6〜8/10）");
    expect(t).not.toContain("雨がいちばん多かったのは");
    // 前は晴れの側だけ「いちばん続いたのは 5日」と言い切る形を固定していた（今の実装を写した期待。12/13 完了審査 F-01）
    expect(t).toContain("晴れの日は 少なくとも 9日、いちばん続いたのは 少なくとも 5日（8/6〜8/10）");
  });
  // 12/23 壊して確かめたら、この守りだけ試験が無かった（壊し方 P5b）。寒暖差は台帳の意味を通らず、画面が最高 − 最低を出している所。
  it("寒暖差の日数は、資料不足の最高・最低で数えない。数えられない日があるので「少なくとも」", () => {
    // 8/5 は 40 − 20 ＝ 20℃、8/6 は 29 − 5 ＝ 24℃ だが、片方が資料不足。確かに 10℃ 以上なのは 8/2（33 − 20 ＝ 13℃）だけ。
    const wide = days.map((d) =>
      d === "2026-08-02" ? row(d, { max: 33, min: 20 }) : d === "2026-08-05" ? row(d, { max: 40, min: 20, quality: { max: "insufficient" } }) : d === "2026-08-06" ? row(d, { min: 5, quality: { min: "insufficient" } }) : row(d),
    );
    expect(text(wide)).toContain("寒暖差 10℃以上の日が 少なくとも 1日。");
    // 資料不足の日しか 10℃ 以上にならなければ、日数の文を出さない。
    expect(t).not.toContain("寒暖差");
  });
  it("資料不足が無ければ今のまま（全部の日）", () => {
    const all = text(days.map((d) => row(d)));
    expect(all).toContain("上旬 29.0 — 22.0 — 20 — 70 —");
    expect(all).toContain("夏日（25℃以上）は 10日。");
    expect(all).toContain("いちばん続いたのは 10日（8/1〜8/10）");
  });
});

describe("否定の文と 0 日は、そろったときだけ（全体レビュー M-01、DS-10 の 3）", () => {
  const wind = (o: Partial<WeatherRow> = {}) => ({ windMax: 5, gust: 9, ...o });
  const rep = (rows: (WeatherRow | null)[], rowsB: (WeatherRow | null)[]) =>
    renderToStaticMarkup(mr({ station: "47893", days, rows, rowsB, picked: false, standouts: [], typhoons: new Map(), typhoonsB: new Map(), typhoonKnown: null }))
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ");
  // 名前を中身に合わせた（12/13 完了審査 F-03：保存の層はいつも ready で、読み込み中ではなく「記録の無い日ばかり」の場合）。
  // 読み込み中の日を混ぜた場合は test/data/month-report-words.test.ts「月のレポート：読み込み中の日」。
  it("行が 1 つも無い（記録の無い日ばかり）なら「雨の日はなかった」と言わない", () => {
    expect(rep(days.map(() => null), days.map(() => null))).not.toContain("雨の日はなかった");
  });
  it("10 日中 6 日の行が無く、残りに雨が無ければ「取れた 4日の中では」と範囲を言う", () => {
    const t = rep(days.map((d, i) => (i < 6 ? null : row(d, { rain: 0 }))), days.map(() => null));
    expect(t).not.toContain("雨の日はなかった。");
    expect(t).toContain("取れた 4日の中では、雨（1mm以上）の日はなかった。");
  });
  it("雨が全部の日にそろって降っていなければ「雨の日はなかった」", () => {
    expect(rep(days.map((d) => row(d, { rain: 0 })), days.map(() => null))).toContain("雨の日はなかった。");
  });
  it("前年同曜日の行が無いのに「前年同曜日は 0日」と言わない。そろえば言う", () => {
    const a = days.map((d, i) => row(d, wind(i === 2 ? { windMax: 16 } : {})));
    expect(rep(a, days.map(() => null))).toContain("強風・暴風（風の目安）の日は 1日。");
    expect(rep(a, days.map(() => null))).not.toContain("前年同曜日は 0日");
    expect(rep(a, days.map((d) => row(`2025-${d.slice(5)}`, wind())))).toContain("強風・暴風（風の目安）の日は 1日、前年同曜日は 0日。");
  });
  it("今月の風に欠けがあれば「少なくとも」", () => {
    const a = days.map((d, i) => (i === 0 ? null : row(d, wind(i === 2 ? { windMax: 16 } : {}))));
    expect(rep(a, days.map(() => null))).toContain("強風・暴風（風の目安）の日は 少なくとも 1日。");
  });
});

describe("旬の言い方（統計の相談 12/9）", () => {
  const month = (n: number, y = "2026", m = "11") => Array.from({ length: n }, (_, i) => `${y}-${m}-${String(i + 1).padStart(2, "0")}`);
  const r = (d: string, o: Partial<WeatherRow> = {}) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, max: 20 - +d.slice(8) / 5, min: 10, rain: 0, sun: 7, ...o }) as WeatherRow;
  const rep = (ds: string[], rows: (WeatherRow | null)[], picked = false) =>
    renderToStaticMarkup(mr({ station: "47893", days: ds, rows, rowsB: ds.map(() => null), picked, standouts: [], typhoons: new Map(), typhoonsB: new Map(), typhoonKnown: null }))
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ");
  const wetDays = (ds: string[]) => ds.map((d) => r(d, { rain: d.endsWith("-06") ? 73.5 : d.endsWith("-25") ? 20 : 0 }));
  it("途中の月（12/8 まで）では、雨がいちばん多かった旬を言わない（中旬・下旬はまだ無い）", () => {
    const ds = month(8, "2026", "12");
    const t = rep(ds, wetDays(ds));
    expect(t).toContain("雨（1mm以上）がいちばん続いたのは 1日");
    expect(t).not.toContain("雨がいちばん多かったのは");
  });
  it("途中の月（11/25 まで、下旬も始まっている）でも言わない（3 つの旬に値があっても、下旬は終わっていない）", () => {
    const ds = month(25);
    const t = rep(ds, wetDays(ds));
    expect(t).toContain("雨（1mm以上）がいちばん続いたのは 1日");
    expect(t).not.toContain("雨がいちばん多かったのは");
  });
  it("終わった月なら言う。10 日でない旬は日数を添える（11 月の下旬は 10 日、12 月の下旬は 11 日）", () => {
    const nov = month(30);
    expect(rep(nov, wetDays(nov))).toContain("雨がいちばん多かったのは上旬（74mm）");
    // 前年の 12 月（集計の入口は、今より先の日を実績として数えないので、終わった過去の月で）。
    const dec = month(31, "2025", "12");
    const rows = dec.map((d) => r(d, { rain: d.endsWith("-25") ? 90 : 0 }));
    expect(rep(dec, rows)).toContain("雨がいちばん多かったのは下旬（11日で 90mm）");
  });
  it("選んだ日だけのレポートでは言わない（旬の大きさがそろわない）", () => {
    const nov = month(30);
    expect(rep(nov, wetDays(nov), true)).not.toContain("雨がいちばん多かったのは");
  });
  it("上旬から下旬への向きの文は言わない（「下がった」「大きな変化はなかった」）。旬の値は表に出す", () => {
    const nov = month(30);
    const t = rep(nov, wetDays(nov));
    expect(t).not.toMatch(/上旬から下旬へ|大きな変化はなかった/);
    expect(t).toContain("上旬");
  });
  it("旬の表の差は前年同曜日（364 日前）の日を日付で組にした差。欠けた組があれば「N日で」（M-02）", () => {
    const ds = month(10);
    const rows = ds.map((d) => r(d, { rain: 10, sun: 5 }));
    const rowsB = ds.map((d, i) => (i === 3 ? null : r(d, { rain: 1, sun: 7 })));
    const t = renderToStaticMarkup(mr({ station: "47893", days: ds, rows, rowsB, picked: false, standouts: [], typhoons: new Map(), typhoonsB: new Map(), typhoonKnown: null })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    // 雨：今年 100（10 日、そろう）。差は組のそろった 9 日どうし：90 − 9 = +81、「9日で」。
    expect(t).toContain("100 +81 9日で");
  });
  it("旬の表の差の桁は値の桁と同じ（雨・日照は整数）", () => {
    const ds = month(10);
    const rows = ds.map((d) => r(d, { rain: 10.3, sun: 4.6 }));
    const rowsB = ds.map((d) => r(d, { rain: 0.4, sun: 7.2 }));
    const t = renderToStaticMarkup(mr({ station: "47893", days: ds, rows, rowsB, picked: false, standouts: [], typhoons: new Map(), typhoonsB: new Map(), typhoonKnown: null })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(t).toContain("103 +99 46 −26");
  });
});
