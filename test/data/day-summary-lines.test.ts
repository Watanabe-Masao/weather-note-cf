// 1日の「まとめ」の行（2026-11-24 渡辺さん）：src/daySummaryLines.ts。
import { describe, expect, it } from "vitest";
import { summaryLines } from "../support/daySummaryText";
import type { WeatherRow } from "../../shared/types";

const row = (o: Partial<WeatherRow>): WeatherRow => ({ date: "2026-11-24", n: 24, type: "forecast", provider: "Open-Meteo", raw: {}, quality: {}, ...o });
const hours = Array.from({ length: 24 }, (_, i) =>
  row({ n: i + 1, rain: i >= 7 && i < 15 ? (i === 9 ? 3 : 1) : 0, wind: 2 + (i % 3), direction: 315, visibility: 1.1 + i / 10 }),
);
/** 過ぎた日の時間は観測（12/16：過ぎた日の文は観測だけを読む。予報の行は数えない、外部の点検 B06）。 */
const seen = (hs: WeatherRow[]) => hs.map((h) => ({ ...h, type: "actual" as const, provider: "JMA" }));
const base = { row: row({ rain: 19, sun: 0.4, humidity: 73.2, max: 16, min: 10 }), hours, feelWord: "肌寒い", nextMin: { v: 5 }, sun: { rise: "6:45", set: "16:59" }, daytime: { from: 8 * 60 + 36, to: 17 * 60 + 25 }, past: false };
const text = (lines: ReturnType<typeof summaryLines>, label: string) => lines.find((l) => l.label === label)!.text;

describe("まとめの行", () => {
  it("6行（気温・雨・風・空・光・大気・空気）、押すと行く仲間つき（11/25 空気は大気から分けた）", () => {
    expect(summaryLines(base).map((l) => [l.label, l.group])).toEqual([
      ["気温", "temp"],
      ["雨", "rainwind"],
      ["風", "rainwind"],
      ["空・光", "sky"],
      ["湿度・気圧", "air"],
      ["黄砂・PM2.5・視程", "airq"],
    ]);
  });
  it("数字は表（天気・最高・最低）に無いものだけ：気温の行は肌感と明日の朝の最低", () => {
    const t = text(summaryLines(base), "気温");
    expect(t).toBe("日中は肌寒い。明日の最低の予報は 5.0℃"); // 今の観測が無いので、下がるとは言わない（shared/words/nextMorning.ts、12/16）
    expect(t).not.toMatch(/16|10/);
  });
  it("雨：雨のある時間の数・量・いちばん多い時刻（時台）", () => {
    expect(text(summaryLines(base), "雨")).toBe("雨は8時間・19.0mmの見込み。多いのは9時台");
    expect(text(summaryLines({ ...base, hours: hours.map((h) => ({ ...h, rain: 0 })), row: row({}) }), "雨")).toBe("雨の見込みはありません");
    expect(text(summaryLines({ ...base, past: true, hours: seen(hours.map((h) => ({ ...h, rain: 0 }))), row: row({ rain: 0 }) }), "雨")).toBe("0.5mm 以上の雨は無し");
  });
  it("風：主な風向と日中の風速の幅、空・光：日照と日の出入り、大気：湿度（と気圧の幅）、空気：見通し", () => {
    const l = summaryLines(base);
    expect(text(l, "風")).toBe("北西の風、日中は 2〜4 m/s");
    // 丸めた上下が同じなら 1 つの値で（11/29 レビュー）
    expect(text(summaryLines({ ...base, hours: hours.map((h) => ({ ...h, wind: 2.2 })) }), "風")).toBe("北西の風、日中は 2 m/s");
    expect(text(l, "空・光")).toBe("日差しはほとんどない見込み。日の出 6:45・日の入り 16:59");
    expect(text(l, "湿度・気圧")).toBe("湿度 平均 73%");
    expect(text(l, "黄砂・PM2.5・視程")).toBe("見通しの最小 1.1km");
    const withP = summaryLines({ ...base, hours: hours.map((h, i) => ({ ...h, pressure: 1010 + i / 2 })) });
    expect(text(withP, "湿度・気圧")).toBe("湿度 平均 73%・気圧 1010.0〜1021.5 hPa");
  });
});

import { nowValues } from "../../src/daySummaryLines";
describe("いまの値（項目の画面の上、その仲間だけ）", () => {
  const latest = row({ type: "actual", observedAt: "15:40", temp: 15.2, humidity: 73, pressure: 1016.3, wind: 2.2, direction: 315, rain: 0, sun: 0.1, visibility: null });
  it("気温の画面は気温だけ、大気は湿度・気圧（無い視程は出さない）、雨・風は風向つき", () => {
    expect(nowValues(latest, "temp")).toEqual({ at: "15:40", items: [expect.objectContaining({ label: "気温", text: "15.2" })] });
    expect(nowValues(latest, "air").items.map((x) => [x.label, x.text])).toEqual([["湿度", "73"], ["気圧", "1016.3"]]);
    expect(nowValues(latest, "rainwind").items.map((x) => [x.label, x.text, x.note])).toEqual([["降水（この1時間）", "0.0", ""], ["風速", "2.2", "北西"]]);
  });
});

describe("雨の行：データが無いことを「雨なし」と言わない（2026-11-24 渡辺さん、thread-rules）", () => {
  it("読み込み中・取れなかった・無い", () => {
    expect(text(summaryLines({ ...base, hours: null, row: row({}), hoursState: "loading" }), "雨")).toBe("読み込み中…");
    expect(text(summaryLines({ ...base, hours: [], row: row({}), hoursState: "error" }), "雨")).toBe("雨のデータを取れませんでした");
    expect(text(summaryLines({ ...base, past: true, hours: [], row: row({}), hoursState: "none" }), "雨")).toBe("雨のデータがありません");
  });
  it("一部の時間だけ分かっているときは、その中では雨なしと言うだけ", () => {
    const part = hours.slice(0, 10).map((h) => ({ ...h, rain: 0 }));
    expect(text(summaryLines({ ...base, past: true, hours: seen(part), row: row({}) }), "雨")).toBe("分かっている 10時間は雨なし");
  });
  it("時間が無くても、日の量が 0 と分かっていれば「0.5mm 以上の雨は無し」", () => {
    expect(text(summaryLines({ ...base, past: true, hours: [], row: row({ rain: 0 }), hoursState: "none" }), "雨")).toBe("0.5mm 以上の雨は無し");
  });
});

// 「雨は降らなかった」と言えるのは、気象庁の表が「--」（現象なし、品質 none）と書いたときだけ（12/12 渡辺さん：0.0〜0.4mm は「降らなかった」ではない）。
// 「0.0」は 0.5mm に届かない雨を含む。1 時間でも「0.0」（品質の印なし）が混ざれば、降らなかったとは言わない。
describe("雨の行：0.5mm に届かない雨を「降らなかった」と言わない（12/12 渡辺さん）", () => {
  const none = (h: WeatherRow) => ({ ...h, rain: 0, quality: { rain: "none" as const } });
  it("過ぎた日で全部の時間が「--」なら「雨は降らなかった」", () => {
    expect(text(summaryLines({ ...base, past: true, hours: seen(hours.map(none)), row: row({ rain: 0 }) }), "雨")).toBe("雨は降らなかった");
  });
  it("1 時間だけ「0.0」が混ざると「0.5mm 以上の雨は無し」", () => {
    const mixed = hours.map((h, i) => (i === 13 ? { ...h, rain: 0 } : none(h)));
    expect(text(summaryLines({ ...base, past: true, hours: seen(mixed), row: row({ rain: 0 }) }), "雨")).toBe("0.5mm 以上の雨は無し");
  });
  it("時間が無く、日の表が「--」なら「雨は降らなかった」、「0.0」なら「0.5mm 以上の雨は無し」", () => {
    expect(text(summaryLines({ ...base, past: true, hours: [], row: row({ rain: 0, quality: { rain: "none" } }), hoursState: "none" }), "雨")).toBe("雨は降らなかった");
    expect(text(summaryLines({ ...base, past: true, hours: [], row: row({ rain: 0.4 }), hoursState: "none" }), "雨")).toBe("0.5mm 以上の雨は無し");
  });
  it("まだの日（予報）は今までどおり「雨の見込みはありません」", () => {
    expect(text(summaryLines({ ...base, past: false, hours: hours.map(none), row: row({ rain: 0 }) }), "雨")).toBe("雨の見込みはありません");
  });
});

describe("今日のまとめ：今の気温と雨の降り始め（2026-11-24 渡辺さん）", () => {
  // 7時：0〜7時は観測（雨なし）、8時からは予報で 9時台から雨
  const today = Array.from({ length: 24 }, (_, i) =>
    row({ n: i + 1, type: i < 7 ? "actual" : "forecast", rain: i >= 9 && i < 13 ? (i === 10 ? 3 : 1) : 0, wind: 2, direction: 270 }),
  );
  const now = { temp: 15.2, rain: 0, at: "07:10" };
  it("気温の行は、いちばん先に今の気温を1つ（観測の時刻つき）", () => {
    expect(text(summaryLines({ ...base, now }), "気温")).toBe("いま 15.2℃（07:10観測）。日中は肌寒い。明日の朝は 5.0℃ まで");
  });
  it("まだ降っていなければ、予報で最初に降る時刻から（量と時間は「このあと」の予報の分）", () => {
    expect(text(summaryLines({ ...base, today: true, hours: today, now }), "雨")).toBe("9時ごろから雨の見込み（このあと 合計 6.0mm、0.5mm 以上の雨は 4時間の見込み）");
  });
  it("今降っていれば「雨を観測（時点）」、このあとの予報を添える", () => {
    expect(text(summaryLines({ ...base, today: true, hours: today, now: { ...now, rain: 1.5, at: "08:50" } }), "雨")).toBe("雨を観測（08:50時点）。このあと 合計 6.0mm、0.5mm 以上の雨は 4時間の見込み");
  });
  it("このあとの予報に雨が無ければ、そろっているときだけ「見込みはありません」", () => {
    const dry = today.map((h) => ({ ...h, rain: 0 }));
    expect(text(summaryLines({ ...base, today: true, hours: dry, now }), "雨")).toBe("24時までに雨の見込みはなし");
    const part = dry.map((h, i) => (i > 15 ? { ...h, rain: null } : h));
    expect(text(summaryLines({ ...base, today: true, hours: part, now }), "雨")).toBe("このあと分かっている 9時間は雨なし");
  });
  it("#551：0.5mm 未満の時間は「弱い雨」と言わず「0.5mm 未満の雨の予報」（12/18 rd-25 で「少し降るかも」から）。雨の見込みがあるときは添えない", () => {
    // 合計が 0.5mm に届かない弱い雨（合計が 0.5mm 以上なら合計と強さを言う：12/13 渡辺さん J5、test/data/rain-weak.test.ts）。
    const light = today.map((h) => ({ ...h, rain: h.n === 16 ? 0.2 : h.n === 17 ? 0.2 : 0 }));
    expect(text(summaryLines({ ...base, today: true, hours: light, now }), "雨")).toBe("24時までに雨の見込みはなし。15時台に 0.5mm 未満の雨の予報");
    const both = today.map((h) => (h.n === 20 ? { ...h, rain: 0.2 } : h));
    expect(text(summaryLines({ ...base, today: true, hours: both, now }), "雨")).toBe("9時ごろから雨の見込み（このあと 合計 6.2mm、0.5mm 以上の雨は 4時間の見込み）"); // 20時台の 0.2mm も合計に入る（B05）
    const dry = today.map((h) => ({ ...h, rain: 0 }));
    expect(text(summaryLines({ ...base, today: true, hours: dry, now: { ...now, rain: 1.5, at: "08:50" } }), "雨")).toBe("雨を観測（08:50時点）。このあと 24時までの雨の見込みはなし");
  });
  it("#551：23時台でも「24時までに」と範囲を言う（日付をまたぐ雨はレーダーのチップで）", () => {
    const night = today.map((h) => ({ ...h, type: h.n <= 23 ? ("actual" as const) : ("forecast" as const), rain: 0 }));
    expect(text(summaryLines({ ...base, today: true, hours: night, now: { temp: 9, rain: 0, at: "23:10" } }), "雨")).toBe("24時までに雨の見込みはなし");
  });
});

describe("今日の雨の行：欠けのある予報で降り始めを言い切らない（2026-11-24 渡辺さんの共有したレビュー）", () => {
  // 7時：0〜6時台は観測（雨なし）、7時台からは予報で 9〜12時台に雨（10時台が 3mm）
  const today = Array.from({ length: 24 }, (_, i) =>
    row({ n: i + 1, type: i < 7 ? "actual" : "forecast", rain: i >= 9 && i < 13 ? (i === 10 ? 3 : 1) : 0, wind: 2, direction: 270 }),
  );
  const t = { ...base, today: true, hourNow: 7, hoursState: "ready" as const };
  const now = { temp: 15.2, rain: 0, at: "07:10" };
  it("雨より前の時間が欠けていたら「H時台に雨の見込み。降り始めは不明」、量には「取得できた範囲」", () => {
    const gap = today.map((h) => (h.n === 9 ? { ...h, rain: null } : h));
    expect(text(summaryLines({ ...t, hours: gap, now }), "雨")).toBe("9時台に雨の見込み。降り始めは不明（このあと 合計 6.0mm、0.5mm 以上の雨は 4時間の見込み、取得できた範囲）");
    // 時間の行そのものが無いときも同じ
    expect(text(summaryLines({ ...t, hours: today.filter((h) => h.n !== 9), now }), "雨")).toBe("9時台に雨の見込み。降り始めは不明（このあと 合計 6.0mm、0.5mm 以上の雨は 4時間の見込み、取得できた範囲）");
  });
  it("雨より後ろだけが欠けていれば、降り始めは言えるが量は「取得できた範囲」", () => {
    const tail = today.map((h) => (h.n > 20 ? { ...h, rain: null } : h));
    expect(text(summaryLines({ ...t, hours: tail, now }), "雨")).toBe("9時ごろから雨の見込み（このあと 合計 6.0mm、0.5mm 以上の雨は 4時間の見込み、取得できた範囲）");
  });
  it("このあとの雨がすべて欠けていれば「0時間分」と言わず、予報が無い・読み込み中・取れなかったと言う", () => {
    const none = today.map((h) => (h.type === "forecast" ? { ...h, rain: null } : h));
    expect(text(summaryLines({ ...t, hours: none, now }), "雨")).toBe("このあとの雨の予報データがありません");
    expect(text(summaryLines({ ...t, hours: none, now, hoursState: "error" }), "雨")).toBe("このあとの雨の予報を取れませんでした");
    expect(text(summaryLines({ ...t, hours: none, now: { ...now, rain: 1, at: "08:50" }, hourNow: 8 }), "雨")).toBe("雨を観測（08:50時点）。このあとの雨の予報データがありません");
  });
  it("朝に観測だけ先に届き、予報を待っているときは「予報の時間が無い」と言わず読み込み中", () => {
    const observedOnly = today.filter((h) => h.type === "actual");
    expect(text(summaryLines({ ...t, hours: observedOnly, now, hoursState: "loading" }), "雨")).toBe("このあとの雨の予報を読み込み中…");
  });
  it("今の観測がまだ無くても、今日は今日の言い方（1日の分の「雨は N時間」にしない）", () => {
    expect(text(summaryLines({ ...t, hours: today, now: null }), "雨")).toBe("9時ごろから雨の見込み（このあと 合計 6.0mm、0.5mm 以上の雨は 4時間の見込み）");
  });
});

describe("風の幅・見通しの最小も、欠けた時間があれば「取得できた範囲」", () => {
  it("風の「日中」は太陽基準の日中（昼前〜夕方、2026-11-30）：時計の 6〜18時ではない", () => {
    // 日中 8:36〜17:25 → 9〜17時の値だけ。7時・18時の強い風は入らない。
    const h = hours.map((x) => ({ ...x, wind: x.n === 7 || x.n === 18 ? 9 : 2 }));
    expect(text(summaryLines({ ...base, hours: h }), "風")).toBe("北西の風、日中は 2 m/s");
    // 夏の日中（4:56〜19:48 の昼前〜夕方なら、7時・18時も入る）
    expect(text(summaryLines({ ...base, hours: h, daytime: { from: 6 * 60 + 40, to: 19 * 60 + 48 } }), "風")).toBe("北西の風、日中は 2〜9 m/s");
  });
  it("日中の時間が欠けている・見通しが一部だけ", () => {
    const part = hours.map((h) => (h.n === 12 ? { ...h, wind: null, visibility: null } : h));
    const l = summaryLines({ ...base, hours: part });
    expect(text(l, "風")).toBe("北西の風、日中は 2〜4 m/s（取得できた範囲）");
    expect(text(l, "黄砂・PM2.5・視程")).toBe("見通しの最小 1.1km（取得できた範囲）");
  });
});

describe("資料不足の値（DS-10、全体レビュー D-02）", () => {
  const ins = row({ rain: 12.5, sun: 0.3, humidity: 60, quality: { rain: "insufficient", sun: "insufficient", humidity: "insufficient" } });
  const lines = summaryLines({ ...base, past: true, row: ins, hours: [] });
  it("文に値を入れず、資料不足と言う（雨は降らなかった・日差しはほとんどなし、とも言わない）", () => {
    expect(text(lines, "雨")).toBe("雨の量は資料不足");
    expect(text(lines, "空・光")).toBe("日照は資料不足。日の出 6:45・日の入り 16:59");
    expect(text(lines, "湿度・気圧")).toBe("湿度は資料不足");
  });
  it("時間ごとの雨がそろえば、時間の数は言い、資料不足の量は添えない", () => {
    expect(text(summaryLines({ ...base, row: ins }), "雨")).toBe("雨は8時間。多いのは9時台");
  });
});

// 1 日の所 D7（12/12）：言葉の境目（WORD_BOUNDS・TH）どおりで、見せている数と言葉が食い違わない。期待値は固定の答え。
describe("まとめの文の言葉の境目（D7）", () => {
  // 境目の確かめなので過ぎた日の言い方で見る（予報の日の「見込み」は文の登録の K1、test/quality/sentences.test.ts）。
  const sky = (sun: number) => text(summaryLines({ ...base, past: true, row: row({ ...base.row, sun }) }), "空・光");
  it("日照 0.9 時間は「日差しはほとんどなし」、ちょうど 1.0 時間からは数で「日照 1.0時間」（境目 sunLittle 1 時間の手前・ちょうど）", () => {
    expect([sky(0.9), sky(1.0)].map((s) => s.split("。")[0]).join(" / ")).toBe("日差しはほとんどなし / 日照 1.0時間");
    // 丸めると境目に乗る値（12/13 完了審査 F-02）：0.96 は表と同じ「1.0」なので数で、0.94 は「0.9」なのでほとんどなし
    expect([sky(0.96), sky(0.94)].map((s) => s.split("。")[0]).join(" / ")).toBe("日照 1.0時間 / 日差しはほとんどなし");
  });
  it("時間の無い日の雨：日の量 0.5mm は「雨 0.5mm」（気象庁の最小の単位ちょうどは雨として数で言う）", () => {
    expect(text(summaryLines({ ...base, past: true, hours: [], row: row({ rain: 0.5 }), hoursState: "none" }), "雨")).toBe("雨 0.5mm");
  });
});

// 予報の日：どの 1 時間も 0.5mm に届かないが、日の量は 0.5mm 以上（12/13 段1 の完了審査 F-04、板 B の再現と同じ形）。
describe("雨の行：日の量が 0.5mm 以上なら「雨の見込みはありません」と言わない", () => {
  const thin = hours.map((h) => ({ ...h, rain: 0.2 }));
  it("予報の日：1 時間 0.2mm × 24・日の量 4.8mm → 量で言う", () => {
    expect(text(summaryLines({ ...base, past: false, hours: thin, row: row({ rain: 4.8 }) }), "雨")).toBe("雨 4.8mmの見込み（どの1時間も0.5mmに届かない）");
  });
  it("日の量も 0.5mm に届かなければ今までどおり", () => {
    expect(text(summaryLines({ ...base, past: false, hours: hours.map((h) => ({ ...h, rain: 0 })), row: row({ rain: 0.3 }) }), "雨")).toBe("雨の見込みはありません");
  });
});

// 1 日のまとめの時間の資料不足と「取得できた範囲」（12/13 段1 の完了審査 R1-04、板 A の再現と同じ形）：
// 極値と時間の数を同じ数え方で（extremePartial）。資料不足の時間は数えない。
describe("湿度・気圧と視程：資料不足の時間は数えず、そろわなければ「取得できた範囲」", () => {
  const obs = (n: number, o: Partial<WeatherRow> = {}) => row({ date: "2026-11-20", n, type: "actual", provider: "JMA", pressure: 1010 + n / 2, visibility: 20, rain: 0, ...o });
  const day24 = Array.from({ length: 24 }, (_, i) => obs(i + 1));
  const withQ = (k: string) => day24.map((h) => (h.n === 5 ? { ...h, quality: { [k]: "insufficient" } } : h)) as WeatherRow[];
  const past = { ...base, past: true, row: row({ date: "2026-11-20", type: "actual", provider: "JMA", rain: 0, humidity: 60 }) };
  it("24 時間そろえば注記なし", () => {
    expect(text(summaryLines({ ...past, hours: day24 }), "湿度・気圧")).toBe("湿度 平均 60%・気圧 1010.5〜1022.0 hPa");
  });
  it("気圧の 1 時間が資料不足なら、23 時間から出した極値に「取得できた範囲」", () => {
    expect(text(summaryLines({ ...past, hours: withQ("pressure") }), "湿度・気圧")).toBe("湿度 平均 60%・気圧 1010.5〜1022.0 hPa（取得できた範囲）");
  });
  it("視程の 1 時間が資料不足なら「見通しの最小 20.0km（取得できた範囲）」", () => {
    expect(text(summaryLines({ ...past, hours: withQ("visibility") }), "黄砂・PM2.5・視程")).toBe("見通しの最小 20.0km（取得できた範囲）");
  });
  it("観測の日に予報の時間が混ざっても、予報の時間は数えない", () => {
    const mixed = day24.map((h) => (h.n === 24 ? { ...h, type: "forecast" as const, provider: "Open-Meteo" } : h));
    expect(text(summaryLines({ ...past, hours: mixed }), "湿度・気圧")).toBe("湿度 平均 60%・気圧 1010.5〜1021.5 hPa（取得できた範囲）");
  });
  it("資料不足の時間雨量（1.0mm）を雨の時間に数えない", () => {
    const r = day24.map((h) => (h.n === 1 ? { ...h, rain: 1, quality: { rain: "insufficient" } } : h)) as WeatherRow[];
    expect(text(summaryLines({ ...past, hours: r }), "雨")).not.toMatch(/^雨は1時間/);
  });
});
