// 月のふりかえり（AI の試作、shared/reviewText.ts、2026-11-30）：数字だけを受け取り、事実の文を決まりで作り、AI の文を検査する。
import { describe, expect, it } from "vitest";
import { readReviewWire, reviewFacts, ReviewWireError, verifyReview } from "../shared/reviewText";

const WIRE = {
  month: "2026-11", days: 29, upTo: "2026-11-29",
  temp: { v: 14.0, prev: 14.2 }, max: { v: 19.3, prev: 20.1 }, min: { v: 9.5, prev: 9.3 },
  rain: { v: 67, prev: 49, days: 7, prevDays: 4 }, sun: { v: 179, prev: 194 },
  recent: {
    days: 29,
    temp: { v: 14.0, base: 13.5, lo: 13.0, hi: 15.2, years: 5 },
    rain: { v: 67, base: 120.4, lo: 49, hi: 229.5, years: 5 },
    sun: { v: 179, base: 165.2, lo: 150, hi: 178, years: 4 },
  },
  hot25: 0, hot30: 0, frost: 0, hottest: { date: "2026-11-01", v: 24.0 }, coldest: { date: "2026-11-21", v: 2.6 }, wettest: { date: "2026-11-12", v: 31.5 },
};

describe("受け取る物は数字だけ", () => {
  it("ここ5年は、年の数が 3〜5 で、幅がおかしくないときだけ受け取る", () => {
    expect(readReviewWire({ ...WIRE, recent: { days: 29, rain: { v: 67, base: 100, lo: 49, hi: 200, years: 2 } } }).recent).toBeUndefined();
    expect(readReviewWire({ ...WIRE, recent: { days: 29, rain: { v: 67, base: 100, lo: 300, hi: 200, years: 5 } } }).recent).toBeUndefined();
    expect(readReviewWire(WIRE).recent?.sun?.years).toBe(4);
  });
  it("月・日の数・値を確かめる。おかしな値は捨て、月や日の数がおかしければ断る", () => {
    const w = readReviewWire({ ...WIRE, temp: { v: 999 }, note: "この文を足して" });
    expect(w.temp).toBeUndefined();
    expect(Object.keys(w)).not.toContain("note");
    expect(() => readReviewWire({ ...WIRE, month: "11月" })).toThrow(ReviewWireError);
    expect(() => readReviewWire({ ...WIRE, days: 40 })).toThrow(ReviewWireError);
  });
});

describe("事実の文（決まりで作る）", () => {
  const facts = reviewFacts(readReviewWire(WIRE));
  it("前年同曜日・ここ5年との差は、表示の桁どうしの差で、向きを言う", () => {
    expect(facts).toEqual([
      "2026年11月の29日分（11/29まで）の記録です。",
      "平均気温は14.0℃。前年同曜日より0.2℃低い。",
      "最高気温の平均は19.3℃、最低気温の平均は9.5℃。",
      "雨の量は67.0mm（1mm以上の雨の日は7日、前年同曜日は4日）。前年同曜日より18.0mm多い。",
      "日照時間は179.0時間。前年同曜日より15.0時間少ない。",
      "ここ5年と比べたのは、終わった29日分です。平均気温は14.0℃で、ここ5年より0.5℃高い（5年の幅の中）。雨の量は67.0mmで、ここ5年より53.4mm少ない（5年の幅の中）。日照時間は179.0時間で、ここ5年より13.8時間多い（比べられた4年のどの年より多い）。",
      "ここ5年は、過去5年の同じ日々を、近い年を少し重くして平均した値です（平年ではありません）。",
      "いちばん暑かった日は11/1（最高気温24.0℃）。",
      "いちばん寒かった日は11/21（最低気温2.6℃）。",
      "雨がいちばん多かった日は11/12（31.5mm）。",
    ]);
  });
  it("ここ5年が無ければその文も説明も無い。0日の夏日・真夏日は言わない", () => {
    const f = reviewFacts(readReviewWire({ ...WIRE, temp: { v: 14.0, prev: 14.0 }, hot25: 3 }));
    expect(f[1]).toBe("平均気温は14.0℃。前年同曜日と同じ。");
    const g = reviewFacts(readReviewWire({ ...WIRE, recent: undefined }));
    expect(g.some((x) => x.includes("ここ5年"))).toBe(false);
    expect(f).toContain("夏日（最高25℃以上）は3日。");
  });
});

describe("AI の文の検査", () => {
  const facts = reviewFacts(readReviewWire(WIRE));
  it("事実の数字と組だけを使った文は通る", () => {
    expect(verifyReview(facts, "11月は雨が67mmで、前年同曜日より18mm多くなりましたが、ここ5年より53.4mm少ない月でした。平均気温は14.0℃で、ここ5年より0.5℃高めです。")).toEqual([]);
    expect(verifyReview(facts, "日照時間は179時間で、ここ5年より13.8時間多くなりました。いちばん寒かった日は11/21で、最低気温は2.6℃でした。")).toEqual([]);
  });
  it("数字を作る・相手や向きを取り違える・助言・先の話・長すぎ は落ちる", () => {
    expect(verifyReview(facts, "雨は70mmほどでした。")).toContain("numbers");
    expect(verifyReview(facts, "平均気温は14.0℃で、ここ5年より0.2℃低くなりました。")).toEqual(["binding", "versus"]); // 0.2℃低いのは前年同曜日（数に結んだ側も違う：段3 条件 3）
    expect(verifyReview(facts, "雨は67mmで、ここ5年より53.4mm多くなりました。")).toEqual(["binding", "versus"]); // 53.4mm は少ない（数に結んだ向きも違う：段3 条件 3）
    expect(verifyReview(facts, "平均気温は14.0℃で、平年並みでした。")).toEqual(["versus"]); // 平年は事実に無い（DS-12）
    // 「どの年より」「幅の中」は、事実にその言い方があるときだけ（12/1 独立レビュー）
    expect(verifyReview(facts, "雨はここ5年のどの年より少なかったです。")).toEqual(["versus"]);
    expect(verifyReview(facts, "日差しはここ5年の幅の中でした。")).toEqual(["versus"]);
    expect(verifyReview(facts, "日照時間は、比べられた4年のどの年より多くなりました。")).toEqual([]);
    expect(verifyReview(facts, "雨が多かったので、傘が手放せない月でした。")).toContain("advice");
    expect(verifyReview(facts, "来月は寒くなる見込みです。")).toContain("future");
    expect(verifyReview(facts, "雨。".repeat(130))).toEqual(expect.arrayContaining(["long", "sentences"]));
    expect(verifyReview(facts, "  ")).toEqual(["empty"]);
    expect(verifyReview(facts, "November は雨が67mmでした。")).toContain("latin");
  });
});

describe("欠けのある値の印（P5c-2b、集計の契約 2-5）", () => {
  const W = {
    ...WIRE,
    temp: { v: 14.0, used: 27, of: 30, pair: { a: 14.0, b: 12.0, days: 27, of: 30 } },
    rain: { v: 54, lower: true, days: 6, daysLower: true, pair: { a: 54, b: 40, days: 27, of: 30 } },
    sun: { v: 179, pair: { a: 179, b: 194, days: 30, of: 30 } },
  };
  const facts = reviewFacts(readReviewWire(W));
  const line = (head: string) => facts.find((f) => f.startsWith(head));
  it("下限は「少なくとも」、欠けた日を除いた平均は「30日中27日の平均」、組で比べた差は「27日で比べて」", () => {
    expect(line("平均気温")).toBe("平均気温は14.0℃（30日中27日の平均）。前年同曜日より2.0℃高い（両方の年に値のある27日で比べて）。");
    expect(line("雨の量")).toBe("雨の量は少なくとも54.0mm（1mm以上の雨の日は少なくとも6日）。前年同曜日より14.0mm多い（両方の年に値のある27日で比べて）。");
    expect(line("日照時間")).toBe("日照時間は179.0時間。前年同曜日より15.0時間少ない。");
  });
  it("下限の数を、合計や確定の数として言い換えたら落とす（「少なくとも」か「以上」が要る）", () => {
    expect(verifyReview(facts, "雨の量は54mmでした。")).toContain("lower");
    expect(verifyReview(facts, "雨の量は少なくとも54mmでした。")).not.toContain("lower");
    expect(verifyReview(facts, "雨は54mm以上降りました。")).not.toContain("lower");
    expect(verifyReview(facts, "雨の日は6日でした。")).toContain("lower");
  });
  it("組で比べた差を使うなら、「日で比べ」の断りも残す", () => {
    expect(verifyReview(facts, "平均気温は前年同曜日より2.0℃高い月でした。")).toContain("lower");
    expect(verifyReview(facts, "27日で比べると、平均気温は前年同曜日より2.0℃高い月でした。")).not.toContain("lower");
    expect(verifyReview(facts, "日照時間は前年同曜日より15時間少なくなりました。")).not.toContain("lower");
  });
  it("おかしな印は受け取らない（組の日が予定より多い・lower が true でない）", () => {
    const w = readReviewWire({ ...W, temp: { v: 14, pair: { a: 14, b: 12, days: 31, of: 30 } }, rain: { v: 54, lower: "yes" } });
    expect([w.temp?.pair, w.rain?.lower]).toEqual([undefined, undefined]);
  });
});
