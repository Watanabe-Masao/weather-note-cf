// 記事の検査のうち、材料の JSON の値で確かめる物（scripts/lookback-check-values.mjs、決まり：docs/lookback.md 2-2章）。
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { checkArticle } from "../../scripts/lookback-check-lib.mjs";
// @ts-expect-error 型の無い .mjs
import { checkValues, dewOf, laterOf, outsideOf } from "../../scripts/lookback-check-values.mjs";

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

it("本体は、JSON があれば値で、無ければ言葉で見る（結び end は後の日を使ってよい）", () => {
  const a = { date: "2026-12-05", lead: "この12月でいちばん多い雨です。", s: [{ h: "朝", p: ["この12月でいちばんの冷えこみでした。"] }], end: "この12月でいちばんの冷えこみは次の週です。" };
  const later = (r: { fail: { rule: string; where: string }[]; warn: { rule: string; where: string }[] }) => [r.fail, r.warn].map((x) => x.filter((y) => y.rule === "後の日").map((y) => y.where));
  expect(later(checkArticle(a, null, [], material()))).toEqual([["s[0].p[0]"], []]);
  expect(later(checkArticle(a, null))).toEqual([[], ["lead", "s[0].p[0]"]]);
});
