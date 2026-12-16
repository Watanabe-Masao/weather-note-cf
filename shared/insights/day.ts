// 1日の候補：その日のこと（雨・日照・風・寒暖差）と、前後との比べ（昨日・先週／明日・来週。今日以外の日は 1日前・1週前／1日後・1週後、#569 の言葉）。
import { closingPending } from "../claims/day";
import { restAhead } from "../restTemp";
import { weekdayOf } from "../holidays";
import { STORM, stormLevel } from "../storm";
import { P } from "./params";
import type { DayInput, Insight } from "./types";
import { cap, diff, f1, md, n, s1, shown, signed, versus } from "./words";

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
  const isToday = x.date === x.today;
  const here = isToday ? "今日" : "この日";
  const fc = row.type === "forecast";
  // 今日の最高が、予報を超えた観測に替えた「今日ここまでの最高」なら（src/data/observed.ts、日の主張の soFar と同じ決まり）、
  // 差は観測から出た事実なので、いつも「今日ここまでの最高気温は」を主語にし、「見込み」を付けない（12/15 21:16 渡辺さんの決定 ①。
  // 前は、ほぼ同じ・低いと言う文に「見込み」を付けていて、一日の差を予想したように読めた）。1 日の最高はそれ以上なので、
  // ほぼ同じ・低いと言う文は、このあと上がれば変わる。添える言葉は、このあとの予報で決める（比較のグラフの todayLead と同じ決め方、
  // shared/restTemp.ts restAhead。12/17 渡辺さん「おすすめで」）：越えうるなら「（まだ上がりそう）」、予報の無い時間が残るなら
  // 「（このあと変わることがある）」、越えない夜は何も添えない。
  const soFar = fc && row.observed != null && typeof row.observed === "object" && (row.observed as { max?: unknown }).max != null;
  const fcOf = (_d: number) => fc && !soFar;
  const still = soFar ? restAhead("max", max, x.rest, 1) : null;
  const may = (d: number) => (still && d < P.flow.same ? `（${still}）` : "");
  const subject = (_d: number) => (soFar ? "今日ここまでの最高気温" : `${here}の最高気温`);

  // 短い形は、どの行も「その日の最高気温」と「今日（この日）との差」にそろえる（11/30：昨日は 今日−昨日、明日は 明日−今日 と、
  // 比べる向きが途中で変わっていた）。文（text）は今までどおり、今日を主語にして言う。
  const back: [string, number, NonNullable<DayInput["prev"]>, number][] = [];
  const pmax = n(x.prev?.max);
  const wmax = n(x.prevWeek?.max);
  // 前の日の最高が締めの前の速報（下限）なら、差を言わない（確定の差に見せない。12/16 外部の点検 S2）。
  if (x.prev && pmax != null && !closingPending(x.prev, "max")) back.push([isToday ? "昨日" : "1日前", diff(max, pmax), x.prev, pmax]);
  if (x.prevWeek && wmax != null) back.push([`${isToday ? "先週" : "1週前"}の${weekdayOf(x.prevWeek.date)}曜（${md(x.prevWeek.date)}）`, diff(max, wmax), x.prevWeek, wmax]);
  // 比べの基準（12/15 意味の鍵の再審査 2 回目 K3-05、渡辺さんの方針「今日の途中なら、比べの文にも『今日ここまで』を引き継ぐ」）：
  // 今日の最高が今日ここまでの観測なら、明日・来週との差も、昨日・先週との差も、今日ここまでの最高との差。「今日より」と言うと、
  // このあと今日が上がったときに向きが逆になりうる（今日ここまで 20℃・明日 24℃ で「今日より 4.0℃高い」→ 今日が 25℃なら低い）。
  const base = soFar ? "今日ここまでの最高" : here;
  const baseRow = soFar ? "今日ここまで" : here;
  const versusHere = (d: number) => `${baseRow}より ${signed(d, P.flow.same)}`.replace("より ほぼ同じ", "とほぼ同じ");
  if (back.length)
    out.push({
      kind: "day.flowBack", section: "back", must: true,
      score: cap(Math.max(...back.map(([, d]) => Math.abs(d))) / P.flow.step),
      facts: Object.fromEntries(back.flatMap(([, d, , v], i) => [[`d${i}`, Math.abs(d)], [`v${i}`, v]])),
      // 1文に判断は1つ（11/30 渡辺さん）：相手ごとに文を分ける。どれもほぼ同じなら「昨日も先週の火曜もほぼ同じ」と1文で。
      text: back.every(([, d]) => Math.abs(d) < P.flow.same)
        ? `${subject(0)}は、${back.map(([who]) => who).join("も")}${back.length > 1 ? "も" : "と"}ほぼ同じ${fcOf(0) ? "見込み" : may(0)}。`
        : back
            .map(([who, d], i) => {
              // 文ごとの主語（12/15 本文の試験 #1088、K2-10 の決まりを文ごとに）：主語を省いた文は前の文の主語を引き継いで読まれる。
              // 決定 ① で、どの文も同じ範囲（今日ここまで、または 1 日の最高）になったので、主語は最初の文だけに言い、あとは引き継ぐ。
              const subj = (_x: number) => (soFar ? "今日ここまでの最高気温は" : "最高気温は");
              return `${i === 0 ? subj(d) : ""}${versus(who, d, true, P.flow.same)}${fcOf(d) ? "見込み" : may(d)}。`;
            })
            .join(""),
      head: ((b) => `${subject(b[1])}は、${versus(b[0], b[1], true, P.flow.same)}${fcOf(b[1]) ? "見込み" : may(b[1])}。`)([...back].sort((p, q) => Math.abs(q[1]) - Math.abs(p[1]))[0]),
      rows: back.map(([who, d, r, v]) => ({ k: who, v: `${f1(v)}℃`, d: versusHere(-d), fc: r.type === "forecast" })),
    });

  const ahead: [string, NonNullable<DayInput["next"]>, number][] = [];
  const v1 = n(x.next?.max);
  const v7 = n(x.nextWeek?.max);
  if (x.next && v1 != null) ahead.push([`${isToday ? "明日" : "1日後"}（${md(x.next.date)}）`, x.next, v1]);
  if (x.nextWeek && v7 != null) ahead.push([`${isToday ? "来週" : "1週後"}の${weekdayOf(x.nextWeek.date)}曜（${md(x.nextWeek.date)}）`, x.nextWeek, v7]);
  if (ahead.length)
    out.push({
      kind: "day.flowAhead", section: "ahead", must: true,
      score: cap(Math.max(...ahead.map(([, , v]) => Math.abs(diff(v, max)))) / P.flow.step),
      facts: Object.fromEntries(ahead.flatMap(([, , v], i) => [[`v${i}`, v], [`d${i}`, Math.abs(diff(v, max))]])),
      // 1文に判断は1つ：「明日の最高気温は24℃。今日より4℃高い見込み。」
      text: ahead.map(([who, r, v]) => `${who}の最高気温は${shown(r, v)}℃。${versus(base, diff(v, max), true, P.flow.same)}${r.type === "forecast" ? "見込み" : ""}。`).join(""),
      head: ((a) => `${a[0]}の最高気温は、${versus(base, diff(a[2], max), true, P.flow.same)}${a[1].type === "forecast" ? "見込み" : ""}。`)(
        // 見出しは近い日を先に：明日との差があれば明日。ほぼ同じなら、差のいちばん大きい相手（来週）。
        ahead.find(([, , v]) => Math.abs(diff(v, max)) >= P.flow.same) === ahead[0] ? ahead[0] : [...ahead].sort((p, q) => Math.abs(diff(q[2], max)) - Math.abs(diff(p[2], max)))[0],
      ),
      rows: ahead.map(([who, r, v]) => ({ k: who, v: `${f1(v)}℃`, d: versusHere(diff(v, max)), fc: r.type === "forecast" })),
    });

  // 次の日の朝の冷え込み（今日と先の日だけ）。
  const min = n(row.min);
  const nmin = n(x.next?.min);
  if (x.date >= x.today && x.next && min != null && nmin != null && (diff(min, nmin) >= P.nextMorning.drop || s1(nmin) <= P.nextMorning.cold))
    out.push({
      kind: "day.nextMorning", section: "ahead",
      score: P.nextMorning.w * cap(Math.max(1, (min - nmin) / P.nextMorning.drop)),
      facts: { nextMin: nmin },
      text: `${isToday ? "明日" : "1日後"}の朝は${shown(x.next, nmin)}℃まで下がる${x.next.type === "forecast" ? "見込み" : ""}。`,
      rows: [{ k: `${isToday ? "明日" : "1日後"}の朝`, v: `${shown(x.next, nmin)}℃まで下がる`, own: true, fc: x.next.type === "forecast" }],
    });
  return out;
}
