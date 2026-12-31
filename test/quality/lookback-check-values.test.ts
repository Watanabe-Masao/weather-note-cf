// 記事の検査のうち、材料の JSON の値で確かめる物（scripts/lookback-check-values.mjs、決まり：docs/lookback.md 2-2章）。
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { checkArticle } from "../../scripts/lookback-check-lib.mjs";
// @ts-expect-error 型の無い .mjs
import { checkValues, dewOf, laterOf, outsideOf, recentMeanOf } from "../../scripts/lookback-check-values.mjs";
// @ts-expect-error 型の無い .mjs
import { whatOf } from "../../scripts/lookback-check-what.mjs";

const flat = (v: number | string) => Array.from({ length: 24 }, () => v as number | string | null);
const day = (date: string, max: number | null, min: number, rain = 0) => ({ date, max, min, rain, sun: 5 });
/** 12/1〜5。最高は 12/2 が 21、最低は 12/1 がいちばん低い。雨は 12/2 だけ 1mm 以上。 */
const material = (change: object = {}) => ({
  date: "2026-12-05",
  days: [day("2026-11-30", 22, 3), day("2026-12-01", 16, 4), day("2026-12-02", 21, 6, 1), day("2026-12-03", 18, 9, 0.5), day("2026-12-04", 17, 8), day("2026-12-05", 20.5, 5, 12)],
  hours: { temp: flat(12), rain: flat(0), weather: flat("晴れ"), humidity: flat(50), pressure: flat(1020), wind: flat(2), direction: flat("西"), dew: Array.from({ length: 24 }, (_, i) => 10 - i / 2) },
  prevHours: { dew: flat(1) },
  sameSpan: { max9to18: 20, min0to9: 6 },
  ...change,
});
const state = (s: string, m = material()) => laterOf(s, m).state;

describe("後の日（順位・はじめて・何日ぶり）", () => {
  it("その日までの日ごとの値で合えば通し、合わなければ落とす", () => {
    expect(state("朝は、12月に入ってから2番目の冷えこみでした")).toBe("ok");
    expect(state("朝は、12月に入っていちばんの冷えこみでした")).toBe("bad");
    expect(state("この12月でいちばん多い雨です")).toBe("ok");
    expect(state("11月30日からの記録で、2番目に高い最低です")).toBe("bad");
    expect(state("昼は3日ぶりに20℃をこえた")).toBe("ok");
    expect(laterOf("昼は4日ぶりに20℃をこえた", material())).toEqual({ state: "bad", msg: "前に当てはまったのは 12/2（3日前）" });
    expect(state("1mm以上の雨は3日ぶりです")).toBe("ok");
    expect(state("この12月で、最高が20℃をこえたのははじめてです")).toBe("bad");
    expect(state("この12月で、最高が20℃に届かなかったのははじめてです")).toBe("bad");
  });
  it("話が並ぶ文は、その言葉のある区切りだけを見る。読めない文は決めない", () => {
    expect(state("朝の冷えこみがゆるみ、昼は3日ぶりに20℃をこえた")).toBe("ok");
    expect(state("12月で、最高も最低もいちばん高い日でした")).toBe("unread");
    expect(state("11月30日からの記録で、4日続いたのははじめてです")).toBe("unread");
  });
  it("期間に値の無い日があれば、順位を言わせない（材料の始まりより前も同じ）", () => {
    const m = material();
    m.days[2].max = null;
    expect(laterOf("この12月でいちばん高い最高です", m)).toEqual({ state: "gap", msg: "最高の値が無い日がある（12/2）" });
    expect(state("11月20日からの記録で、いちばん高い最高です")).toBe("gap");
  });
});

describe("露点・対象時間・欠け", () => {
  const texts = (where: string, text: string) => [{ where, text }];
  it("「乾いた」は、書いた時刻のあいだで露点が逆に動いていれば落とす", () => {
    expect(dewOf("1時から13時にかけて空気が乾き", material()).state).toBe("ok");
    expect(dewOf("1時から13時にかけて湿った空気が入り", material())).toEqual({ state: "bad", msg: "露点は 1時 10℃、13時 4℃で、向きが逆" });
    expect(dewOf("昼の空気は乾いた", material())).toEqual({ state: "unread", msg: "露点はこの日 1時 10℃〜24時 -1.5℃、前の日の24時は 1℃" });
  });
  it("一日の最低が 0〜9時の外で出た日は、下の段に時間帯の断りが無ければ印", () => {
    const m = material();
    m.hours.temp[21] = 5;
    expect(outsideOf(m).map((x: { key: string }) => x.key)).toEqual(["min"]);
    const warns = (t: string) => checkValues({ date: m.date }, m, texts("yo.lead", t)).warn.map((x: { rule: string }) => x.rule);
    expect(warns("最低は予報より低くなりました")).toEqual(["対象時間"]);
    expect(warns("最低は低くなりました。予報の最低は0〜9時の数字です")).toEqual([]);
    expect(warns("空は予報のとおりでした")).toEqual([]);
  });
  it("図に出す要素に値の無い時刻があれば印。別の日の JSON なら落とす", () => {
    const m = material();
    m.hours.wind[9] = null;
    expect(checkValues({ date: m.date, rows: ["wind"] }, m, []).warn).toEqual([{ rule: "欠け", where: "rows", msg: "風速の値が無い時刻がある（10時）。図と文で 0 や「無い」にしていないか" }]);
    expect(checkValues({ date: m.date, rows: ["hum"] }, m, []).warn).toEqual([]);
    expect(checkValues({ date: "2026-12-04" }, m, []).fail[0].rule).toBe("材料");
  });
});

// 見つけたい故障：材料のどこかにある数を、別の項目・別の時刻・別の地点の値として書く（数の照らしは、どこかにあれば通す）。
describe("何の数か", () => {
  const m = material({
    day: { max: 20.5, min: 5, rain: 12, sun: 1.9 },
    neighbors: [{ name: "宿毛", sunTotal: 7.3 }, { name: "窪川", sunTotal: 6 }],
    prevHours: { dew: flat(1), temp: flat(10.5) },
  });
  const bad = (s: string) => whatOf(s, m).bad.length;
  it("一日の値・地点の日照・時刻の値は、その項目の値と違えば落とす", () => {
    for (const [right, wrong] of [
      ["一日の最高20.5℃は14時13分", "一日の最高17.0℃は14時13分"],
      ["最高気温は20.5℃", "最高気温は17.0℃"],
      ["一日の最低5.0℃は2時53分で、前の日（12月4日）に続いて低い値です", "一日の最低8.0℃は2時53分で、前の日（12月4日）に続いて低い値です"],
      ["雨は一日で12.0mm", "雨は一日で0.5mm"],
      ["日照は1.9時間でした", "日照は5.0時間でした"],
      ["日照は宿毛7.3時間・窪川6.0時間", "日照は宿毛6.0時間・窪川7.3時間"],
      ["露点は1時の10.0℃から13時の4.0℃へ", "露点は1時の4.0℃から13時の10.0℃へ"],
    ]) expect([right, bad(right!), bad(wrong!) > 0]).toEqual([right, 0, true]);
  });
  it("前の日との差は、同じ大きさの差が逆の向きにしか無ければ落とす", () => {
    expect(bad("最高は前の日（12月4日）より3.5℃高い値です")).toBe(0);
    expect(bad("最高は前の日（12月4日）より3.5℃低い値です")).toBe(1);
    expect(bad("1時から18時の気温は、前の日の同じ時刻より1.5〜1.5℃高く")).toBe(0);
    expect(bad("1時から18時の気温は、前の日の同じ時刻より1.5〜1.5℃低く")).toBe(1);
  });
  it("前の日との差は、文に書いた項目（最高・最低・何時の気温か露点）の差と照らす。ほかの項目の差と合っても通さない", () => {
    const d = material({ day: { max: 12, min: 8 }, days: [{ date: "2026-12-04", max: 15.5, min: 4.5 }], hours: { temp: flat(12), dew: flat(3) }, prevHours: { temp: flat(10), dew: flat(5) } });
    const hit = (s: string) => whatOf(s, d).bad.length;
    for (const [right, wrong] of [
      ["最高気温は前の日より3.5℃低い", "最高気温は前の日より3.5℃高い"],
      ["最低は前の日（12月4日）の最低より3.5℃高い", "最低は前の日（12月4日）の最低より3.5℃低い"],
      ["最高は前の日より3.5℃低い", "最高は前の日より9.9℃低い"],
      ["13時の露点は、前の日の同じ時刻より2.0℃低い", "13時の露点は、前の日の同じ時刻より2.0℃高い"],
      ["1時から6時の露点は、前の日の同じ時刻より2.0〜2.0℃低く", "1時から6時の露点は、前の日の同じ時刻より2.0〜2.0℃高く"],
      ["1時から6時の気温は、前の日の同じ時刻より2.0〜2.0℃高く", "1時から6時の気温は、前の日の同じ時刻より1.0〜2.0℃高く"],
    ]) expect([right, hit(right!), hit(wrong!)]).toEqual([right, 0, 1]);
    // 何の差か 1 つに決まらない文・前の日と直に比べていない文は、大きさがどれとも合わなければ何も言わない
    for (const s of ["前の日より9.9℃低い", "前の日は雨でした、最高はこの時季の真ん中より9.9℃低い", "9時から18時の最高は前の日より9.9℃低い"]) expect([s, hit(s)]).toEqual([s, 0]);
  });
  it("ほかの地点の名前が前にある値と、打ち消した値は、高知の値と比べない", () => {
    for (const s of ["宿毛では最高気温は15.0℃", "福岡では一日の最低は1.0℃", "室戸岬は、雨は一日で3.0mm", "最高気温は17.0℃ではなく、もっと上"]) expect([s, bad(s)]).toEqual([s, 0]);
  });
  it("別の日・予報・境目の数・前の日からの動きは、読まない", () => {
    for (const s of ["前の日の一日の最高17.0℃", "12月4日は、一日の最低8.0℃", "予報の最高気温は18.0℃", "最高気温は17℃台", "一日の最低は8.0℃から5.0℃へ", "須崎の日照は5.0時間"]) expect([s, bad(s)]).toEqual([s, 0]);
  });
  it("記事の検査から呼ばれ、結び（次の日の話）は見ない", () => {
    const run = (where: string) => checkValues({ date: m.date }, m, [{ where, text: "最高気温は22.0℃。" }]).fail.map((x: { rule: string }) => x.rule);
    expect([run("lead"), run("end")]).toEqual([["何の数か"], []]);
  });
});

it("本体は、JSON があれば値で、無ければ言葉で見る（結び end は後の日を使ってよい）", () => {
  const a = { date: "2026-12-05", lead: "この12月でいちばん多い雨です。", s: [{ h: "朝", p: ["この12月でいちばんの冷えこみでした。"] }], end: "この12月でいちばんの冷えこみは次の週です。" };
  const later = (r: { fail: { rule: string; where: string }[]; warn: { rule: string; where: string }[] }) => [r.fail, r.warn].map((x) => x.filter((y) => y.rule === "後の日").map((y) => y.where));
  expect(later(checkArticle(a, null, [], material()))).toEqual([["s[0].p[0]"], []]);
  expect(later(checkArticle(a, null))).toEqual([[], ["lead", "s[0].p[0]"]]);
});

describe("近い10年の平均（「1978年から」の順位に添える）", () => {
  const near = (mean: number) => ({ from: 2016, to: 2025, mean });
  // 12/30 の材料と同じ形と値：5℃未満の日 17.9 日・雨の日 4.8 日・雨の無い日の続き 14.5 日。最高は作った値。
  const m = material({
    facts: [
      { type: "sameSeasonOf", ok: true, claim: { item: "max", recent: near(13.2) } },
      { type: "sameSeasonOf", ok: true, claim: { item: "min", recent: null } },
      { type: "monthDaysOf", ok: true, claim: { date: "2026-12-05", lines: [{ id: "rainDay", recent: near(4.8) }, { id: "min5", recent: near(17.9) }] } },
      { type: "monthDryRunOf", ok: true, claim: { date: "2026-12-05", recent: near(14.5) } },
    ],
  });
  const min5 = "最低5℃未満の日は、12月の30日までで6日";
  const rank = "1978年からの49年の同じ30日間で、いちばん少ない数です";
  const said = (s: string, ...before: string[]) => recentMeanOf(s, before, m).state;
  it("前の文が言っている物の平均と照らす。材料にある別の物の平均・違う年を書いたら落とす", () => {
    expect(said("近い10年（2016〜2025年）の平均は17.9日です", rank, min5)).toBe("ok");
    expect(said("近い10年（2016〜2025年）の平均はおよそ18日です", rank, min5), "丸めた数").toBe("ok");
    expect(recentMeanOf("近い10年（2016〜2025年）の平均は4.8日です", [rank, min5], m), "雨の日の平均").toEqual({ state: "bad", msg: "この順位の近い10年の平均は 17.9" });
    expect(said("近い10年の平均は17日です", rank, min5), "切り捨て").toBe("bad");
    expect(recentMeanOf("近い10年（2015〜2024年）の平均は17.9日です", [rank, min5], m)).toEqual({ state: "bad", msg: "平均したのは 2016〜2025年" });
  });
  it("雨の無い日の続き・前後7日の気温も、それぞれの平均で見る。材料に平均が無ければ落とす", () => {
    expect(said("近い10年の平均は14.5日です", "1mm以上の雨の無い日がいちばん長く続いたのは5日")).toBe("ok");
    expect(said("近い10年の平均は4.8日です", "1mm以上の雨の無い日がいちばん長く続いたのは5日")).toBe("bad");
    expect(said("近い10年の、前後7日の最高気温の平均は13.2℃です")).toBe("ok");
    expect(said("近い10年の平均は2.7℃です", "最低は、1978年からの12月5日の前後7日で、低い方から3番目です")).toBe("bad");
  });
  it("値や、何の平均かが読めない文は決めずに印。記事の検査を通しても同じ", () => {
    expect(said("近い10年", rank, min5)).toBe("unread");
    expect(said("近い10年の平均は17.9日です", rank)).toBe("unread");
    const run = (text: string) => checkValues({ date: m.date }, m, [{ where: "pos", text }]);
    const rules = (list: { rule: string }[]) => list.map((x) => x.rule).filter((x) => x === "近い10年");
    expect(rules(run(`${min5}。近い10年の平均は4.8日です。`).fail)).toEqual(["近い10年"]);
    expect(rules(run(`${min5}。近い10年。`).warn)).toEqual(["近い10年"]);
    expect(rules([...run(`${min5}。近い10年の平均は17.9日です。`).fail, ...run(`${min5}。近い10年の平均は17.9日です。`).warn])).toEqual([]);
  });
});
