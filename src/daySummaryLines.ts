// 1日の「まとめ」の行（2026-11-24 渡辺さん「その一日のまとめたもの。それぞれの項目を最小限にまとめて見せる」）。
//
// 帯の仲間ごとに1行。言葉が中心で、数字は上の表（まとめでは天気・最高・最低）に無いものだけ（数字は1か所）。
// 行を押すとその仲間の画面へ（src/ui/DaySummary.tsx）。値はどれも、ほかの画面と同じものから（新しく計算しない）：
//   気温：日中の肌感（表の肌感と同じ）・明日の朝の最低（表の明日と同じ値と書き方、今日だけ）
//   雨：1時間ごとの雨（0.5mm 以上の時間の数・いちばん多い時刻）と日の雨の量
//   風：主な風向（windSummary）と日中（太陽基準：昼前＋昼過ぎ＋夕方、2026-11-30）の風速の幅
//   空・光：日照の時間と日の出・日の入り（計算の値、src/data/sun.ts）
//   大気：湿度の平均と気圧の幅
//   空気：見通し（視程）の最小と PM2.5・黄砂（CAMS、11/25）
import { INSUFFICIENT, isInsufficient, MIN_HOURS, withoutInsufficient } from "../shared/availability";
import { extremePartial, hourlyExtreme } from "./chartMetrics";
import { CALM_NAME, compassAt, windDirName } from "../shared/ids/windDir";
import { windOf, windSummary } from "../shared/windDirection";
import { hoursOf } from "../shared/timeBands";
import type { WeatherRow } from "../shared/types";
import { formatNumber, roundJma } from "../shared/numbers";
import { digitsOf } from "./design/format";
import { meets, TH } from "../shared/weatherThresholds";
import { WORD_BOUNDS } from "../shared/wpe/ledger";
import type { Claim } from "../shared/claims/types";
import { claimValueParts } from "./claimWords";
import { type NextLow, nextMorningWord } from "./nextMorning";

export type SummaryGroup = "temp" | "rainwind" | "sky" | "air" | "airq";

export interface SummaryLine {
  group: SummaryGroup;
  /** 行の名前（気温・雨・風・空・光・大気）。 */
  label: string;
  text: string;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export interface SummaryInput {
  /** その日の行（表と同じ、getDay）。 */
  row: WeatherRow | null;
  /** その日の1時間ごと（今日は過ぎた時間が観測、これからが予報）。 */
  hours: WeatherRow[] | null;
  /** 日中の肌感の言葉（「肌寒い」など。無ければ null）。 */
  feelWord: string | null;
  /** 明日の朝の最低（値と、表の明日と同じ書き方の文字。今日だけ、無ければ null）。言い方は src/nextMorning.ts。 */
  nextMin: NextLow | null;
  /**
   * 日中（太陽基準：昼前＋昼過ぎ＋夕方。shared/timeBands.ts の sunDaytime、その日の 0:00 からの分）。風の行の「日中」はこの範囲
   * （2026-11-30：「日中」は太陽基準。前の 6〜18時は時計の範囲で、気温の行の「日中」と食い違っていた）。
   */
  daytime: { from: number; to: number };
  /** 日の出・日の入り（「6:45」の形）。 */
  sun: { rise: string; set: string };
  /** 過ぎた日か（言い方：「降った」「降りそう」）。 */
  past: boolean;
  /**
   * 今日だけ：アメダスのいちばん新しい10分の観測（今の気温・この1時間の雨と、その時刻）。朝の確認で、今の気温と
   * 降り始めを先に読めるように（2026-11-24 渡辺さん）。今日でなければ null。
   */
  now?: { temp: number | null; rain: number | null; at: string | null } | null;
  /**
   * 今日か（今日の雨の行を使う）。今の観測がまだ無くても今日は今日（2026-11-24 渡辺さんの共有したレビュー：観測だけ
   * 取れていないと、1日の分の言い方になっていた）。
   */
  today?: boolean;
  /** 今日だけ：今の時（0〜23、日本時間）。「このあと」の時間を決める。 */
  hourNow?: number;
  /**
   * 空気の行の PM2.5・黄砂の文（11/25「項目を分けませんか」。airSummary.ts airSummaryText、または読み込み中・取れなかった・
   * 無い）。空気質を持っていない日（2023 年より前・5日より先）は null で、見通しだけ。
   */
  air?: string | null;
  /** 1時間ごとの値の様子：読み込み中・そろった・取れなかった・無い（雨なしと言ってよいかの判断に使う）。 */
  hoursState?: "loading" | "ready" | "error" | "none";
  /**
   * その日の雨の主張（shared/claims/day.ts dayValueClaim。ひと目・日のカードと同じ）。資料不足（「]」）の日の量は、まとめの行も
   * この主張から「7.5]mm（資料不足）」と見せる（12/15 渡辺さん (a)：同じ日量は、どこでも値に「]」を添える。比べ・雨の時間には使わない）。
   */
  rainDay?: Claim | null;
}

/** 気温の行。 */
function tempLine(x: SummaryInput): string {
  // 今日は、いちばん先に今の気温を1つだけ（観測の時刻つき）。湿度・風などの今の値は項目の画面で（2026-11-24 渡辺さん）。
  const now = x.now?.temp != null ? `いま ${formatNumber(x.now.temp, 1)}℃${x.now.at ? `（${x.now.at}観測）` : ""}` : null;
  const parts = [now, x.feelWord ? `日中は${x.feelWord}` : null, x.nextMin != null ? nextMorningWord(x.now?.temp, x.nextMin, "まで") : null].filter(Boolean);
  return parts.length ? parts.join("。") : "—";
}

/** 1日の時間の数（1〜24時）。 */
/** 「雨 N mm」と量で言う線（1 時間の雨の線と同じ 0.5mm。shared/weatherThresholds.ts の正本）。 */
const LIKELY = TH.hourRainLikely.value;
const amountWord = (mm: number) => meets(TH.hourRainLikely, mm);

/** 1日分そろったとみなす時間の数（DS-09、shared/availability.ts MIN_HOURS）。 */
const DAY_HOURS = MIN_HOURS.fullDay;

/**
 * 雨の行：雨のある時間（0.5mm 以上）の数と、いちばん多い時刻、日の量。
 * 「雨なし」と言うのは、1日の時間がそろって確かめられたとき、または日の量が 0 と分かっているときだけ（2026-11-24 渡辺さん、
 * docs/thread-rules.md「ゼロ・該当なし・変化なしは…確認できた場合に」）。読み込み中・取れなかった・一部だけは、そう言う。
 */
/** 予報の日（今日より先）：1 日の行が予報。今日は観測と予報の時間を分けて言う（todayRainLine）ので入れない。 */
const isFc = (x: SummaryInput) => !x.today && !x.past && x.row?.type === "forecast";
/** 予報の日の雨の量は「見込み」（12/13 渡辺さん a：予報の日の文は見込み。段2 完了審査 B 4 章の 1、12/14 おすすめで処理）。 */
const rainText = (x: SummaryInput): string => {
  const line = rainLine(x);
  return isFc(x) ? line.replace(/(\d)mm(?!に)/, "$1mmの見込み") : line;
};

function rainLine(x: SummaryInput): string {
  if (x.today) return todayRainLine(x);
  // 過ぎた日の文は観測だけで言う（24 時の観測が届く前に残った予報の行を、その日の雨に数えない。12/16 外部の点検 B06・B15、段3 中の決まり①）。
  const hours = (x.hours ?? []).filter((r) => !x.past || r.type !== "forecast");
  // 資料不足（「]」）の時間雨量は、雨の時間にも時間の数にも入れない（DS-10、12/13 完了審査 R1-04）。
  const known = hours.filter((r) => !isInsufficient(r, "rain") && num(r.rain) != null);
  // 1 時間の雨の判定は shared/weatherThresholds.ts の正本（P4a、移すだけ）。
  const wet = known.filter((r) => meets(TH.hourRainLikely, num(r.rain) ?? 0));
  const total = num(x.row?.rain);
  const part = known.length < DAY_HOURS ? `（${known.length}時間分）` : "";
  // 資料不足の日の量（まとめの文の材料からは外してある）：日の主張の値に「]」を添えて見せる。否定・比べには使わない（DS-10、12/15 (a)）。
  const ins = insufficientAmount(x);
  if (wet.length) {
    const top = wet.reduce((a, b) => ((num(b.rain) ?? 0) > (num(a.rain) ?? 0) ? b : a));
    const amount = total != null ? `・${formatNumber(total, 1)}mm` : ins ? `・${ins}` : "";
    return `雨は${wet.length}時間${amount}${part}。多いのは${top.n - 1}時台`;
  }
  // 日の量が資料不足なら、時間の雨が 0.5mm に届かなくても「無し」とは言わない（日の量のほうが確かめられていない）。
  if (ins) return `雨 ${ins}`;
  if (!known.length) {
    if (total != null) return total >= 0.5 ? `雨 ${formatNumber(total, 1)}mm` : x.past ? pastNoRain([x.row]) : "雨の見込みはありません";
    if (isInsufficient(x.row, "rain")) return `雨の量は${INSUFFICIENT.label}`;
    return x.hoursState === "loading" ? "読み込み中…" : x.hoursState === "error" ? "雨のデータを取れませんでした" : "雨のデータがありません";
  }
  // どの 1 時間も 0.5mm に届かなくても、日の量が 0.5mm 以上なら量で言う（表は同じ日に「雨 4.8mm」。否定は日の量も見てから。
  // 12/13 完了審査 F-04：Open-Meteo の予報は 0.1mm 刻みなので、弱い雨が長く続く予報の日に起きる）。
  // 欠けた時間があっても日の量は捨てず、分かっている時間の数を添える（12/13 再審査 A-R2-01、渡辺さん J6）。
  if (total != null && amountWord(total)) return `雨 ${formatNumber(total, 1)}mm（${part ? `分かっている ${known.length}時間は、` : ""}どの1時間も${LIKELY}mmに届かない）`;
  if (part) return `分かっている ${known.length}時間は雨なし`;
  return x.past ? pastNoRain(known) : "雨の見込みはありません";
}

/** 資料不足の日の量の文字（「7.5]mm（資料不足）」）。主張が無い・資料不足でない・値が無いなら null。 */
function insufficientAmount(x: SummaryInput): string | null {
  const c = x.rainDay;
  if (!c?.marks.insufficient || !isInsufficient(x.row, "rain")) return null;
  const p = claimValueParts(c, 1);
  return p ? `${p.num}]mm（${INSUFFICIENT.label}）` : null; // 「]」は数のすぐ後（気象庁の書き方、値の言葉の正本 claimWords.ts と同じ。12/15 K4-08 (b)）
}

/**
 * 過ぎた日で 0.5mm 以上の雨が無いときの言い方（12/12 渡辺さん：「雨は降らなかった」ではない）。
 * 「降らなかった」と言えるのは、気象庁の表が「--」（現象なし、取り込みの品質 none）と書いたときだけ。
 * 「0.0」は最小の単位（0.5mm）に届かない雨を含み（数と単位の正本 N5）、アメダスはどちらも 0.0 なので、降らなかったとは言えない。
 */
function pastNoRain(rows: readonly (WeatherRow | null | undefined)[]): string {
  return rows.length && rows.every((r) => r?.quality?.rain === "none") ? "雨は降らなかった" : "0.5mm 以上の雨は無し";
}

/** 取得できた範囲だけで数えたとき（欠けた時間があるとき）に添える言葉（2026-11-24 渡辺さんの共有したレビュー）。 */
const PART = "取得できた範囲";

/** 今の時（0〜23、日本時間）：渡されなければ観測の時刻から、それも無ければ観測の済んだ時間の最後から。 */
function hourNowOf(x: SummaryInput): number {
  if (x.hourNow != null) return x.hourNow;
  const at = x.now?.at?.match(/^(\d{1,2}):/);
  if (at) return Number(at[1]);
  const done = (x.hours ?? []).filter((r) => r.type !== "forecast").map((r) => r.n);
  return done.length ? Math.max(...done) : 0;
}

/**
 * 今日の雨の行：降り始めを先に（2026-11-24 渡辺さん）。観測と予報を読み分ける：
 *   - 今降っている（この1時間の観測が 0.5mm 以上）→「雨を観測（8:50時点）」、このあとの予報を添える
 *   - まだ降っていない → このあとの1時間ごとの予報で最初に 0.5mm 以上の時刻「9時ごろから雨の見込み」
 * 量と時間は「このあと」の予報の分だと書く（1日の分と混ぜない）。そろっていないときは雨なしと言わない。
 *
 * 「このあと」は今の時台から 24時までの時間（観測の済んだ時間を除く）。その時間ごとに、予報の雨が分かるか・欠けたかを見る
 * （2026-11-24 渡辺さんの共有したレビュー）：
 *   - 最初に雨の見込みがある時間より前に欠けた時間があれば、降り始めとは言わない（「9時台に雨の見込み。降り始めは不明」）
 *   - 欠けた時間があれば、時間の数と量に「取得できた範囲」と添える
 *   - このあとの予報が1時間も分からなければ、読み込み中・取れなかった・無い を言う（「0時間分」とは言わない）
 *   - 予報がまだ届いていないのと、今日の時間が終わったのとを分ける（後者は 24時を過ぎたときだけで、今日の画面には無い）
 *
 * #551（11/29 渡辺さん OK、エージェントの意見を入れた案）：行は 1 時間ごとの予報だけで言い、雨雲レーダーは横のチップに分ける。
 *   - 「無い」と言うときは、時刻によらずいつも範囲を付ける（「24時までに雨の見込みはなし」。夜に日付をまたぐ雨を言い落とさない）
 *   - 0.5mm 未満の時間は「弱い雨」と言わない（レーダーの段の言葉と分ける。予報の 0.1〜0.4mm は当たりにくい）。
 *     雨の見込みが無いときだけ「H時台に 0.5mm 未満の雨の予報」と添える
 */
function todayRainLine(x: SummaryInput): string {
  const hours = x.hours ?? [];
  const hourNow = hourNowOf(x);
  const at = new Map(hours.map((r) => [r.n, r]));
  // このあとの時間（n は 1〜24 の「その時間の終わり」：n = 9 は 8時台）。観測の済んだ時間は除く。
  const slots: { n: number; rain: number | null }[] = [];
  for (let n = hourNow + 1; n <= DAY_HOURS; n++) {
    const r = at.get(n);
    if (r && r.type !== "forecast") continue;
    slots.push({ n, rain: r ? num(r.rain) : null });
  }
  const known = slots.filter((s) => s.rain != null);
  const missing = known.length < slots.length;
  const wet = known.filter((s) => meets(TH.hourRainLikely, s.rain ?? 0));
  // このあとの分かっている時間の全部の合計（12/13 再審査 A-R2-01）。量はいつも全部の合計で言い、0.5mm 以上の雨の時間の数は別に言う
  // （12/16 外部の点検 B05：「1時間・1.0mm」と、今日の分け方の「このあと雨 1.4mm」が同じ「このあと」で違う量を言っていた）。
  const all = known.reduce((a, s) => a + (s.rain ?? 0), 0);
  const rest = wet.length ? `このあと 合計 ${formatNumber(all, 1)}mm、${LIKELY}mm 以上の雨は ${wet.length}時間の見込み${missing ? `、${PART}` : ""}` : null;
  const raining = meets(TH.hourRainLikely, x.now?.rain ?? 0);
  const seen = raining ? `雨を観測（${x.now?.at ?? "いま"}時点）` : null;
  if (!slots.length) return seen ?? "今日の残りの時間はありません";
  if (!known.length) {
    const why =
      x.hoursState === "loading" ? "このあとの雨の予報を読み込み中…" : x.hoursState === "error" ? "このあとの雨の予報を取れませんでした" : "このあとの雨の予報データがありません";
    return [seen, why].filter(Boolean).join("。");
  }
  // どの 1 時間も 0.5mm に届かなくても、このあとの合計が 0.5mm 以上なら、合計と強さを言う（同じ画面の「このあと雨 2.4mm の予報」と
  // 食い違わない。12/13 再審査 A-R2-01、渡辺さん J5）。欠けた時間があれば、合計は分かっている時間の分なので「少なくとも」（J6 と同じ形）。
  const weak =
    // 見せる桁（0.1mm）に丸めてから線を当てる（12/13 完了審査 F-02 と同じ考え方。0.1mm 刻みの予報では、24 時間までの足し算で
    // 0.5mm の手前に誤差で落ちる組は見つからなかったので、守りのための丸め）。
    !wet.length && amountWord(roundJma(all, 1))
      ? `このあと ${missing ? "少なくとも " : ""}${formatNumber(all, 1)}mm の予報（${missing ? `分かっている ${known.length}時間は、` : ""}どの1時間も${LIKELY}mmに届かない）`
      : null;
  const light = known.find((s) => meets(TH.hourRainAny, s.rain ?? 0) && !meets(TH.hourRainLikely, s.rain ?? 0));
  // 主語（雨・予報）を言う（rd-25、12/18 渡辺さん「勧めで」：「少し降るかも」は主語が無かった。#551 の「弱い雨」と言わない決まりは守る。「◯時間分だけ分かっています（その中では雨なし）」は主語が無かった）。
  const lightNote = !wet.length && !weak && light ? `。${light.n - 1}時台に ${LIKELY}mm 未満の雨の予報` : "";
  if (raining) return [seen, rest ?? weak ?? (missing ? `このあと分かっている ${known.length}時間は雨なし` : "このあと 24時までの雨の見込みはなし")].join("。") + lightNote;
  if (wet.length) {
    const first = wet[0];
    const sure = slots.filter((s) => s.n < first.n).every((s) => s.rain != null);
    return sure ? `${first.n - 1}時ごろから雨の見込み（${rest}）` : `${first.n - 1}時台に雨の見込み。降り始めは不明（${rest}）`;
  }
  if (weak) return weak;
  if (missing) return `このあと分かっている ${known.length}時間は雨なし${lightNote}`;
  return `24時までに雨の見込みはなし${lightNote}`;
}

/** 風の行：主な風向と、日中の風速の幅。 */
function windLine(x: SummaryInput): string {
  const hours = x.hours ?? [];
  const w = hours.length ? windSummary(hours) : null;
  const dir = w && w.mode != null ? `${windDirName(w.mode)}の風` : w && w.calm && !w.n ? "風はほとんどない" : null;
  const want = hoursOf(x.daytime);
  const day = hours.filter((r) => want.includes(r.n)).map((r) => num(r.wind)).filter((v): v is number => v != null);
  // 日中（太陽基準）の時間が欠けていれば、取得できた範囲と添える（雨の行と同じ決まり、2026-11-24）。
  // 丸めた上下が同じなら 1 つの値で（「2〜2 m/s」と言わない。11/29 レビュー）
  // 有限でない数は丸めない（roundJma は投げるので、その行は出さない）。
  const r0 = (v: number) => (Number.isFinite(v) ? roundJma(v, 0) : null);
  const [lo, hi] = day.length ? [r0(Math.min(...day)), r0(Math.max(...day))] : [null, null];
  const range = lo != null && hi != null ? `日中は ${lo === hi ? lo : `${lo}〜${hi}`} m/s${day.length < want.length ? `（${PART}）` : ""}` : null;
  const parts = [dir, range].filter(Boolean);
  return parts.length ? parts.join("、") : "—";
}

/** 空・光の行：日照の時間と、日の出・日の入り。 */
function skyLine(x: SummaryInput): string {
  const sun = num(x.row?.sun);
  // 言葉の境目は見せている数（0.1 時間の桁に丸めた値）で決める（12/9 統計の相談、12/13 完了審査 F-02：予報の日照は秒÷3600 で
  // 0.96 時間などになり、丸める前で比べると表の「1.0」と文の「ほとんどなし」が食い違う）。
  // 予報の日の日照は「見込み」（12/13 渡辺さん a。段2 完了審査 B 4 章の 1）。日の出・日の入りは計算の値なので付けない。
  const fc = isFc(x) ? "の見込み" : "";
  const light = sun == null ? (isInsufficient(x.row, "sun") ? `日照は${INSUFFICIENT.label}` : null) : roundJma(sun, 1) < WORD_BOUNDS.sunLittle ? (fc ? "日差しはほとんどない見込み" : "日差しはほとんどなし") : `日照 ${formatNumber(sun, 1)}時間${fc}`;
  return [light, `日の出 ${x.sun.rise}・日の入り ${x.sun.set}`].filter(Boolean).join("。");
}

/** 大気の行：湿度の平均と、気圧の幅（11/25 から見通しは空気の行）。 */
function airLine(x: SummaryInput): string {
  const hum = num(x.row?.humidity);
  const pLo = hourlyExtreme(x.hours, "pressure", "min");
  const pHi = hourlyExtreme(x.hours, "pressure", "max");
  // 「取得できた範囲」は極値と同じ数え方で（extremePartial。12/13 完了審査 R1-04）。
  const pPart = extremePartial(x.hours, "pressure");
  const hp = (v: number) => formatNumber(v, digitsOf("hPa"));
  const parts = [hum != null ? `湿度 平均 ${formatNumber(hum, digitsOf("%"))}%` : isInsufficient(x.row, "humidity") ? `湿度は${INSUFFICIENT.label}` : null, pLo != null && pHi != null ? `気圧 ${hp(pLo) === hp(pHi) ? hp(pLo) : `${hp(pLo)}〜${hp(pHi)}`} hPa${pPart ? `（${PART}）` : ""}` : null].filter(Boolean);
  return parts.length ? parts.join("・") : "—";
}

/**
 * 空気の行（11/25 渡辺さん「項目を分けませんか」）：見通しの最小と、PM2.5・黄砂（CAMS、airSummary.ts の1文、または
 * 読み込み中・取れなかった・無い）。空気の質を持っていない日は見通しだけ。
 */
function airqLine(x: SummaryInput): string {
  const vis = hourlyExtreme(x.hours, "visibility", "min");
  // 最小は欠けた時間にあったかもしれないので、そろっていなければ取得できた範囲と添える。数え方は極値と同じ（extremePartial：
  // 資料不足・予報の時間は数えない。目視の時代は 3 時間ごとがそろいなので付けない。12/13 完了審査 R1-04）。
  const parts = [vis != null ? `見通しの最小 ${formatNumber(vis, 1)}km${extremePartial(x.hours, "visibility") ? `（${PART}）` : ""}` : null, x.air ?? null].filter(Boolean);
  return parts.length ? parts.join("。") : "—";
}

/** まとめの6行（気温・雨・風・空・光・大気・空気）。雨と風は帯では同じ仲間（雨・風）。 */
export function summaryLines(input: SummaryInput): SummaryLine[] {
  // 資料不足の値（気象庁の表の「]」）は、まとめの文に入れない（DS-10、全体レビュー D-02）。品質の印は残るので、行は「資料不足」と言える。
  const x = { ...input, row: withoutInsufficient(input.row) };
  return [
    { group: "temp", label: "気温", text: tempLine(x) },
    { group: "rainwind", label: "雨", text: rainText(x) },
    { group: "rainwind", label: "風", text: windLine(x) },
    { group: "sky", label: "空・光", text: skyLine(x) },
    // まとめの欄の名前は具体的に（#569、11/30 渡辺さん）。下の帯の名前（大気・空気）は、ボタンが狭いのでそのまま。
    { group: "air", label: "湿度・気圧", text: airLine(x) },
    { group: "airq", label: "黄砂・PM2.5・視程", text: airqLine(x) },
  ];
}

/**
 * いまの値（今日、項目の画面の上、2026-11-24 渡辺さん「今の気温や湿度は個別の項目別として切り出す」）：アメダスのいちばん
 * 新しい10分の観測から、その仲間の項目だけ。無い値は出さない（日射はアメダスに無い）。
 */
const NOW_ITEMS: Record<string, { key: string; label: string; unit: string; digits: number; tone: string }[]> = {
  temp: [{ key: "temp", label: "気温", unit: "℃", digits: 1, tone: "temp" }],
  sky: [{ key: "sun", label: "日照（この1時間）", unit: "h", digits: 1, tone: "sun" }],
  rainwind: [
    { key: "rain", label: "降水（この1時間）", unit: "mm", digits: 1, tone: "rain" },
    { key: "wind", label: "風速", unit: "m/s", digits: 1, tone: "wind" },
  ],
  air: [
    { key: "humidity", label: "湿度", unit: "%", digits: 0, tone: "humidity" },
    { key: "pressure", label: "気圧", unit: "hPa", digits: 1, tone: "pressure" },
  ],
  airq: [{ key: "visibility", label: "視程", unit: "km", digits: 1, tone: "visibility" }],
};
// 今日のページの上の「いま」の 1 行（12/20 渡辺さん「上に『いま』の1行を置く」）：仲間ごとの欄と同じ項目の決まりから、気温・湿度・風速・この1時間の降水。
NOW_ITEMS.today = [NOW_ITEMS.temp[0], NOW_ITEMS.air[0], NOW_ITEMS.rainwind[1], { ...NOW_ITEMS.rainwind[0], label: "降水・1時間" }];

export function nowValues(latest: WeatherRow, group: string) {
  const w = windOf(latest);
  const items = (NOW_ITEMS[group] ?? [])
    .map((x) => {
      const v = num(latest[x.key]);
      return { ...x, v, text: v == null ? "" : formatNumber(v, x.digits), note: x.key === "wind" && w != null ? (w === "calm" ? CALM_NAME : compassAt(w)) : "" };
    })
    .filter((x) => x.v != null);
  return { at: typeof latest.observedAt === "string" ? latest.observedAt : null, items };
}
