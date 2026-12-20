// 1日の候補：その日のこと（雨・日照・風・寒暖差）と、前後との比べ（昨日・先週／明日・来週。今日以外の日は 1日前・1週前／1日後・1週後、#569 の言葉）。
import { WORD_BOUNDS } from "../wpe/ledger";
import { weekdayOf } from "../holidays";
import { nextMorningFalls } from "../nextMorning";
import { STORM, stormLevel } from "../storm";
import { P } from "./params";
import type { DayInput, Insight } from "./types";
import { cap, diff, f1, md, n, s1, shown } from "./words";
import { nearAll, type NearView, nearView } from "../x1/near";
import type { Compared, Offset } from "../x1/question";

export function dayOwn(x: DayInput): Insight[] {
  const out: Insight[] = [];
  const row = x.row;
  if (!row) return out;
  const max = n(row.max);
  const min = n(row.min);
  const rain = n(row.rain);
  const sun = n(row.sun);
  const fc = row.type === "forecast";
  if (x.typhoon) out.push({ kind: "day.typhoon", section: "day", score: P.typhoon.score, must: true, facts: {}, text: x.typhoon });
  // 雨と日照：どちらか目立つほう1つ（今の dayComment と同じ条件・同じ言い方）。雨は必ず言う。
  // 予報の日の文は「見込み」を付ける（12/13 段2 に足した 7 つの 1、探り P1。22:28 渡辺さん a：付ける。予報を事実の形で言わない）。
  const mi = fc ? "の見込み" : "";
  // 言葉の境目は見せる桁の数で（s1、D7）。寒暖差は見せる最高と最低の差（diff、N9）で、文の数も同じ差。
  if (rain != null && s1(rain) >= P.rain.heavy)
    out.push({ kind: "day.rain", section: "day", must: true, score: P.rain.w * cap(rain / P.rain.step), facts: { rain }, text: `まとまった雨（${f1(rain)}mm）${mi}。` });
  else if (rain != null && s1(rain) >= P.rain.at)
    out.push({ kind: "day.rain", section: "day", must: true, score: P.rain.w * cap(Math.max(P.rain.floor, rain / P.rain.step)), facts: { rain }, text: `雨が${f1(rain)}mm${mi}${sun != null && s1(sun) >= P.rain.sunBreak ? "、晴れ間もあり" : ""}。` });
  else if (sun != null && s1(sun) >= P.sunshine.much)
    out.push({ kind: "day.sunshine", section: "day", score: P.sunshine.w * cap(sun / P.sunshine.much), facts: { sun }, text: `日差しがたっぷり${mi}（日照${f1(sun)}時間）。` });
  else if (sun != null && s1(sun) < P.sunshine.none) out.push({ kind: "day.sunshine", section: "day", score: P.sunshine.w, facts: { sun }, text: fc ? "日差しはほとんど無い見込み。" : `日差しはほとんどなし。` });
  const level = stormLevel(n(row.windMax) ?? n(row.wind), n(row.gust));
  if (level) {
    const gust = n(row.gust);
    out.push({ kind: "day.wind", section: "day", must: true, score: P.wind.w, facts: gust != null ? { gust } : {}, text: `${STORM[level].label}${gust != null ? `（最大瞬間${f1(gust)}m/s）` : ""}${fc ? "の見込み" : ""}。` });
  }
  const range = max != null && min != null ? diff(max, min) : null;
  if (range != null && range >= P.diurnal.at)
    out.push({ kind: "day.diurnal", section: "day", score: P.diurnal.w * cap(range / P.diurnal.at), facts: { range }, text: `寒暖差が${f1(range)}℃と大きめ${mi}。`, rows: [{ k: "寒暖差", v: `${f1(range)}℃`, d: "大きめ", own: true, fc }] });
  return out;
}

/** 前との比べ（昨日・先週の同じ曜日）と、先との比べ（明日・来週の同じ曜日）。いつも言う（渡辺さん 11/29）。 */
export function dayFlow(x: DayInput): Insight[] {
  const out: Insight[] = [];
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
    const who = isToday ? "明日" : "1日後";
    const fcNext = x.next.type === "forecast";
    const v = shown(x.next, nmin);
    out.push({
      kind: "day.nextMorning", section: "ahead",
      score: P.nextMorning.w * cap(Math.max(1, (min - nmin) / P.nextMorning.drop)),
      facts: { nextMin: nmin },
      text: falls ? `${who}の朝は${v}℃まで下がる${fcNext ? "見込み" : ""}。` : `${who}の最低気温は${v}℃${fcNext ? "の見込み" : ""}。`,
      rows: [falls ? { k: `${who}の朝`, v: `${v}℃まで下がる`, own: true, fc: fcNext } : { k: `${who}の最低気温`, v: `${v}℃`, own: true, fc: fcNext }],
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
function nearFlow(x: DayInput): Insight[] {
  if (!x.x1) return [];
  const isToday = x.date === x.today;
  const [week, prev, next, nextWeek] = nearAll(x.x1, x.date, x.today);
  const name = (off: number, partner: string) =>
    off === -1 ? (isToday ? "昨日" : "1日前") : off === 1 ? `${isToday ? "明日" : "1日後"}（${md(partner)}）` : `${off < 0 ? (isToday ? "先週" : "1週前") : isToday ? "来週" : "1週後"}の${weekdayOf(partner)}曜（${md(partner)}）`;
  const items = ([[prev!, -1], [week!, -7], [next!, 1], [nextWeek!, 7]] as const).map(([c, off]) => nearItem(c, off, name(off, c.q.partner), isToday));
  const out: Insight[] = [];
  const back = items.slice(0, 2).filter((i): i is NearItem => i != null);
  const ahead = items.slice(2).filter((i): i is NearItem => i != null);
  const here = isToday ? "今日" : "この日";
  // 主語：1〜T 時どうしなら「15時までの最高気温は」。日の最高どうしなら、文は「最高気温は」、見出しは「今日の最高気温は、」（前からの形）。
  const subject = (t: number | null, head: boolean) => (t != null ? `${t}時までの最高気温は${head ? "、" : ""}` : head ? `${here}の最高気温は、` : "最高気温は");
  if (back.length) out.push(nearInsight("day.flowBack", "back", back, subject));
  if (ahead.length) out.push(nearInsight("day.flowAhead", "ahead", ahead, subject));
  return out;
}

interface NearItem {
  who: string;
  /** 1〜T 時の T（無ければ null）。 */
  T: number | null;
  /** 見ている日から見た差（相手 − 見ている日ではなく、見ている日 − 相手。文の主語は見ている日）。向きが言えないときは null。 */
  d: number | null;
  /** 差の程度（下限・上限は「以上」「以下」を付ける）。 */
  kind: "fixed" | "lower" | "upper";
  /** 相手の値（見せる桁）と、短い形の数（その日 − 見ている日）。 */
  partner: number | null;
  short: string;
  fc: boolean;
  /** 文の 1 つ（後ろ向きの比べは主語を除いた形）。 */
  says: () => string;
  /** 予報どうしの比べ（明日・来週）。 */
  ahead: boolean;
  /** 短い形の差の基準（「今日」「今日の予報」「この日」）。差が出せないときは空。 */
  from: string;
}

function nearItem(c: Compared, off: Offset, who: string, isToday: boolean): NearItem | null {
  const v = nearView(c, off);
  const { T, fc } = v;
  const ahead = off > 0;
  // 何時までの値かを添える。日付の括弧があれば、その中に（括弧を二重にしない：「先週の日曜（11/22・12時まで）」）。
  const label = T == null ? who : who.endsWith("）") ? `${who.slice(0, -1)}・${T}時まで）` : `${who}（${T}時まで）`;
  const value = v.partnerValue ? f1(v.partnerValue.v) : null;
  const mi = fc ? "見込み" : "";
  const plain = (): string => (value != null ? `${who}の${T != null ? `${T}時までの` : ""}最高気温は${value}℃${fc ? "の見込み" : ""}。` : "");
  if (!v.vsSeen) {
    if (value == null) return null;
    return { who: label, T, d: null, kind: "fixed", partner: +value, short: `${value}℃`, fc, says: plain, ahead, from: "" };
  }
  // s：その日 − 見ている日（短い形、11/30 の向き）。r：見ている日 − その日（文の主語は見ている日）。
  const s = v.vsSeen.d;
  const sKind = v.vsSeen.kind;
  const r = s === 0 ? 0 : -s;
  const kind = sKind === "lower" ? "upper" : sKind === "upper" ? "lower" : "fixed";
  const mark = (k: string) => (k === "lower" ? "以上" : k === "upper" ? "以下" : "");
  const short = nearShort(v);
  const base = `${isToday ? "今日" : "この日"}${fc ? "の予報" : ""}`;
  const says = (): string => {
    if (ahead) {
      const head = `${who}の最高気温は、`;
      if (kind === "fixed" && Math.abs(r) < WORD_BOUNDS.nearSame) return `${head}${base}とほぼ同じ${mi}。`;
      // 相手 − 見ている日 で言う（明日が主語）。
      return `${head}${base}より${f1(Math.abs(s))}℃${mark(sKind)}${s > 0 ? "高い" : "低い"}${mi}。`;
    }
    if (kind === "fixed" && Math.abs(r) < WORD_BOUNDS.nearSame) return `${who}とほぼ同じ${mi}。`;
    return `${who}より${f1(Math.abs(r))}℃${mark(kind)}${r > 0 ? "高い" : "低い"}${mi}。`;
  };
  return { who: label, T, d: r, kind, partner: value == null ? null : +value, short, fc, says, ahead, from: ahead ? base : isToday ? "今日" : "この日" };
}

function nearInsight(kind: "day.flowBack" | "day.flowAhead", section: "back" | "ahead", items: NearItem[], subjectOf: (T: number | null, head: boolean) => string): Insight {
  const sayable = items.filter((i) => i.d != null);
  const score = cap(Math.max(0, ...sayable.map((i) => Math.abs(i.d!))) / P.flow.step);
  const facts = Object.fromEntries([
    ...items.flatMap((i, k) => [...(i.d != null ? [[`d${k}`, Math.abs(i.d)]] : []), ...(i.partner != null ? [[`v${k}`, i.partner]] : [])]),
    // 文に出る「12時まで」の 12（言い回しの検査が数を照らす）。
    ...(items.some((i) => i.T != null) ? [["T", items.find((i) => i.T != null)!.T!]] : []),
  ]);
  // 後ろ向き：主語（「15時までの最高気温は」）は最初の文だけ（前の文の主語を引き継ぐ）。向きの言えない相手は、相手の値の文。
  const sentence = (list: NearItem[], head: boolean) =>
    list.map((i, k) => (i.d == null || i.ahead ? i.says() : `${k === 0 || list[k - 1]!.d == null ? subjectOf(i.T, head) : ""}${i.says()}`)).join("");
  // 見出し：差のいちばん大きい相手。先との比べは近い日を先に（明日との差が「ほぼ同じ」でなければ明日。前からの決まり）。
  const first = items[0]!;
  const top = section === "ahead" && first.d != null && Math.abs(first.d) >= WORD_BOUNDS.nearSame ? first : [...items].sort((p, q) => Math.abs(q.d ?? -1) - Math.abs(p.d ?? -1))[0]!;
  return {
    kind,
    section,
    must: true,
    score,
    facts,
    text: sentence(items, false),
    head: sentence([top], true),
    // 短い形：「昨日（15時まで） 今日より 1.9℃低い」「明日（12/14） 今日の予報より 4.0℃高い」（主語はその日。符号で言わない：V09、12/18）。
    rows: items.map((i) => ({ k: i.who, v: !i.from ? i.short : i.short === "ほぼ同じ" ? `${i.from}とほぼ同じ` : i.short.startsWith("同じ") ? `${i.from}と${i.short}` : `${i.from}より ${i.short}`, fc: i.fc })),
  };
}

/**
 * 前後の日の比べの短い形（主語はその日。その日 − 見ている日の差を言葉で）：「1.9℃高い」「1.5℃以上低い」「ほぼ同じ」。差が出せないときは相手の値「17.0℃」、
 * 値も無ければ空。1 日の画面の比べの行と、ひと目の差の棒（src/ui/nearBars/NearBars.tsx）が同じ言葉を使う。
 * 符号（+・−）では言わない（表示の矛盾の審査 V09、12/18 渡辺さん「1日の画面の数を言葉に」）：比較の画面の差は「対象 − 比較」で、
 * 同じ「今日と昨日」の差が画面で逆の符号に見えた。言葉なら、どちらの日が高いかを取り違えない。
 */
export function nearShort(v: NearView): string {
  if (!v.vsSeen) return v.partnerValue ? `${f1(v.partnerValue.v)}℃` : "";
  const { d, kind } = v.vsSeen;
  if (kind === "fixed" && Math.abs(d) < WORD_BOUNDS.nearSame) return "ほぼ同じ";
  // 下限（d 以上）・上限（d 以下）で差が 0：向きは「同じか高い」「同じか低い」までしか言えない。
  if (d === 0) return kind === "lower" ? "同じか高い" : kind === "upper" ? "同じか低い" : "同じ";
  // 下限で正（d 以上高い）・上限で負（|d| 以上低い）は「以上」。向きの決まらない組（下限で負など）は nearView が vsSeen を作らない。
  return `${f1(Math.abs(d))}℃${kind === "fixed" ? "" : "以上"}${d > 0 ? "高い" : "低い"}`;
}

/**
 * ひと目の差の棒の言葉（12/18 19:59 渡辺さん「全部勧めどおり」）：1℃ 未満の差も数で言い、「ほぼ同じ」は添えるだけ（「0.9℃高い・ほぼ同じ」）。
 * 境目の 1℃（WORD_BOUNDS.nearSame）は仮の数で、言葉の境目として決めた数ではないので、棒では言い切りに使わない。差が 0 と、確定でない差は nearShort のまま。
 * 1 日の画面の文の比べの行は nearShort のまま（変えていない）。
 */
export function nearBarWord(v: NearView): string {
  const s = v.vsSeen;
  if (!s || s.kind !== "fixed" || s.d === 0 || Math.abs(s.d) >= WORD_BOUNDS.nearSame) return nearShort(v);
  return `${f1(Math.abs(s.d))}℃${s.d > 0 ? "高い" : "低い"}・ほぼ同じ`;
}
