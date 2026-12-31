// きのうの振り返りの記事（form 2）の機械の検査（scripts/lookback-check-form2.mjs、決まり：docs/lookback.md 2-2 章・3 章）。
import { describe, expect, it } from "vitest";
import { LOOKBACK_LIMITS, LOOKBACK_TONES, LOOKBACK_SKETCH_SHAPES, LOOKBACK_SKETCH_TEXTS } from "../../shared/lookback";
// @ts-expect-error 型の無い .mjs
import { SKETCH_LAND_MAX, expandSketch, sketchMapOf } from "../../scripts/lookback-sketch-map.mjs";
// @ts-expect-error 型の無い .mjs
import { BODY_MAX, POS_TONES, SCREEN_LIMITS, SKETCH_SHAPES, SKETCH_TEXTS, bodyOf, checkArticle2, overGuideOf, relDayOf } from "../../scripts/lookback-check-form2.mjs";

const material = [
  "予報(前日17時,気象庁)：天気「くもり　夕方　から　雨」風「西の風」最低(0〜9時)10 最高(9〜18時)18",
  "実際：最高13.4 最低8.8 雨32.5 日照0.3 昼の概況「雨時々曇一時晴」夜「大雨後一時曇」",
  "時 天気 気温 雨mm",
  "6 晴れ 9.0 0",
  "18 雨 13.1 1.0",
  "23 雨 13.0 9.0",
  "24 雨 13.0 7.5",
  "合計 18時まで 4.5",
  "あとから足す一行（end）のための値。本文には使わない：次の日（12/14） 最高22.0",
  "次の朝の予報（「これからへ」に引くためだけの物。本文には使わない）：12月14日5時の発表「雨 昼前 から くもり。日中の最高19℃」",
].join("\n");
const base = () => ({
  date: "2026-12-13", station: "47893", form: 2, view: "非対称：雨の大半が夜に",
  title: "日差しはわずか、雨は夜に片寄った。",
  lead: "晴れの記録は朝までで、夜遅くに雨が強まりました。",
  pos: null,
  find: { h: "雨が集まったのは、夜", p: ["18時で一日を分けると、雨は夜に片寄っていました。"], fig: { kind: "split", unit: "mm", parts: [{ label: "18時まで", v: 4.5, hours: 18 }, { label: "18時から24時", v: 28, hours: 6 }] }, note: "雨量は、各時刻までの1時間の値を足した物です。" },
  flow: [{ h: "朝", p: "朝は晴れの記録が多い空でした。" }, { h: "夜", p: "23時までの1時間は9.0mmでした。" }],
  yo: { p: "夕方から雨という予報と、おおむね重なります。予報の最高18℃に対し、一日を通しても13.4℃まででした。" },
  sou: null,
  memo: ["18時から24時は28.0mm＝32.5−4.5", "一日の値：最高13.4℃、最低8.8℃、雨32.5mm", "予報の最高18℃（9〜18時）"],
  end: "次の日は22.0℃まで上がりました。",
});
const check = (patch: Record<string, unknown> = {}, data: unknown = null) => checkArticle2({ ...base(), ...patch }, material, [], data);
const rules = (r: { fail: { rule: string; where: string }[] }) => r.fail.map((x) => `${x.rule}:${x.where}`);
const warns = (r: { warn: { rule: string; where: string }[] }) => r.warn.map((x) => `${x.rule}:${x.where}`);

describe("新しい構成（form 2）の記事の検査", () => {
  it("決まりどおりの記事は、落ちも印も無い", () => {
    expect(check()).toEqual({ date: "2026-12-13", fail: [], warn: [] });
  });
  it("形：要る欄が無い・仮説の欄の形が違う・図の形が違う記事は落ちる", () => {
    expect(rules(check({ find: undefined }))).toContain("形:find");
    const { sou: _s, ...noSou } = base();
    expect(rules(checkArticle2(noSou, material))).toEqual(["形:sou"]);
    expect(rules(check({ sou: ["こう考えると…"] }))).toEqual(["形:sou"]);
    expect(rules(check({ find: { ...base().find, fig: { kind: "bars" } } }))).toEqual(["形:find.fig"]);
    expect(rules(check({ find: { ...base().find, fig: { kind: "table", cols: ["a", "b"], rows: [["x"]] } } }))).toEqual(["形:find.fig"]);
    expect(rules(check({ flow: [{ h: "朝", p: ["段落の並び"] }, { h: "夜", p: "夜は雨。" }] }))).toEqual(["形:flow[0]"]);
    expect(rules(check({ view: "雨の日" }))).toEqual(["形:view"]);
  });
  it("あとから足す一行がまだ無い記事は、落とさず印にする（次の日の記録が出る前に書くため）", () => {
    const r = check({ end: undefined });
    expect(r.fail).toEqual([]);
    expect(warns(r)).toEqual(["形:end"]);
  });
  it("近い10年：2026-12-30 からの記事で「1978年から」の順位を言って、平均を添えていなければ印", () => {
    const pos = "最低5℃未満の日は、1978年からの49年の同じ期間で、いちばん少ない数です。";
    const near = (o: Record<string, unknown>) => warns(check(o)).filter((x: string) => x.startsWith("近い10年"));
    expect(near({ date: "2026-12-30", pos })).toEqual(["近い10年:pos"]);
    expect(near({ date: "2026-12-30", pos: `${pos}近い10年（2016〜2025年）の平均は17日です。` })).toEqual([]);
    expect(near({ date: "2026-12-30", pos: "最低5℃未満の日は、1978年からの49年の同じ期間で、少ない方から第1位です。" }), "「位」と書いても見る").toEqual(["近い10年:pos"]);
    expect(near({ pos }), "前の記事は見ない").toEqual([]);
  });
  it("字数：線は本文全体に 1 つ。欄ごとの目安は、超えた所をまとめて 1 行の印", () => {
    const long = check({ flow: [{ h: "朝", p: "あ".repeat(BODY_MAX) }, { h: "夜", p: "夜は雨でした。" }] });
    expect(rules(long)).toContain("字数:本文");
    const r = check({ lead: `晴れの記録は朝まで。${"雨".repeat(90)}`, find: { ...base().find, h: "雨".repeat(25) } });
    expect(r.fail).toEqual([]);
    expect(r.warn.filter((w: { rule: string }) => w.rule === "字数")).toHaveLength(1);
    expect(r.warn[0].msg).toContain("2 件");
    expect(overGuideOf(base())).toEqual([]);
    // 本文に数えるのは読者がふつうに読む所だけ（題・見出し・根拠の控えは数えない）。
    expect(bodyOf(base()).join("")).not.toContain("32.5−4.5");
  });
  it("言葉：本文の「毎正時」・予報の段のかっこ・使わない言葉は落ちる。根拠の控えの「毎正時」は落とさない", () => {
    expect(rules(check({ lead: "晴れの記録は朝まで。毎正時の記録で見ると雨は夜でした。" }))).toEqual(["言葉:lead"]);
    expect(check({ memo: [...base().memo, "毎正時の値で数えた"] }).fail).toEqual([]);
    expect(rules(check({ yo: { p: "夕方から雨という予報（県の中部）と重なります。" } }))).toEqual(["言葉:yo.p"]);
    expect(rules(check({ lead: "晴れの記録は朝まで。平年より雨の多い夜でした。" }))).toEqual(["言葉:lead"]);
    expect(rules(check({ yo: { p: "夕方から雨の予報は外れました。" } }))).toEqual(["言葉:yo.p"]);
  });
  it("言葉：「きのう・きょう・あす・けさ」は、同じ文に日付が無ければ落ちる（来年読む人にも分かるように）", () => {
    expect(rules(check({ lead: "晴れの記録は朝まで。きのうより雨の多い夜でした。" }))).toEqual(["言葉:lead"]);
    expect(rules(check({ memo: [...base().memo, "けさの発表の予報"] }))).toEqual(["言葉:memo[3]"]);
    expect(check({ lead: "晴れの記録は朝まで。きのうの12日より雨の多い夜でした。" }).fail).toEqual([]);
    expect(relDayOf("12月24日は晴れ。あすは雨の予報です。")).toBe("あす");
    expect(relDayOf("あすの26日は雨の予報です。この日は晴れ。")).toBeNull();
  });
  it("次の朝の予報の言葉と数は、本文では使えない", () => {
    expect(rules(check({ yo: { p: "予報は「雨 昼前 から くもり」でした。" } }))).toEqual(["引用:yo.p"]);
    expect(rules(check({ lead: "晴れのち雨で、19℃まで上がりました。" })).concat(warns(check({ lead: "晴れのち雨で、19℃まで上がりました。" }))).some((x) => x.startsWith("数:"))).toBe(true);
  });
  it("数：本文の数は、材料の 1 枚か根拠の控えに無ければ落ちる。次の日の値は、あとから足す一行だけ", () => {
    expect(rules(check({ flow: [{ h: "朝", p: "朝は晴れ。" }, { h: "夜", p: "23時までの1時間は9.5mmでした。" }] }))).toEqual(["数:flow[1].p"]);
    // 28.0 は材料に無いが、根拠の控えに式がある
    expect(check({ lead: "晴れの記録は朝まで。夜の6時間に28.0mmの雨。" }).fail).toEqual([]);
    expect(rules(check({ lead: "晴れの記録は朝まで。次の日は22.0℃でした。" }))).toEqual(["数:lead"]);
  });
  it("数：根拠の控えにあって材料で確かめられない数は、何件あっても 1 行の印", () => {
    const r = check({ memo: [...base().memo, "上空の湿度は59%から97%（潮岬）", "室戸岬は16.3℃"] });
    expect(r.fail).toEqual([]);
    expect(r.warn).toHaveLength(1);
    expect(r.warn[0]).toMatchObject({ rule: "数", where: "memo" });
    expect(r.warn[0].msg).toContain("3 件");
  });
  it("式：根拠の控えの式は計算し直す。合わなければ落ちる", () => {
    expect(rules(check({ memo: ["18時から24時は28.0mm＝32.5−5.5", ...base().memo.slice(1)] }))).toEqual(["式:memo[0]"]);
    expect(check({ memo: [...base().memo, "8割あまり＝28.0÷32.5"] })).toMatchObject({ fail: [], warn: [] });
  });
  it("数：一日の最高・最低の出た時刻は、根拠の控えに 10 分ごとの観測の行がある日だけ言える", () => {
    const flow = [{ h: "朝", p: "一日の最高13.4℃が出たのは13時29分でした。" }, { h: "夜", p: "夜は雨。" }];
    expect(rules(check({ flow, memo: [...base().memo, "最高の時刻 13時29分"] }))).toEqual(["数:flow[0].p"]);
    expect(check({ flow, memo: [...base().memo, "10分ごとの観測：最高の時刻は13時29分"] }).fail).toEqual([]);
  });
  it("引用：予報の段のかぎかっこは、材料の言葉と一致する", () => {
    expect(check({ yo: { p: "予報は「くもり 夕方 から 雨」でした。" } }).fail).toEqual([]);
    expect(rules(check({ yo: { p: "予報は「くもり のち 雨」でした。" } }))).toEqual(["引用:yo.p"]);
  });
  it("図：雨を分けた図の量は、材料の 1 時間ごとの値と合う", () => {
    const rain = Array.from({ length: 24 }, (_, i) => (i === 10 ? 4.5 : i === 22 ? 28 : 0));
    const hours = { rain, temp: rain.map(() => 13), weather: rain.map(() => "雨") };
    const data = { date: "2026-12-13", day: { rain: 32.5 }, sameSpan: { max9to18: 13, min0to9: 13 }, hours };
    const only = (r: { fail: { rule: string; where: string }[] }) => rules({ fail: r.fail.filter((x) => x.rule === "図") });
    expect(only(check({}, data))).toEqual([]);
    expect(only(check({}, { ...data, day: { rain: 30 } }))).toEqual(["図:find.fig"]);
    expect(only(check({}, { ...data, hours: { ...hours, rain: rain.map((v, i) => (i === 10 ? 3.5 : i === 22 ? 29 : v)) } }))).toEqual(["図:find.fig.parts[0]", "図:find.fig.parts[1]"]);
  });
  it("仮説の段：決まり文句と、問いの重なりは印", () => {
    const sou = { q: "雨が夜に強まったわけは？", idea: "低気圧が近づいたと考えると、つじつまが合います。", against: "風は西寄りのままでした。", unknown: "上空の観測がありません。" };
    const r = check({ sou, find: { ...base().find, h: "雨はいつ降った？" } });
    expect(r.fail).toEqual([]);
    expect(warns(r)).toEqual(["言葉:sou.idea", "言葉:sou.q"]);
  });
  it("画面の形の上限は、正本（shared/lookback.ts）と同じ数で見る", () => {
    expect(SCREEN_LIMITS).toEqual({ ...LOOKBACK_LIMITS });
    expect(POS_TONES).toEqual([...LOOKBACK_TONES]);
    expect(rules(check({ title: "あ".repeat(LOOKBACK_LIMITS.title + 1) }))).toEqual(["形:title"]);
  });
  it("位置の一行には根拠の図と表が要る。書く役が数えた数は、数え方を添えて表にあれば言える", () => {
    const pos = "一日32.5mmの雨は、この時季の雨の日と並べると、多い方から4番目です。";
    const posFig = { cap: "雨の日を多い順に並べた図", graph: { kind: "rank", unit: "mm", vals: [40, 2], v: 32.5, at: 1 }, cols: ["多い順", "一日の雨"], rows: [["この日（4番目）", "32.5mm"]] };
    expect(rules(check({ pos }))).toContain("位置:posFig");
    expect(rules(check({ pos, posFig }))).toEqual(["数:pos"]);
    expect(rules(check({ pos, posFig: { ...posFig, counted: "記録を足して数えた。" } }))).toEqual([]);
    expect(rules(check({ posFig }))).toEqual(["形:posFig"]);
  });
  it("図に並べる日の数は、アプリが受け取る数まで（順位の図は、最近5年のこの時季の 156 日が入る）", () => {
    const run = (n: number) => rules(check({ pos: "この時季の中の位置です。", posFig: { cap: "多い順", graph: { kind: "rank", unit: "時間", vals: Array.from({ length: n }, () => 1), v: 0.1, at: n }, cols: ["順", "日照"], rows: [["この日", "0.1時間"]] } }));
    expect(run(155)).not.toContain("形:posFig.graph");
    expect(run(LOOKBACK_LIMITS.posRank)).not.toContain("形:posFig.graph");
    expect(run(LOOKBACK_LIMITS.posRank + 1)).toContain("形:posFig.graph");
  });
  it("日ごとの線の値は、材料の日ごとの値と照らす", () => {
    const pos = "最低8.8℃は、12月に入ってからの値です。";
    const fig = (v: number) => ({ cap: "日ごとの最低気温", graph: { kind: "series", unit: "℃", tone: "cold", s: [{ d: "12/12", v: 10 }, { d: "12/13", v }], marks: [1] }, cols: ["日", "最低気温"], rows: [["12月13日", "8.8℃"]] });
    const days = { days: [{ date: "2026-12-13", min: 8.8, max: 13.4 }] };
    expect(rules(check({ pos, posFig: fig(8.8) }, days)).filter((r) => r.startsWith("図"))).toEqual([]);
    expect(rules(check({ pos, posFig: fig(9.8) }, days))).toContain("図:posFig.graph");
  });
  it("支える図（figs）：型と選んだわけだけ。数を書いた形・要る記録が材料に無い図・本文に無い比べの図は落ちる", () => {
    const eight = (f: (i: number) => unknown) => Array.from({ length: 8 }, (_, i) => ({ hour: i * 3, v: f(i) }));
    const data = {
      date: "2026-12-13", day: { max: 13.4, min: 8.8, rain: 32.5 }, sameSpan: { max9to18: 13, min0to9: 13 },
      hours: { rain: Array.from({ length: 24 }, (_, i) => (i === 10 ? 4.5 : i === 22 ? 28 : 0)), temp: Array.from({ length: 24 }, () => 13), weather: Array.from({ length: 24 }, () => "雨") },
      days: [{ date: "2026-12-12", max: 19.7 }, { date: "2026-12-13", max: 13.4 }],
      times: { max: { v: 13.4, at: "13:29" }, min: { v: 8.8, at: "04:07" } },
      forecast: { threeHourly: { weather: eight(() => "くもり"), temp: eight((i) => 10 + i) } },
    };
    const prev = { kind: "prev", gain: ["compare", "position"], why: "前の日より低いと書いた", lost: "差の大きさと、この時季の中の位置のつながり" };
    const axis = { kind: "axis", gain: ["time"], why: "予報との比べ", lost: "違いが出た時刻" };
    // 5 つの基準のどれにも当たらない図・外すと何が分かりにくいかを書いていない図は、形で落ちる。
    expect(rules(check({ figs: [{ ...axis, gain: [] }] }, null))).toContain("形:figs");
    expect(rules(check({ figs: [{ kind: "axis", gain: ["time"], why: "予報との比べ" }] }, null))).toContain("形:figs");
    const flow = [{ h: "朝", p: "朝は晴れの記録が多い空でした。" }, { h: "夜", p: "23時までの1時間は9.0mmでした。前の日より雨の多い夜でした。" }];
    const figFails = (patch: Record<string, unknown>, d: unknown = data) => rules(check(patch, d)).filter((x) => x.endsWith(":figs"));
    expect(figFails({ figs: [prev, axis], flow })).toEqual([]);
    expect(figFails({ figs: [{ ...prev, max: 19.7 }], flow })).toEqual(["形:figs"]);
    expect(figFails({ figs: [{ kind: "map", why: "x" }], flow })).toEqual(["形:figs"]);
    expect(figFails({ figs: [axis, axis] })).toEqual(["形:figs"]);
    // 本文が前の日と比べていないのに、前の日との比べの図を置かない（図が、文に無いことを言い出さない）。
    expect(figFails({ figs: [prev] })).toEqual(["図:figs"]);
    expect(figFails({ figs: [prev], flow }, { ...data, times: {} })).toEqual(["図:figs"]);
    expect(figFails({ figs: [axis] }, { ...data, forecast: { threeHourly: { weather: eight(() => "くもり") } } })).toEqual(["図:figs"]);
  });
  it("挿絵（sou.sketch）：選んだ印と中身は両方。決まった部品だけ、絵の中の数は本文にある数だけ、記録の数が要る", () => {
    const sou = { q: "雨が夜に片寄ったのはなぜか", idea: "低気圧が近づいたと考えます。", against: "風は西寄りのままでした。", unknown: "上空の観測が無く、分かりません。" };
    const pick = { kind: "sketch", gain: ["relation"], why: "考えを絵で見せる", lost: "空気の動きが分かりにくくなる" };
    const sketch = { h: 100, alt: "雨の絵。", items: [{ t: "rect", c: "frame", x: 0, y: 0, w: 320, h: 100 }, { t: "text", c: "num", x: 10, y: 20, s: "23時 9.0mm" }, { t: "text", c: "ask", x: 10, y: 60, s: "どこから？" }] };
    const fails = (patch: Record<string, unknown>) => check(patch).fail.filter((x: { where: string }) => x.where === "sou.sketch").map((x: { msg: string }) => x.msg);
    expect(fails({ sou: { ...sou, sketch }, figs: [pick] })).toEqual([]);
    expect(fails({ sou: { ...sou, sketch }, figs: [] })).toHaveLength(1);
    expect(fails({ sou: { ...sou, sketch } })).toHaveLength(1);
    expect(fails({ sou, figs: [pick] })).toHaveLength(1);
    const bad = (items: unknown[], more: Record<string, unknown> = {}) => fails({ sou: { ...sou, sketch: { ...sketch, ...more, items: [...sketch.items, ...items] } }, figs: [pick] }).join("\n");
    expect(bad([{ t: "text", c: "num", x: 10, y: 40, s: "高知 15.3℃" }])).toMatch(/数「15.3」が本文に無い/);
    expect(bad([{ t: "text", c: "ask", x: 10, y: 40, s: "9.0mmはどこから？" }])).toMatch(/考えの種類の字/);
    expect(bad([{ t: "rect", c: "frame", x: 0, y: 0, w: 10, h: 10, fill: "red" }])).toMatch(/書ける欄/);
    expect(bad([{ t: "image", c: "frame" }])).toMatch(/形は path/);
    expect(bad([{ t: "path", c: "warm", d: "M0 0<script>" }])).toMatch(/線の命令/);
    expect(bad([], { notes: ["前の日は19.7℃"] })).toMatch(/数「19.7」が本文に無い/);
    expect(fails({ sou: { ...sou, sketch: { ...sketch, items: [sketch.items[0], sketch.items[2]] } }, figs: [pick] }).join()).toMatch(/記録の数/);
  });
  it("挿絵の地図（t: map）：範囲と置き場所だけを書く。陸は手で描かない。送る道具が海の四角と陸の線にする", () => {
    const sou = { q: "雨が夜に片寄ったのはなぜか", idea: "低気圧が近づいたと考えます。", against: "風は西寄りのままでした。", unknown: "上空の観測が無く、分かりません。" };
    const pick = { kind: "sketch", gain: ["relation"], why: "考えを絵で見せる", lost: "空気の動きが分かりにくくなる" };
    const base = [{ t: "rect", c: "frame", x: 0, y: 0, w: 320, h: 260 }, { t: "text", c: "num", x: 10, y: 20, s: "23時 9.0mm" }];
    const fails = (items: unknown[]) => check({ sou: { ...sou, sketch: { h: 260, alt: "地図の絵。", items: [...base, ...items] } }, figs: [pick] }).fail.filter((x: { where: string }) => x.where === "sou.sketch").map((x: { msg: string }) => x.msg).join("\n");
    expect(fails([{ t: "map", v: "shikoku", x: 6, y: 40, w: 308 }])).toBe("");
    expect(fails([{ t: "map", v: "hokkaido", x: 6, y: 40, w: 308 }])).toMatch(/地図の範囲/);
    expect(fails([{ t: "map", v: "shikoku", x: 6, y: 120, w: 308 }])).toMatch(/絵の外/);
    expect(fails([{ t: "map", v: "shikoku", x: 6, y: 40, w: 308, fill: "red" }])).toMatch(/書ける欄/);
    expect(fails([{ t: "path", c: "land", d: "M0 0L1 1Z" }])).toMatch(/手で描かない/);
    // 地点の置き場所は道具が決める：高知は足摺岬より北東、1km の長さは横幅で決まる。
    const m = sketchMapOf("shikoku", 6, 40, 308)!;
    const [k, a] = [m.at("高知")!, m.at("足摺岬")!];
    expect(k[0]).toBeGreaterThan(a[0]);
    expect(k[1]).toBeLessThan(a[1]);
    expect(m.at([131.6, 34.35])).toEqual([6, 40]);
    expect(m.km).toBeCloseTo(0.977, 2);
    // 送る形：地図は、海の四角と陸の線に。陸の線は画面の線（sketchLand）に収まり、枠からはみ出さない。
    const out = expandSketch({ h: 260, alt: "地図の絵。", items: [...base, { t: "map", v: "nishinihon", x: 8, y: 150, w: 100 }] });
    const [sea, land] = out.items.slice(-2);
    expect(sea).toEqual({ t: "rect", c: "map-sea", x: 8, y: 150, w: 100, h: sketchMapOf("nishinihon", 8, 150, 100)!.h });
    expect(land.c).toBe("land");
    expect(land.d.length).toBeLessThanOrEqual(LOOKBACK_LIMITS.sketchLand);
    expect(SKETCH_LAND_MAX).toBe(LOOKBACK_LIMITS.sketchLand);
    const nums = (land.d.match(/-?[0-9.]+/g) ?? []).map(Number);
    expect(Math.min(...nums)).toBeGreaterThanOrEqual(8);
  });
  it("挿絵の種類は、正本（shared/lookback.ts）と同じ", () => {
    expect(SKETCH_SHAPES).toEqual([...LOOKBACK_SKETCH_SHAPES]);
    expect(SKETCH_TEXTS).toEqual([...LOOKBACK_SKETCH_TEXTS]);
  });
  it("これからへ：位置と所感は記録で言えることだけ。先の天気を自分の言葉で言うと落ちる。予報の引用は印", () => {
    const ahead = { wrote: "12月14日の朝", facts: [{ k: "日照", w: "短い方", p: "12月13日は0.3時間。" }], note: "雨の日が続いています。晴れる日がいつ戻るのかが、気になっています。" };
    expect(check({ ahead })).toEqual({ date: "2026-12-13", fail: [], warn: [] });
    expect(rules(check({ ahead: { ...ahead, note: "12月14日は晴れて気温が上がりそうです。" } }))).toEqual(["予報:ahead.note"]);
    expect(rules(check({ ahead: { ...ahead, facts: [{ k: "雨", w: "続く見込み", p: "12月13日は32.5mm。" }] } }))).toEqual(["予報:ahead.facts[0]"]);
    expect(rules(check({ ahead: { ...ahead, wrote: "次の日の朝" } }))).toEqual(["日付:ahead.wrote"]);
    expect(rules(check({ ahead: { ...ahead, facts: [{ k: "日照", w: "短い方", p: "12月13日は0.7時間。" }] } }))).toEqual(["数:ahead.facts[0]"]);
    expect(rules(check({ ahead: { wrote: "12月14日の朝", note: "x" } }))).toEqual(["形:ahead"]);
    const fc = check({ ahead: { ...ahead, fc: { issued: "12月14日5時", text: "晴れ 時々 くもり 最高 22℃" } } });
    expect(fc.fail).toEqual([]);
    expect(warns(fc)).toEqual(["引用:ahead.fc"]);
    expect(rules(check({ ahead: { ...ahead, fc: { issued: "けさ", text: "晴れ" } } }))).toEqual(["形:ahead.fc"]);
    const quote = { issued: "12月14日5時", text: "晴れ 時々 くもり。日中の最高22℃" };
    const same = check({ ahead: { ...ahead, fc: quote } }, { nextForecast: quote });
    // 材料の JSON がこの欄だけなので、ほかの検査の落ちは見ない（引用の所だけ）。
    expect([...rules(same), ...warns(same)]).not.toContain("引用:ahead.fc");
    expect(rules(check({ ahead: { ...ahead, fc: { ...quote, text: "晴れ。日中の最高22℃" } } }, { nextForecast: quote }))).toContain("引用:ahead.fc");
    expect(bodyOf({ ...base(), ahead }).join("")).toContain("気になっています");
  });
});
