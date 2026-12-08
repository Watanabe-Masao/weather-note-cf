// 空気の質の内訳（2026-11-25 渡辺さん「内訳の詳細画面」→ 空気の質の全項目 →「何が何やら」→ ヒートマップ、色はふだんと比べて）。
//
// 縦に項目、横に 0〜23時。マスの色は、その項目の「ふだん」（その地点の手前30日の1時間値、shared/airUsual.ts）と比べた
// 多さの5段（Weather Note の集計）。数字は時刻を選んで下の表で読む。基準（環境省）と用語は畳んだ欄に分ける。
//
// 決まり（design-system 4.0a、thread-rules）：
// - 誰の値か（CAMS のモデルの値・予測、そらまめくんの実測の速報値）と、Weather Note の集計（ふだんとの比べ）、基準（環境省）を分けて書く。
// - 環境基準は決まった集計（日平均・1時間値・8時間値）とだけ比べる。1時間ごとのマスの色は基準とは関係しない。
// - 日平均の基準は、24時間そろった日だけ内側・外側を言う。1時間値の基準は、取得できた時間についてだけ言う。
// - 光化学オキシダントの環境基準は 8時間値（オゾンとして 0.07 ppm 以下、2025年の改正）なので、1時間値とは比べない。
// - PM10・黄砂・AOD には日本の基準が無い：多い・少ないは「ふだんと比べて」だけで言う。
// 出典：環境省「大気汚染に係る環境基準」（https://www.env.go.jp/kijun/taiki.html）、「微小粒子状物質による大気の汚染に係る環境基準」。
import { AIR_DAY_HOURS, airDayStats } from "../shared/airDay";
import { AIR_STANDARDS as S } from "../shared/airStandards";
import type { AirHour, MeasuredHour } from "../shared/airQuality";
import type { UsualItem } from "../shared/airUsual";
import type { WeatherRow } from "../shared/types";
import { formatNumber, roundJma } from "../shared/numbers";
import { overShown } from "./airSummary";

const DAY = 24;
const finite = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

export interface HeatRow {
  /** usual の項目名と同じ（pm2_5・pm10・dust・aod／pm2_5・ox・spm・no2・so2）。 */
  key: string;
  name: string;
  unit: string;
  digits: number;
  /** 時（0〜23）ごとの値。実測はその1時間の平均で、時はその1時間の始まり（「h時台」）。 */
  values: (number | null)[];
  usual: UsualItem | null;
  /** 色の決め方：ふだんと比べた5段（usual）か、気象庁の黄砂の見通しの区分（vis、視程の行だけ）。 */
  scale?: "usual" | "vis";
}

/**
 * 視程の行（2026-11-25 渡辺さん「時間帯の実測値は」→ 黄砂の手がかりとして視程を並べる）：高知の気象台の視程（気象庁の観測、
 * 1時間ごとの正時の値）。色は気象庁の黄砂観測実況図の見通しの区分（10km 以上／5〜10／2〜5／2km 未満）で、ふだんとは比べない。
 * 予報の時間（type が forecast）は入れない（実測の段なので）。時の n（1〜24）はその時ちょうどの値なので、列 n に置く（24 は翌日の 0時で入れない）。
 */
export const VIS_WORDS = ["", "10km 以上", "5〜10km", "2〜5km", "2km 未満"] as const;
export function visLevel(v: number | null | undefined): number {
  if (v == null || !Number.isFinite(v)) return -1;
  return v >= 10 ? 1 : v >= 5 ? 2 : v >= 2 ? 3 : 4;
}
export function visibilityRow(hours: WeatherRow[] | null | undefined): HeatRow | null {
  const values: (number | null)[] = Array(DAY).fill(null);
  let any = false;
  for (const r of hours ?? []) {
    const v = r.visibility;
    if (r.type !== "actual" || typeof v !== "number" || !Number.isFinite(v) || r.n < 0 || r.n >= DAY) continue;
    values[r.n] = v;
    any = true;
  }
  return any ? { key: "visibility", name: "視程", unit: "km", digits: 1, values, usual: null, scale: "vis" } : null;
}

export const fmt = (v: number, digits: number) => formatNumber(v, digits);

const byHour = <T>(rows: T[], h: (r: T) => number, v: (r: T) => number | null): (number | null)[] => {
  const out: (number | null)[] = Array(DAY).fill(null);
  for (const r of rows) {
    const x = h(r);
    const y = v(r);
    if (x >= 0 && x < DAY && finite(y)) out[x] = y;
  }
  return out;
};

const CAMS = [
  { key: "pm2_5", name: "PM2.5", unit: "µg/m³", digits: 0 },
  { key: "pm10", name: "PM10", unit: "µg/m³", digits: 0 },
  { key: "dust", name: "黄砂", unit: "µg/m³", digits: 0 },
  { key: "aod", name: "AOD", unit: "", digits: 2 },
] as const;

const MEASURED = [
  { key: "pm2_5", name: "PM2.5", unit: "µg/m³", digits: 0 },
  { key: "ox", name: "オキシダント", unit: "ppm", digits: 3 },
  { key: "spm", name: "SPM", unit: "mg/m³", digits: 3 },
  { key: "no2", name: "NO2", unit: "ppm", digits: 3 },
  { key: "so2", name: "SO2", unit: "ppm", digits: 3 },
] as const;

export function camsRows(hours: AirHour[], usual: Record<string, UsualItem | null> | undefined): HeatRow[] {
  return CAMS.map((c) => ({ ...c, values: byHour(hours, (h) => h.h, (h) => h[c.key]), usual: usual?.[c.key] ?? null }));
}

export function measuredRows(hours: MeasuredHour[], usual: Record<string, UsualItem | null> | undefined): HeatRow[] {
  return MEASURED.map((c) => ({ ...c, values: byHour(hours, (h) => h.hour - 1, (h) => h[c.key]), usual: usual?.[c.key] ?? null }));
}

/** 値のあるいちばん遅い時（無ければ null）。 */
export function lastHour(rows: HeatRow[]): number | null {
  let last: number | null = null;
  for (const r of rows)
    r.values.forEach((v, h) => {
      if (v != null) last = last == null ? h : Math.max(last, h);
    });
  return last;
}

interface DayStats {
  n: number;
  mean: number | null;
  max: number | null;
}
export const dayStats = (values: (number | null)[]): DayStats => {
  // 1 日の値は shared/airDay.ts の正本で（P1a、移すだけ）。
  const { n, mean, max } = airDayStats(values);
  return { n, mean, max };
};

/**
 * この日の日平均を基準と比べる（P1c-2）。`need`：日平均と言うのに要る時間（CAMS 24、実測は終わった日で 20：AIR_DAY_HOURS、集計の契約 Q5）。
 * 比べは見せる桁（その項目の digits）に丸めてから（12/9 渡辺さん、airSummary の overShown）。
 */
const daily = (s: DayStats, limit: number, digits: number, need: number) =>
  s.mean == null ? "" : s.n < need ? "（1日分そろっていないので、この日の日平均は参考）" : `（この日の日平均は${overShown(s.mean, limit, digits) ? "基準を超えています" : "基準の内側"}）`;
const hourlyOk = (s: DayStats, limit: number, digits: number) =>
  s.max == null ? "" : s.max > limit ? `（1時間値が ${fmt(limit, digits)} を超えた時間があります）` : `（${s.n < DAY ? `取得できた ${s.n}時間の` : ""}1時間値はどれも ${fmt(limit, digits)} 以下）`;

export interface Note {
  name: string;
  about: string;
  standard: string;
}

/**
 * 基準と用語（畳んだ欄に出す）。実測の行が無ければ CAMS の項目だけ。
 * `done`：終わった日か（今日より前）。実測は終わった日で 20 時間あれば日平均と言う（今日は途中なので 24 時間のまま＝言わない）。
 */
export function notes(cams: HeatRow[], measured: HeatRow[] | null, done: boolean): Note[] {
  const c = Object.fromEntries(cams.map((r) => [r.key, dayStats(r.values)]));
  const m = measured ? Object.fromEntries(measured.map((r) => [r.key, dayStats(r.values)])) : null;
  const dg = (rows: HeatRow[] | null, key: string) => rows?.find((r) => r.key === key)?.digits ?? 0;
  const camsNeed = AIR_DAY_HOURS.cams;
  const measNeed = done ? AIR_DAY_HOURS.measuredDone : DAY;
  const pm = S.pm25.dayMean;
  const pmWho = m
    ? `CAMS${daily(c.pm2_5, pm, dg(cams, "pm2_5"), camsNeed) || "（値なし）"}、実測${daily(m.pm2_5, pm, dg(measured, "pm2_5"), measNeed) || "（値なし）"}。`
    : `CAMS${daily(c.pm2_5, pm, dg(cams, "pm2_5"), camsNeed) || "（値なし）"}。`;
  const out: Note[] = [
    { name: "PM2.5", about: "直径 2.5 µm 以下のとても小さな粒子。", standard: `環境基準は 1日平均 ${pm} µg/m³ 以下。${pmWho}` },
    { name: "PM10", about: "直径 10 µm 以下の粒子（PM2.5 も含む）。", standard: "日本の基準は SPM（mg/m³）で決まっていて、PM10 の基準はありません。" },
    { name: "黄砂", about: "大陸から運ばれる砂の粒子（CAMS の dust）。", standard: "気象庁は黄砂の強さを見通し（視程）で伝えていて、µg/m³ の目安はありません。" },
    { name: "AOD", about: "エアロゾルの光学的厚さ（550 nm）。空気中の粒子で光がどれだけ弱まるか。大きいほど空がかすむ。単位なし。", standard: "基準はありません。" },
  ];
  if (m) {
    const no2 =
      m.no2.mean == null
        ? ""
        : m.no2.n < measNeed
          ? "（1日分そろっていないので、この日の日平均は参考）"
          : (() => {
              const v = roundJma(m.no2.mean, dg(measured, "no2"));
              return `（この日の日平均は${v > S.no2.zoneHigh ? "ゾーンを超えています" : v >= S.no2.zoneLow ? "ゾーンの内" : "ゾーンより下"}）`;
            })();
    out.push(
      {
        name: "オキシダント",
        about: "光化学オキシダント。日差しで排気ガスなどから生まれるオゾンなど。昼に増えやすい。",
        standard: `環境基準は 8時間値（オゾンとして ${fmt(S.ox.eightHour, 2)} ppm 以下）で、1時間値とは比べません。注意報の目安は 1時間値 ${fmt(S.ox.alertHour, 2)} ppm 以上。`,
      },
      { name: "SPM", about: "浮遊粒子状物質。直径 10 µm 以下の粒子の重さ。", standard: `環境基準は 1日平均 ${fmt(S.spm.dayMean, 2)} mg/m³ 以下${daily(m.spm, S.spm.dayMean, dg(measured, "spm"), measNeed)}、かつ1時間値 ${fmt(S.spm.hour, 2)} mg/m³ 以下${hourlyOk(m.spm, S.spm.hour, 2)}。` },
      { name: "NO2", about: "二酸化窒素。車や工場の燃焼から出る気体。", standard: `環境基準は 1日平均 ${fmt(S.no2.zoneLow, 2)}〜${fmt(S.no2.zoneHigh, 2)} ppm のゾーン内か、それ以下${no2}。` },
      { name: "SO2", about: "二酸化硫黄。石炭・石油などの硫黄分の燃焼から出る気体。", standard: `環境基準は 1日平均 ${fmt(S.so2.dayMean, 2)} ppm 以下${daily(m.so2, S.so2.dayMean, dg(measured, "so2"), measNeed)}、かつ1時間値 ${fmt(S.so2.hour, 1)} ppm 以下${hourlyOk(m.so2, S.so2.hour, 1)}。` },
    );
  }
  return out;
}
