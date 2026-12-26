// きのうの振り返りの記事の機械の検査（scripts/lookback-check-lib.mjs、決まり：docs/lookback.md 2-2章）。
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { calcOf, checkArticle, elementsOf } from "../../scripts/lookback-check-lib.mjs";

const material = [
  "予報(前日17時,気象庁)：天気「くもり　後　晴れ　明け方　まで　雨」風「西の風」最低(0〜9時)12 最高(9〜18時)20",
  "3h予報: weather_3h 0時:雨 3時:くもり 6時:晴れ",
  "実際：最高22.4 最低12.1 雨3.5 日照6.2 昼の概況「晴」夜「晴」",
  "時 気温 雨mm 日照h 気圧",
  "1 12.9 0 0 1030.1",
  "14 22.4 0 1.0 1026.3",
].join("\n");
const base = () => ({
  date: "2026-11-28", view: "対照：朝の雨と昼の晴れ", title: ["朝は雨、", "昼は22.4℃。"], hero: ["最高", "22.4℃", "日照", "6.2時間"],
  lead: "雨は朝までで、昼は晴れました。", s: [{ h: "朝", p: ["1時は12.9℃でした。"] }, { h: "昼", p: ["14時に22.4℃。"] }],
  k: { title: ["朝は雨、", "昼は晴れ。"], pair: [["最高", "22.4℃", "予報 20℃"], ["日照", "6.2時間", ""]], line: "昼は予報より2.4℃高くなりました。" },
  yo: { hero: ["予報の最高（9〜18時）", "20℃", "実際の最高", "22.4℃"], lead: "予報は「くもり 後 晴れ 明け方 まで 雨」、最高20℃。", s: [] },
  end: "次の日は雨でした。", calc: ["2.4℃：22.4−20"],
});
const rules = (r: { fail: { rule: string }[] }) => r.fail.map((x) => x.rule);

describe("式の検算", () => {
  it("四則の式は計算し直す", () => {
    expect(calcOf("2.4℃：22.4−20").ok).toBe(true);
    expect(calcOf("3.4℃：22.4−20").ok).toBe(false);
    expect(calcOf("6分の1：1.6÷9.9＝0.16").ok).toBe(true);
    expect(calcOf("3〜4割：69÷221＝0.31、69÷172＝0.40").ok).toBe(true);
    expect(calcOf("3〜4割：69÷221＝0.31、69÷172＝0.50").ok).toBe(false);
    expect(calcOf("4.7℃：9.0−4.3（1時から7時）").ok).toBe(true);
    expect(calcOf("27.5mm：8.5＋6.0＋5.5＋7.5（10時・11時・12時・13時までの各1時間）").ok).toBe(true);
  });
  it("文で書いた式は、検算せずに印を付ける", () => expect(calcOf("7日ぶり：17日の次の1mm以上の日が24日").kind).toBe("prose"));
});

describe("記事 1 本の検査", () => {
  it("決まりどおりの記事は落ちない", () => expect(checkArticle(base(), material).fail).toEqual([]));
  it("周りの地点・上空の数は、その名前を書いた段落だけが使える。データの行の数は使えない", () => {
    const m = `${material}\n周り 安芸（高知の東の海沿い）：1時間ごとの値の最高24.7\n上空 高知の真上（ウィンドプロファイラの観測）：9時 876m:南西8.8m/s\nデータ 取れない：衛星（約48時間分）`;
    const r = (lead: string) => rules(checkArticle({ ...base(), lead }, m));
    expect(r("雨は朝まで。安芸は24.7℃まで上がりました。")).toEqual([]);
    expect(r("雨は朝まで。24.7℃まで上がりました。")).toEqual(["数"]);
    expect(r("雨は朝まで。上空876mの風は8.8m/sでした。")).toEqual([]);
    expect(r("雨は朝まで。風は8.8m/sでした。")).toEqual(["数"]);
    expect(r("雨は朝まで。48時間でした。")).toEqual(["数"]);
  });
  it("材料にも式にも無い数は落ちる", () => {
    const a = base(); a.lead = "雨は朝までで、昼は23.1℃まで上がりました。";
    expect(rules(checkArticle(a, material))).toEqual(["数"]);
  });
  it("式の結果が違えば落ちる", () => {
    const a = base(); a.calc = ["2.4℃：22.4−21"];
    expect(rules(checkArticle(a, material))).toContain("式");
  });
  it("予報の引用は、空きと読点を除いて一致する。言い替えは落ちる", () => {
    const a = base(); a.yo.lead = "予報は「くもりのち晴れ、明け方まで雨」、最高20℃。";
    expect(rules(checkArticle(a, material))).toEqual(["引用"]);
    const b = base(); b.yo.lead = "予報は「くもり、後、晴れ」、3時間ごとの予報は6時から「晴れ」、最高20℃。";
    expect(checkArticle(b, material).fail).toEqual([]);
  });
  it("「○hPa台」は、その数で始まる値が材料にあればよい", () => {
    const a = base(); a.s[0].p = ["気圧は1030hPa台でした。"];
    expect(checkArticle(a, material).fail).toEqual([]);
  });
  it("使わない言葉と矢印は落ちる", () => {
    const a = base(); a.lead = "ふつうの晴れでした。"; a.hero[1] = "12.9→22.4℃";
    expect(rules(checkArticle(a, material))).toEqual(["言葉", "言葉"]);
  });
  it("後の日・毎正時・露点は、機械で決めずに印を付ける。end は後の日を書いてよい", () => {
    const a = base(); a.lead = "この11月ではじめての乾いた晴れで、14時に最高気温を記録しました。"; a.end = "次の日は3日ぶりの雨でした。";
    const r = checkArticle(a, material);
    expect(r.fail).toEqual([]);
    expect(r.warn.map((x: { rule: string }) => x.rule).filter((x: string) => x !== "字数").sort()).toEqual(["後の日", "毎正時", "露点"]);
  });
  it("目線の種類は 10 種類のどれか。直近 7 日と重なれば印", () => {
    const a = base(); a.view = "いい天気";
    expect(rules(checkArticle(a, material))).toEqual(["形"]);
    const r = checkArticle(base(), material, [{ date: "2026-11-25", kind: "対照" }, { date: "2026-11-10", kind: "対照" }]);
    expect(r.warn.filter((x: { rule: string }) => x.rule === "目線").map((x: { msg: string }) => x.msg)).toEqual(["「対照」は直近7日に 2026-11-25 で使った"]);
  });
  it("説明と図：本文が主役にした要素が、書く役の選んだ図の段（rows）に無ければ落ちる", () => {
    const withHum = material.replace("時 気温 雨mm 日照h 気圧", "時 気温 雨mm 日照h 気圧 湿度") + "\n2 12.0 0 0 1030.0 99";
    const a = { ...base(), rows: [] as string[] }; a.s = [{ h: "朝：湿度99%", p: ["1時は12.9℃でした。"] }, a.s[1]];
    expect(elementsOf(a)).toEqual(["hum"]);
    expect(rules(checkArticle(a, withHum))).toEqual(["図"]);
    expect(checkArticle({ ...a, rows: ["hum"] }, withHum).fail).toEqual([]);
    expect(rules(checkArticle({ ...a, rows: ["hum"] }, material))).toEqual(["数", "図"]); // 材料に湿度の毎時の値が無い
    expect(elementsOf(base())).toEqual([]);
    // 図にあるのに本文に出てこない要素は、落とさずに印
    const r = checkArticle({ ...base(), rows: ["pres"] }, material);
    expect(r.fail).toEqual([]);
    expect(r.warn.filter((x: { rule: string }) => x.rule === "図").length).toBe(1);
  });
  it("表の数も、材料と照らす", () => {
    const a = base(); (a.s[0] as { tbl?: unknown }).tbl = { h: "比べる", cols: ["", "前の日", "この日"], rows: [["最高", "21.0℃", "22.4℃"]] };
    expect(rules(checkArticle(a, material))).toEqual(["数"]);
  });
  it("天気図を載せるなら、時刻・読んだ一文・材料の控えが要る", () => {
    const a = { ...base(), chart: { t: ["09"], cap: "9時、九州の南に1014hPaの低気圧があります。" } };
    expect(rules(checkArticle(a, material))).toEqual(["図", "数"]);
    expect(checkArticle(a, material + "\n天気図（気象庁の実況天気図を目で読んだ。9時）：九州の南に1014hPaの低気圧").fail).toEqual([]);
    expect(rules(checkArticle({ ...base(), chart: { t: ["10"], cap: "" } }, material))).toEqual(["形", "形", "図"]);
  });
  it("芯は天気と空：書き出しに空の言葉が無ければ印", () => {
    const a = base(); a.lead = "気圧は一日で上がりました。";
    expect(checkArticle(a, material).warn.filter((x: { rule: string }) => x.rule === "天気").length).toBe(1);
    expect(checkArticle(base(), material).warn.filter((x: { rule: string }) => x.rule === "天気").length).toBe(0);
  });
  it("次の日の値の行は、結び（end）だけが使える", () => {
    const m = material + "\nあとから足す一行（end）のための値。本文には使わない：次の日（11/25） 最高77.7\n";
    const a = base(); a.end = "次の日の最高は77.7℃。";
    expect(checkArticle(a, m).fail.filter((x: { rule: string }) => x.rule === "数").length).toBe(0);
    const b = base(); b.lead = b.lead + "次の日は77.7℃。";
    expect(checkArticle(b, m).fail.some((x: { rule: string; where: string }) => x.rule === "数" && x.where === "lead")).toBe(true);
  });
});
