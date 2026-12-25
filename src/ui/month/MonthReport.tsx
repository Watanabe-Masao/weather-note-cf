// 月の概要の「まとめ」の下のレポート：旬の表と、気温・雨と日差し・目立った日・台風の日・日の出入りの文。
import { Fragment } from "react";
import type { WeatherStore } from "../../data/store";
import type { SunBandId } from "../../../shared/timeBands";
import { type MonthStats, pairsOf, shownOf, statsOf } from "../../monthStats";
import { nearestOf, nearestText, strongestZone, type TyphoonDay, zoneLevelOf, zoneName } from "../../../shared/typhoon";
import { type TyphoonRecord, unknownStretches, usesTelegrams } from "../../../shared/typhoonRecent";
import type { WeatherRow } from "../../../shared/types";
import { isInsufficient } from "../../../shared/availability";
import { num } from "../../design/format";
import { cmpOf } from "../../monthWire";
import { formatNumber } from "../../../shared/numbers";
import { dayRangeOf } from "../../../shared/claims/dayRange";
import { meets, TH } from "../../../shared/weatherThresholds";
import type { DayState } from "../../../shared/wpe/publicPeriod";
import { longestRun } from "../../../shared/longestRun";
import { addDays } from "../../../shared/dates";
import { stormDayOf, stormDays } from "../../../shared/storm";
import { sameWeekdayBack } from "../../../shared/prevYear";
import { dayEdges } from "../../../shared/dayParts";
import { hLong, hm } from "./MonthDayCard";
import { pairCell } from "./MonthTile";
import { DATA } from "../../design/tokens";

// ---- 月のレポート（まとめ） ---------------------------------------------------------------------------
/** 旬の表の列（項目・桁・色）。 */
const THIRD_COLS = [["max", 1, "hot"], ["min", 1, "cold"], ["rain", 0, "rain"], ["sun", 0, "sun"]] as const;
const THIRDS: [string, number, number][] = [
  ["上旬", 1, 10],
  ["中旬", 11, 20],
  ["下旬", 21, 31],
];

/**
 * The month as a report: the thirds of the month (上旬・中旬・下旬) beside 前年同曜日, then a few lines per
 * topic (気温, 雨と日差し, 目立った日, 日の出・日の入り). 曜日 and 肌感 have their own pages.
 */
export function MonthReport({
  store,
  station,
  days,
  daysB,
  parts,
  mo,
  moB,
  picked,
  standouts,
  typhoons,
  typhoonsB,
  typhoonKnown,
}: {
  store: WeatherStore | null;
  station: string;
  days: string[];
  /** 比べる日（前年同曜日、days と同じ数・同じ順。旬の組は日付で引く：M-02）。 */
  daysB: string[];
  parts: ReadonlySet<SunBandId> | null;
  /** 上の表と同じ集計（親の statsOf の答え。12/21 CNT-R10：ここで数え直さない）。行・日数・日ごとの成立はここから。 */
  mo: MonthStats;
  moB: MonthStats;
  picked: boolean;
  standouts: string[];
  /** 台風の日 of the month and of 前年同曜日, by date. */
  typhoons: Map<string, TyphoonDay>;
  typhoonsB: Map<string, TyphoonDay>;
  /** Whether the best track could be read, and what is known (null while reading). */
  typhoonKnown: { none: boolean; record: TyphoonRecord | null } | null;
}) {
  const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
  // 観測の行だけ（statsOf の observed、CNT-R02）。資料不足の値も外す（DS-10。statsOf と同じ：P5b、意味修正）。
  const [rows, rowsB] = [mo.observed, moB.observed];
  const val = (r: WeatherRow | null, k: string) => (isInsufficient(r, k) ? null : num(r?.[k]));
  // 旬の値と前年同曜日との差（M-02、P5b の続き）：月の表と同じ入口を通す。値は statsOf（欠けた日があれば「少なくとも」、
  // 読み込み中は「—」）、差は pairsOf（前年同曜日の日を日付で組にし、両側に値のある日どうし。欠けた組があれば「N日で」）。
  const thirds = THIRDS.map(([name, lo, hi]) => {
    const idx = days.flatMap((d, i) => (+d.slice(8) >= lo && +d.slice(8) <= hi ? [i] : []));
    const tDays = idx.map((i) => days[i]);
    const tDaysB = idx.map((i) => daysB[i]);
    const st = statsOf(store, station, tDays, parts);
    const pr = pairsOf(store, station, tDays, tDaysB, parts);
    // 文（いちばん雨の多かった旬）が使う合計：そろったときだけ（下限・読み込み中は使わない）。
    return { name, n: tDays.length, st, pr, rain: tDays.length ? cmpOf(st, "rain") : null };
  });
  const f0 = (v: number | null) => (v == null ? "—" : formatNumber(v, 0));

  // 気温：上旬から下旬への向きの文（「下がった」「大きな変化はなかった」）は言わない（12/9 渡辺さん、統計の相談）。
  // 1℃ は 10 日の平均の偶然の揺れの中の見込みで、季節の進みで予想される変化。「変化はなかった」は差が無い証拠のように読める。
  // 旬の値は上の表の数で見せる。ここ5年の同じ時期の変わり方（物差し）を数えたら、それと並べる形で戻す。
  // 夏日・晴れの日は月の数と同じ入口（台帳の意味）で数える（12/20：前はここで自前に数えていて、月のタイルと 2 つの数え方があった）。
  const counted = (s: MonthStats, k: "hot25" | "sunnyDays") => !s.loading && !s.q[k]?.lower;
  const nDays = (s: MonthStats, k: "hot25" | "sunnyDays") => (counted(s, k) ? `${s[k]}日` : s[k] ? `少なくとも ${s[k]}日` : "—");
  const cPrev = (k: "hot25" | "sunnyDays", lead: string, tail = "") => (counted(moB, k) ? `${lead}${moB[k]}日${tail}` : "");
  const spread = rows.map((r, i) => ({ d: days[i], v: dayRangeOf(val(r, "max"), val(r, "min")) })).filter((x) => x.v != null) as { d: string; v: number }[];
  const bigSpread = spread.filter((x) => meets(TH.wideRangeDay, x.v)).length;
  // 欠けた日（最高か最低が無い・資料不足）があれば「少なくとも」（P5c-1 と同じ。12/12 意味修正）。
  const spreadWhole = spread.length === days.length;

  // 雨と日差し: the longest wet and sunny runs, the wettest third.
  // 続いた日数と「雨の日はなかった」は、日数と同じ日ごとの成立・不成立・不明から（12/21 外部レビュー CNT-R02：前は予報の行も
  // 判定して、日数は「少なくとも 1日」なのに「3日続いた」と言えた）。不明の日（予報の行・欠け・資料不足）は続きを切り、最長は下限。
  const statesOf = (k: "rainDays" | "sunnyDays"): DayState[] => mo.states[k] ?? days.map((t) => ({ t, state: null })); // 答えが無ければ全部不明
  const wet = longestRun(statesOf("rainDays"));
  const sunny = longestRun(statesOf("sunnyDays"));
  const rainKnown = statesOf("rainDays").filter((x) => x.state !== null).length;
  // 時間帯で絞ったときは 1 日全体の用語を使わず、線で言う（CNT-R03、表の countName と同じ）。
  const banded = parts != null;
  const rainSubj = banded ? `選んだ時間帯に${TH.rainDay.value}mm以上の雨があった日` : `雨（${TH.rainDay.value}mm以上）`;
  const rainWord = banded ? rainSubj : `雨（${TH.rainDay.value}mm以上）の日`;
  const hotSubj = banded ? `選んだ時間帯に${TH.summerDay.value}℃以上になった日は` : `夏日（${TH.summerDay.value}℃以上）は`;
  const sunSubj = banded ? `選んだ時間帯の日照が${TH.sunnyDay.value}時間以上の日は` : `日照 ${TH.sunnyDay.value}時間以上の晴れの日は`;
  const spreadSubj = banded ? `選んだ時間帯の寒暖差が ${TH.wideRangeDay.value}℃以上の日が` : `寒暖差 ${TH.wideRangeDay.value}℃以上の日が`;
  // いちばん雨の多かった旬（統計の相談 12/9）：3 つの旬が全部終わった月だけ（途中の旬・選んだ日は比べの相手にならない）。
  // 旬は気象庁の取り決めの区切りで、合計どうしで比べる。日数の違う旬（下旬 8〜11 日）は日数を添える。
  const last = days.at(-1);
  const monthDone = !picked && last != null && addDays(last, 1).slice(5, 7) !== last.slice(5, 7) && days.length === +last.slice(8);
  const byRain = [...thirds].sort((x, y) => (y.rain ?? 0) - (x.rain ?? 0));
  // 見せる桁（mm の整数）で 2 つ目と同じなら「いちばん」と言わない（12/12 意味修正：同じ量の旬から 1 つを選ばない）。
  const wettest = monthDone && thirds.every((t) => t.rain != null) && f0(byRain[0].rain) !== f0(byRain[1].rain) ? byRain[0] : null;
  const thirdDays = (name: string) => THIRDS.filter(([n]) => n === name).map(([, lo, hi]) => days.filter((d) => +d.slice(8) >= lo && +d.slice(8) <= hi).length)[0] ?? 0;

  // 強風・暴風 (shared/storm.ts, the marks on the table): the days that reached them.
  // 品質を見た 3 値（shared/storm.ts の stormDays、12/13 完了審査 R1-01・02）：資料不足の値で成立させない。判定できない日
  // （成立せず、片方でも値が無い・資料不足）が残れば日数は下限（M-01、DS-10 の 3：0 日・否定はそろったときだけ）。
  const [stA, stB] = [stormDays(rows), stormDays(rowsB)];
  const storms = stA.n;
  const stormsB = stB.n;
  // 台風の日数（tyStorm）は下で決まるので、文は呼んだときに作る。
  const stormLine = () => {
    const [wa, wb] = [stA.whole, stB.whole];
    if (!storms && !(stormsB && wb)) return "";
    const a = wa ? `${storms}日` : storms ? `少なくとも ${storms}日` : "取れた日の中では無し";
    return `強風・暴風（風の目安）の日は ${a}${storms && tyStorm ? `（うち台風 ${tyStorm}日）` : ""}${wb ? `、前年同曜日は ${stormsB}日` : ""}。`;
  };

  // 台風: each typhoon of the (chosen) days — its days inside the 強風域 / 暴風域, or only near (within
  // 500 km), the nearest it came and its pressure then — and how many 強風・暴風 days were its.
  const byStorm = (m: Map<string, TyphoonDay>, ds: string[]) => {
    const by = new Map<string, TyphoonDay[]>();
    for (const d of ds) {
      const t = m.get(d);
      if (t) by.set(t.storm.id, [...(by.get(t.storm.id) ?? []), t]);
    }
    return [...by.values()];
  };
  const span = (ts: TyphoonDay[]) => (ts.length > 1 ? `${md(ts[0].date)}〜${md(ts[ts.length - 1].date)}` : md(ts[0].date));
  // 域のいちばん強い段・いちばん近づいたとき・その文は shared/typhoon.ts の正本で（P3、移すだけ）。
  const areaOf = (ts: TyphoonDay[]) => zoneName(strongestZone(ts.map(zoneLevelOf)));
  const tyLine = (ts: TyphoonDay[]) => {
    const inside = ts.filter((t) => t.gale);
    const near = nearestOf(ts, (t) => t.nearestKm)!;
    const area = areaOf(ts);
    return `台風${ts[0].storm.number}号：${span(inside.length ? inside : ts)} ${area ? `${area}に入った` : "近づいた（域の外）"}（${nearestText(near.nearestKm, near.pressure)}）。`;
  };
  const tys = byStorm(typhoons, days);
  const tysB = byStorm(typhoonsB, days.map((d) => sameWeekdayBack(d)));
  const tyStorm = rows.filter((r, i) => ["strong", "storm"].includes(String(stormDayOf(r))) && typhoons.get(days[i])?.gale).length;
  // Not read, or days no source reaches yet (up to the last day with a record): say so, not "no typhoon".
  // 台風の記録が届いたかは観測か予報かに依らない：元の行で（12/22 CNT-R13）。
  const recorded = days.filter((_, i) => mo.rows[i]);
  const gaps = typhoonKnown?.record && recorded.length ? unknownStretches(typhoonKnown.record, recorded[0], recorded[recorded.length - 1]) : [];
  const tyUnknown = typhoonKnown?.none
    ? "台風の進路データが読めないため、台風の日は出せません。"
    : gaps.length
      ? `${gaps.map((g) => (g.from === g.to ? md(g.from) : `${md(g.from)}〜${md(g.to)}`)).join("・")}の台風は、まだ記録に入っていません。`
      : "";
  const xmlRange = typhoonKnown?.record?.ranges.find((x) => x.source === "xml");
  const tySource =
    typhoonKnown?.record && recorded.length && xmlRange && usesTelegrams(typhoonKnown.record, recorded[0], recorded[recorded.length - 1])
      ? `出典：気象庁（ベストトラック、${md(xmlRange.from)}からは当時の発表＝防災情報XML）。強風域・暴風域に入ったかは Weather Note の判定。`
      : "出典：気象庁（ベストトラック）。強風域・暴風域に入ったかは Weather Note の判定。";
  const tyLines =
    tys.length || tysB.length
      ? [
          ...tys.map(tyLine),
          tysB.length ? `前年同曜日は ${tysB.map((ts) => `台風${ts[0].storm.number}号（${areaOf(ts) ?? "近づいただけ"}）`).join("・")}。` : "前年同曜日は台風なし。",
          tyUnknown,
          tySource,
        ]
      : tyUnknown
        ? [tyUnknown]
        : [];

  // 日の出・日の入り: from the first day to the last, and how far the light moved (worked out, not recorded).
  const edges = days.map((d) => dayEdges(d, station));
  const sunLines: string[] = [];
  if (edges.length) {
    const e0 = edges[0];
    const e1 = edges[edges.length - 1];
    const len = (e: { rise: number; set: number }) => e.set - e.rise;
    const dl = Math.round(len(e1) - len(e0));
    const first = md(days[0]);
    const lastD = md(days[days.length - 1]);
    if (edges.length > 1) {
      sunLines.push(`日の出は ${hm(e0.rise)}（${first}）→ ${hm(e1.rise)}（${lastD}）、日の入りは ${hm(e0.set)} → ${hm(e1.set)}。`);
      sunLines.push(`日の長さは ${hLong(len(e0))} → ${hLong(len(e1))}（${dl >= 0 ? "+" : "−"}${Math.abs(dl)}分）。`);
    } else sunLines.push(`日の出 ${hm(e0.rise)}、日の入り ${hm(e0.set)}、日の長さ ${hLong(len(e0))}（${first}）。`);
    sunLines.push("日の出入りは日付と場所からの計算値（記録ではない）。");
  }

  const allLines: [string, string[]][] = [
    [
      "気温",
      [
        `${hotSubj} ${nDays(mo, "hot25")}${cPrev("hot25", "、前年同曜日は ")}。`,
        bigSpread ? `${spreadSubj} ${spreadWhole ? "" : "少なくとも "}${bigSpread}日。` : "",
      ],
    ],
    [
      "雨と日差し",
      [
        // 雨の文（M-01、DS-10 の 3）：「雨の日はなかった」と、いちばん多かった旬は、雨の値が全部の日にそろったときだけ。
        // 欠けがあれば、続いた日数は「少なくとも」、雨の日が見つからなければ「取れた N 日の中では」と範囲を言う。読めた日が無ければ言わない。
        // 晴れの続いた日数も同じ（日照の欠けた日が晴れなら、もっと続いていたかもしれない。12/13 完了審査 R1-03・F-01、渡辺さん J3）。
        wet.exact && rainKnown > 0
          ? wet.n
            ? `${rainSubj}がいちばん続いたのは ${wet.n}日（${md(wet.from)}${wet.n > 1 ? `〜${md(wet.to)}` : ""}）。${wettest ? `雨がいちばん多かったのは${wettest.name}（${thirdDays(wettest.name) === 10 ? "" : `${thirdDays(wettest.name)}日で `}${f0(wettest.rain)}mm）。` : ""}`
            : banded ? `${rainSubj}はなかった。` : "雨の日はなかった。"
          : wet.n
            ? `${rainSubj}がいちばん続いたのは 少なくとも ${wet.n}日（${md(wet.from)}${wet.n > 1 ? `〜${md(wet.to)}` : ""}）。`
            : rainKnown
              ? `取れた ${rainKnown}日の中では、${rainWord}はなかった。`
              : "",
        `${sunSubj} ${nDays(mo, "sunnyDays")}${cPrev("sunnyDays", "（前年同曜日 ", "）")}${sunny.n > 1 ? `、いちばん続いたのは ${sunny.exact ? "" : "少なくとも "}${sunny.n}日（${md(sunny.from)}〜${md(sunny.to)}）` : ""}。`,
      ],
    ],
    ["目立った日", [...standouts, stormLine()]],
    ["台風", tyLines],
    [
      "日の出・日の入り",
      sunLines,
    ],
  ];
  // 読み込み中の日（当月・前年同曜日）が残る間は、日数・続いた日数・目立った日の文を出さない（状態 S7、12/13 完了審査 F-03、渡辺さん J2 (a)：
  // 「取れた 12日の中で」は取れなかった日があると読め、数もあとで動く。旬の表は statsOf が「—」にする）。台風と日の出入りは日の行に依らない。
  const loadingDays = [...days, ...daysB].some((d) => store?.getDay(station, d).state === "empty" || (parts != null && store?.getDay(station, d).row != null && store.hoursComing(station, d)));
  const lines: [string, string[]][] = loadingDays
    ? [["数と目立った日", ["読み込み中の日があるので、日数・続いた日数・目立った日は、そろってから出します。"]], ...allLines.filter(([h]) => h === "台風" || h === "日の出・日の入り")]
    : allLines;
  return (
    <div className="ds-hours month-report">
      <div className="month-thirds" role="table" aria-label="上旬・中旬・下旬（前年同曜日との差）">
        <span />
        <small>最高 ℃</small>
        <small>最低 ℃</small>
        <small>雨 mm</small>
        <small>日照 h</small>
        {thirds.map((t) => (
          <Fragment key={t.name}>
            <b>{t.name}</b>
            {THIRD_COLS.map(([k, digits, tone]) => {
              const shown = shownOf(t.st, k, digits); // 日の無い旬（選んだ日）も statsOf が null を返し「—」
              const lower = shown.startsWith("少なくとも ");
              const cell = pairCell(t.pr[k], digits);
              return (
                <span key={k}>
                  {lower && <small className="month-thirds-lower">少なくとも</small>}
                  <i style={{ color: DATA[tone] }}>{lower ? shown.slice("少なくとも ".length) : shown}</i>
                  <em>{cell.diff}</em>
                  {cell.diffNote && <em>{cell.diffNote}</em>}
                </span>
              );
            })}
          </Fragment>
        ))}
      </div>
      {lines.filter(([, ls]) => ls.some(Boolean)).map(([head, ls]) => (
        <div key={head} className="month-report-part">
          <b>{head}</b>
          <p>
            {ls.filter(Boolean).map((l) => (
              <span key={l}>{l}</span>
            ))}
          </p>
        </div>
      ))}
      {picked && <p className="month-report-note">選んだ日だけのレポート（前年同曜日も同じ曜日の日だけ）。続いた日数は日付が続く範囲で数える。</p>}
    </div>
  );
}
