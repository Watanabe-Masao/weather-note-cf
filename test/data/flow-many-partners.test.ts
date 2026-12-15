// 相手が複数ある前後の比べ（K2-10 の残り、12/15 意味の鍵の再審査 2 回目 5-6 の 3。工程表 rd-17）。
// #1078 は明日の見出し・文・行と昨日の行を試した。ここでは相手が 2 つ（昨日・先週／明日・来週）のときの本文（text）・見出し（head）・行（rows）を、
// 文ごとに確かめる。
//
// 今日の最高が「今日ここまでの観測」（予報 15℃ に、9 時 20℃・13 時 17℃ の観測を重ねた行。flow-so-far.test.ts と同じ作り方）のとき：
//   - 今日ここまでの最高（20℃）は確かな値。1 日の最高はそれ以上。
//   - 相手より（ほぼ同じの幅を超えて）高いと言う文は確かなので「見込み」を付けず、差の大きさが今日ここまでとの差なので主語は「今日ここまでの最高気温」。
//   - ほぼ同じ・低いと言う文は、このあと上がれば変わるので「見込み」。その文の主語は 1 日の最高（「今日ここまで」ではない）。
//     確かな値（今日ここまで）に「見込み」は付かないので、主語を省いた 2 つ目の文が 1 つ目の「今日ここまでの最高気温は」を引き継ぐと、範囲が合わない。
// 期待は手で書いた（今のコードの出力を写していない）。手の期待と今の出力が違う所は it.fails で固定し、PR のコメントに書いた。
import { describe, expect, it } from "vitest";
import { dayFlow } from "../../shared/insights/day";
import type { WeatherRow } from "../../shared/types";
import { overlayObserved } from "../../src/data/observed";
import { day } from "../support/stage2Examples";

const TODAY = "2026-12-13"; // 日曜
const PREV = "2026-12-12";
const PREV_WEEK = "2026-12-06"; // 日曜
const NEXT = "2026-12-14";
const NEXT_WEEK = "2026-12-20"; // 日曜
const obs = (n: number, temp: number) => ({ ...day(TODAY, "actual", 0, 0, 0), n, temp, provider: "JMA-amedas" }) as unknown as WeatherRow;
const hours = [obs(9, 20), obs(13, 17)];
/** 今日ここまでの最高が 20℃（予報は 15℃）。 */
const soFar = overlayObserved(day(TODAY, "forecast", 15, 8, 3), hours)!;
/** 観測に替えていない今日（予報 15℃ のまま）。 */
const plain = day(TODAY, "forecast", 15, 8, 3);

type Partners = { prev?: number; prevWeek?: number; next?: number; nextWeek?: number };
const flow = (row: WeatherRow, p: Partners, date = TODAY) => {
  const at = (d: string, k: number) => new Date(Date.parse(d + "T00:00:00Z") + k * 864e5).toISOString().slice(0, 10);
  const back = (k: number, v?: number) => (v == null ? undefined : day(at(date, k), "actual", v, 5, 0));
  const ahead = (k: number, v?: number) => (v == null ? undefined : day(at(date, k), at(date, k) <= TODAY && date < TODAY ? "actual" : "forecast", v, 5, 0));
  return dayFlow({ date, today: TODAY, row, prev: back(-1, p.prev), prevWeek: back(-7, p.prevWeek), next: ahead(1, p.next), nextWeek: ahead(7, p.nextWeek), month: [] } as never);
};
const of = (row: WeatherRow, p: Partners, kind: string, date = TODAY) => flow(row, p, date).find((x) => x.kind === kind)!;
const rowsOf = (row: WeatherRow, p: Partners, kind: string, date = TODAY) => of(row, p, kind, date).rows?.map((r) => [r.k, r.v, r.d]);

describe("前との比べ（今日ここまで）：昨日より高い・先週の日曜とほぼ同じ", () => {
  const p = { prev: 12, prevWeek: 20.5 }; // 差 +8.0 と −0.5
  it("見出し：差の大きい昨日。高いので見込みなし、主語は今日ここまで", () =>
    expect(of(soFar, p, "day.flowBack").head).toBe("今日ここまでの最高気温は、昨日より8.0℃高い。"));
  // 2 つ目の文（ほぼ同じ・見込み）が、1 つ目の「今日ここまでの最高気温は」を引き継ぐ。確かな値に見込みは付かないので範囲が合わない。
  // 期待の言い方（2 つ目の文に「最高気温は」を付け直す）は、メインの判断を待つ（PR のコメント「まだ判断できない」）。
  // 持ち主：rd-17（直すのはメインの単独の PR）。戻す条件：本文の 2 つ目の文が、自分の範囲（今日ここまで／1 日）の主語を持つように直したら it に戻す。
  it.fails("文：2 つ目の文（ほぼ同じ・見込み）は、1 日の最高を主語に言い直す", () =>
    expect(of(soFar, p, "day.flowBack").text).toBe("今日ここまでの最高気温は昨日より8.0℃高い。最高気温は先週の日曜（12/6）とほぼ同じ見込み。"));
  it("文：1 つ目の文だけを見ると、今日ここまで・見込みなし", () =>
    expect(of(soFar, p, "day.flowBack").text.split("。")[0]).toBe("今日ここまでの最高気温は昨日より8.0℃高い"));
  it("行：どちらも今日ここまでとの差", () =>
    expect(rowsOf(soFar, p, "day.flowBack")).toEqual([
      ["昨日", "12.0℃", "今日ここまでより −8.0℃"],
      ["先週の日曜（12/6）", "20.5℃", "今日ここまでとほぼ同じ"],
    ]));
});

describe("前との比べ（今日ここまで）：昨日とほぼ同じ・先週の日曜より高い（順が逆）", () => {
  const p = { prev: 20.5, prevWeek: 12 };
  it("見出し：差の大きい先週。高いので見込みなし、主語は今日ここまで", () =>
    expect(of(soFar, p, "day.flowBack").head).toBe("今日ここまでの最高気温は、先週の日曜（12/6）より8.0℃高い。"));
  it("文：1 つ目の文（ほぼ同じ）は 1 日の最高を主語に、見込み", () =>
    expect(of(soFar, p, "day.flowBack").text.split("。")[0]).toBe("最高気温は昨日とほぼ同じ見込み"));
  // 2 つ目の文（高い・見込みなし）が、1 つ目の「最高気温は」（1 日の最高）を引き継ぐ。差 8.0℃ は今日ここまでとの差で、1 日の最高との差ではない
  // （このあと上がれば増える）。#1078 が見出しで直した K2-10 の形が、本文の 2 つ目の文に残っている。
  // 持ち主・戻す条件は上と同じ
  it.fails("文：2 つ目の文（高い・見込みなし）は、今日ここまでを主語に言う", () =>
    expect(of(soFar, p, "day.flowBack").text).toBe("最高気温は昨日とほぼ同じ見込み。今日ここまでの最高気温は先週の日曜（12/6）より8.0℃高い。"));
});

describe("前との比べ（今日ここまで）：昨日も先週の日曜も高い（引き継いでよい形）", () => {
  const p = { prev: 12, prevWeek: 15 };
  it("文：2 つ目の文も確かな比べなので、今日ここまでを引き継いで正しい", () =>
    expect(of(soFar, p, "day.flowBack").text).toBe("今日ここまでの最高気温は昨日より8.0℃高い。先週の日曜（12/6）より5.0℃高い。"));
});

describe("相手ごとに差の向きが違う（今日ここまで）", () => {
  it("前：見出しは差の大きい昨日（高い）", () =>
    expect(of(soFar, { prev: 12, prevWeek: 24 }, "day.flowBack").head).toBe("今日ここまでの最高気温は、昨日より8.0℃高い。"));
  // 2 つ目の文（低い・見込み）が「今日ここまでの最高気温は」を引き継ぐ。今日ここまでの最高（20℃）は先週（24℃）より低いと確かに言える一方、
  // 文は「見込み」と言う。範囲（今日ここまで）と言い切りの強さ（見込み）が合わない。
  // 持ち主・戻す条件は上と同じ
  it.fails("前：文の 2 つ目（先週より低い・見込み）は、1 日の最高を主語に言い直す", () =>
    expect(of(soFar, { prev: 12, prevWeek: 24 }, "day.flowBack").text).toBe("今日ここまでの最高気温は昨日より8.0℃高い。最高気温は先週の日曜（12/6）より4.0℃低い見込み。"));
  it("前：行", () =>
    expect(rowsOf(soFar, { prev: 12, prevWeek: 24 }, "day.flowBack")).toEqual([
      ["昨日", "12.0℃", "今日ここまでより −8.0℃"],
      ["先週の日曜（12/6）", "24.0℃", "今日ここまでより +4.0℃"],
    ]));
  const a = { next: 24, nextWeek: 17 }; // 明日は +4.0、来週は −3.0
  it("先：文はどの相手も自分の主語を持ち、基準は今日ここまでの最高", () =>
    expect(of(soFar, a, "day.flowAhead").text).toBe(
      "明日（12/14）の最高気温は24.0℃。今日ここまでの最高より4.0℃高い見込み。来週の日曜（12/20）の最高気温は17.0℃。今日ここまでの最高より3.0℃低い見込み。",
    ));
  it("先：見出しは近い明日（差がある）", () =>
    expect(of(soFar, a, "day.flowAhead").head).toBe("明日（12/14）の最高気温は、今日ここまでの最高より4.0℃高い見込み。"));
  it("先：行", () =>
    expect(rowsOf(soFar, a, "day.flowAhead")).toEqual([
      ["明日（12/14）", "24.0℃", "今日ここまでより +4.0℃"],
      ["来週の日曜（12/20）", "17.0℃", "今日ここまでより −3.0℃"],
    ]));
});

describe("どの相手もほぼ同じ（今日ここまで）", () => {
  const p = { prev: 19.5, prevWeek: 20.4, next: 20.5, nextWeek: 19.6 };
  it("前：1 文にまとめ、主語は 1 日の最高、見込み", () =>
    expect(of(soFar, p, "day.flowBack").text).toBe("今日の最高気温は、昨日も先週の日曜（12/6）もほぼ同じ見込み。"));
  it("前：見出し（差の大きい昨日）も 1 日の最高、見込み", () =>
    expect(of(soFar, p, "day.flowBack").head).toBe("今日の最高気温は、昨日とほぼ同じ見込み。"));
  it("前：行", () =>
    expect(rowsOf(soFar, p, "day.flowBack")).toEqual([
      ["昨日", "19.5℃", "今日ここまでとほぼ同じ"],
      ["先週の日曜（12/6）", "20.4℃", "今日ここまでとほぼ同じ"],
    ]));
  it("先：文", () =>
    expect(of(soFar, p, "day.flowAhead").text).toBe(
      "明日（12/14）の最高気温は20.5℃。今日ここまでの最高とほぼ同じ見込み。来週の日曜（12/20）の最高気温は19.6℃。今日ここまでの最高とほぼ同じ見込み。",
    ));
  it("先：見出し（差の大きい明日）", () =>
    expect(of(soFar, p, "day.flowAhead").head).toBe("明日（12/14）の最高気温は、今日ここまでの最高とほぼ同じ見込み。"));
});

describe("対照：観測に替えていない今日（予報のまま）は今までどおり「今日」・見込み", () => {
  const p = { prev: 12, prevWeek: 20, next: 24, nextWeek: 14 };
  it("前：文", () => expect(of(plain, p, "day.flowBack").text).toBe("最高気温は昨日より3.0℃高い見込み。先週の日曜（12/6）より5.0℃低い見込み。"));
  it("前：見出し（差の大きい先週）", () => expect(of(plain, p, "day.flowBack").head).toBe("今日の最高気温は、先週の日曜（12/6）より5.0℃低い見込み。"));
  it("前：行", () =>
    expect(rowsOf(plain, p, "day.flowBack")).toEqual([
      ["昨日", "12.0℃", "今日より −3.0℃"],
      ["先週の日曜（12/6）", "20.0℃", "今日より +5.0℃"],
    ]));
  it("先：文", () =>
    expect(of(plain, p, "day.flowAhead").text).toBe("明日（12/14）の最高気温は24.0℃。今日より9.0℃高い見込み。来週の日曜（12/20）の最高気温は14.0℃。今日より1.0℃低い見込み。"));
  it("先：見出し", () => expect(of(plain, p, "day.flowAhead").head).toBe("明日（12/14）の最高気温は、今日より9.0℃高い見込み。"));
});

describe("対照：過ぎた日（12/10 木曜、実績）は「この日」「1日前」「1週前」", () => {
  const PAST = "2026-12-10";
  const past = day(PAST, "actual", 18, 8, 0);
  const p = { prev: 15, prevWeek: 20, next: 17, nextWeek: 22 }; // 1 週後（12/17）は今日より先なので予報
  it("前：文（実績どうしなので見込みなし）", () => expect(of(past, p, "day.flowBack", PAST).text).toBe("最高気温は1日前より3.0℃高い。1週前の木曜（12/3）より2.0℃低い。"));
  it("前：見出し", () => expect(of(past, p, "day.flowBack", PAST).head).toBe("この日の最高気温は、1日前より3.0℃高い。"));
  it("前：行", () =>
    expect(rowsOf(past, p, "day.flowBack", PAST)).toEqual([
      ["1日前", "15.0℃", "この日より −3.0℃"],
      ["1週前の木曜（12/3）", "20.0℃", "この日より +2.0℃"],
    ]));
  it("先：文（1 週後だけ予報なので見込み）", () =>
    expect(of(past, p, "day.flowAhead", PAST).text).toBe("1日後（12/11）の最高気温は17.0℃。この日より1.0℃低い。1週後の木曜（12/17）の最高気温は22.0℃。この日より4.0℃高い見込み。"));
  it("先：見出し（近い 1 日後に差がある）", () => expect(of(past, p, "day.flowAhead", PAST).head).toBe("1日後（12/11）の最高気温は、この日より1.0℃低い。"));
});
