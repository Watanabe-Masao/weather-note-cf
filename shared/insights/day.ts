// 1日の候補：その日のこと（雨・日照・風・寒暖差）と、前後との比べ（昨日・先週／明日・来週。今日以外の日は 1日前・1週前／1日後・1週後、#569 の言葉）。
import { WORD_BOUNDS } from "../wpe/ledger";
import { nextMorningFalls } from "../nextMorning";
import { stormLevel } from "../storm";
import { P } from "./params";
import type { DayInput, Finding } from "./types";
import { nearGapOf, seenGapOf } from "./nearGap";
import { cap, diff, f1, n, s1 } from "./words";
import { splitOf } from "../daySplit";
import type { NearSide } from "../claims/dayInsight";
import { dayRangeOf } from "../claims/dayRange";
import { nearAll, nearView } from "../x1/near";
import type { Compared, Offset } from "../x1/question";

export function dayOwn(x: DayInput): Finding[] {
  const out: Finding[] = [];
  const row = x.row;
  if (!row) return out;
  const max = n(row.max);
  const min = n(row.min);
  const rain = n(row.rain);
  const sun = n(row.sun);
  const fc = row.type === "forecast";
  // 今日の雨は、降った分とこれからの分を分けて言う（「まとまった雨（38.5mm）の見込み」だと、全部これから降るように読める。12/25 渡辺さん）。
  const split = splitOf(row, "rain");
  const soFar = split && split.seen > 0 ? { upTo: split.upTo, ...(split.at ? { at: split.at } : {}), seen: split.seen, rest: split.rest > 0 ? split.rest : null } : null;
  const rainFacts = { rain: rain ?? 0, ...(soFar ? { upTo: soFar.upTo, seen: soFar.seen, ...(soFar.rest == null ? {} : { rest: soFar.rest }) } : {}) };
  if (x.typhoon) out.push({ kind: "day.typhoon", section: "day", score: P.typhoon.score, must: true, facts: {}, found: { is: "typhoon", text: x.typhoon } });
  // 雨と日照：どちらか目立つほう1つ（今の dayComment と同じ条件）。雨は必ず言う。
  // 予報の日か（outlook）は状態に入れて渡す：文は「見込み」を付ける（12/13 段2 に足した 7 つの 1、探り P1。22:28 渡辺さん a）。
  // 言葉の境目は見せる桁の数で（s1、D7）。寒暖差は見せる最高と最低の差（diff、N9）で、文の数も同じ差。
  if (rain != null && s1(rain) >= P.rain.heavy)
    out.push({ kind: "day.rain", section: "day", must: true, score: P.rain.w * cap(rain / P.rain.step), facts: rainFacts, found: { is: "rain", size: "heavy", amount: rain, sunBreak: false, outlook: fc, soFar } });
  else if (rain != null && s1(rain) >= P.rain.at)
    out.push({ kind: "day.rain", section: "day", must: true, score: P.rain.w * cap(Math.max(P.rain.floor, rain / P.rain.step)), facts: rainFacts, found: { is: "rain", size: "some", amount: rain, sunBreak: sun != null && s1(sun) >= P.rain.sunBreak, outlook: fc, soFar } });
  else if (sun != null && s1(sun) >= P.sunshine.much)
    out.push({ kind: "day.sunshine", section: "day", score: P.sunshine.w * cap(sun / P.sunshine.much), facts: { sun }, found: { is: "sunshine", size: "much", hours: sun, outlook: fc } });
  else if (sun != null && s1(sun) < P.sunshine.none) out.push({ kind: "day.sunshine", section: "day", score: P.sunshine.w, facts: { sun }, found: { is: "sunshine", size: "little", hours: sun, outlook: fc } });
  const level = stormLevel(n(row.windMax) ?? n(row.wind), n(row.gust));
  if (level) {
    const gust = n(row.gust);
    out.push({ kind: "day.wind", section: "day", must: true, score: P.wind.w, facts: gust != null ? { gust } : {}, found: { is: "wind", level, gust, outlook: fc } });
  }
  const range = dayRangeOf(max, min);
  if (range != null && range >= P.diurnal.at)
    out.push({ kind: "day.diurnal", section: "day", score: P.diurnal.w * cap(range / P.diurnal.at), facts: { range }, found: { is: "diurnal", range, outlook: fc } });
  return out;
}

/** 前との比べ（昨日・先週の同じ曜日）と、先との比べ（明日・来週の同じ曜日）。いつも言う（渡辺さん 11/29）。 */
export function dayFlow(x: DayInput): Finding[] {
  const out: Finding[] = [];
  const row = x.row;
  const max = n(row?.max);
  if (!row || max == null) return out;
  out.push(...nearFlow(x));
  const isToday = x.date === x.today;
  // 次の日の朝の冷え込み（今日と先の日だけ）。出す条件（3℃以上下がる・5℃以下）と点数は前のまま。
  const min = n(row.min);
  const nmin = n(x.next?.min);
  if (x.date >= x.today && x.next && min != null && nmin != null && (diff(min, nmin) >= P.nextMorning.drop || s1(nmin) <= P.nextMorning.cold)) {
    // 「まで下がる」と向きで言うのは、比べのもとが明日の最低より高いときだけ（shared/nextMorning.ts、12/16 の決まり①。保守 12/20 ⚠1）：
    // 今日は今の観測（まとめの気温の行・今日の分け方と同じ決め方）、今日でない日はその日の最低。5℃以下の側で出るときに、
    // 明日の最低のほうが高くても「下がる」と言っていた。今の観測が無い（古い形の送り）ときは下がるとは言わない。
    const falls = nextMorningFalls(isToday ? x.nowTemp : min, { v: nmin });
    out.push({
      kind: "day.nextMorning", section: "ahead",
      score: P.nextMorning.w * cap(Math.max(1, (min - nmin) / P.nextMorning.drop)),
      facts: { nextMin: nmin },
      found: { is: "nextMorning", fromToday: isToday, falls, v: nmin, outlook: x.next.type === "forecast" },
    });
  }
  return out;
}

/**
 * 前後の日との比べ（X1、Project『X1_引き渡し_01_構想書第4.1版』と『決定_X1のE1とE2_2026-12-17』）。比べは主張（shared/x1）から作る：
 * 昨日・先週とは、片側が今日なら 1〜T 時の最高どうし（T は時計）、過ぎた日どうしなら日の最高どうし。明日・来週とは予報どうし（量が同じときだけ）。
 * 材料が無い（古い形の送り）ときは言わない（X1 の比べだけ止める、構想書 7 章）。
 * 出し方（12/17 渡辺さん E3〜E5・19:05 の案）：短い形の数は差の 1 つ（その日 − 見ている日、11/30 の向き）。差が出せないときは相手の値。
 * 相手の名前に何時までの値かを添える（表の値と違う数になるわけ）。文は向きが言えるときだけ比べを言い、言えないときは相手の値を言う。
 */
function nearFlow(x: DayInput): Finding[] {
  if (!x.x1) return [];
  const [week, prev, next, nextWeek] = nearAll(x.x1, x.date, x.today);
  const items = ([[prev!, -1], [week!, -7], [next!, 1], [nextWeek!, 7]] as const).map(([c, off]) => nearItem(c, off, x.date === x.today));
  const back = items.slice(0, 2).filter((i): i is NearItem => i != null);
  const ahead = items.slice(2).filter((i): i is NearItem => i != null);
  return [...(back.length ? [nearFinding("back", back)] : []), ...(ahead.length ? [nearFinding("ahead", ahead)] : [])];
}

/** 相手 1 つ。d は差（その日 − 見ている日）。向きが言えないときは null で、相手の値だけを言う。 */
interface NearItem {
  d: number | null;
  side: NearSide;
}

const WHO = { [-7]: "prevWeek", [-1]: "prev", 1: "next", 7: "nextWeek" } as const;
function nearItem(c: Compared, off: Offset, fromToday: boolean): NearItem | null {
  const v = nearView(c, off);
  if (!v.vsSeen && !v.partnerValue) return null;
  return {
    d: v.vsSeen?.d ?? null,
    side: {
      who: WHO[off], date: v.partner, weekday: new Date(`${v.partner}T00:00:00Z`).getUTCDay(), fromToday, T: v.T, outlook: v.fc,
      value: v.partnerValue?.v ?? null,
      gap: v.vsSeen ? { partner: nearGapOf(v.vsSeen), seen: seenGapOf(v.vsSeen) } : null,
    },
  };
}

function nearFinding(side: "back" | "ahead", items: NearItem[]): Finding {
  const facts = Object.fromEntries([
    ...items.flatMap((i, k) => [...(i.d != null ? [[`d${k}`, Math.abs(i.d)]] : []), ...(i.side.value != null ? [[`v${k}`, +f1(i.side.value)]] : [])]),
    // 文に出る「12時まで」の 12（言い回しの検査が数を照らす）。
    ...(items.some((i) => i.side.T != null) ? [["T", items.find((i) => i.side.T != null)!.side.T!]] : []),
  ]);
  // 見出し：差のいちばん大きい相手。先との比べは近い日を先に（明日との差が「ほぼ同じ」でなければ明日。前からの決まり）。
  const first = items[0]!;
  const top = side === "ahead" && first.d != null && Math.abs(first.d) >= WORD_BOUNDS.nearSame.word ? first : [...items].sort((p, q) => Math.abs(q.d ?? -1) - Math.abs(p.d ?? -1))[0]!;
  return {
    kind: side === "back" ? "day.flowBack" : "day.flowAhead",
    section: side,
    must: true,
    score: cap(Math.max(0, ...items.map((i) => Math.abs(i.d ?? 0))) / P.flow.step),
    facts,
    // 前との比べの主語（「15時までの最高気温は」）は最初の文だけに置く。前の文が相手の値の文なら、主語が続かないので言い直す。
    found: { is: "near", side, items: items.map((i, k) => ({ side: i.side, opens: k === 0 || items[k - 1]!.d == null })), top: top.side },
  };
}
