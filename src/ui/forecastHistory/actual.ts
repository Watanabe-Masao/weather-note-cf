// 予報の履歴 (R6) の実績：アプリが今読んでいる気象庁の値（日の表と1時間ごとの表）を、予報と見比べる形にする。
// 1時間ごとの値は「その時刻までの1時間」（13時の値は 12〜13時）。区切りに入れるのは定義書 docs/time-bands.md 5章の決まり
// （n:00 で入れ、始まりちょうどは含めず終わりちょうどは含める。気象庁の日界24時と同じ向き、shared/timeBands.ts の hoursOf）。
// 気温は毎正時の値なので、最高（9〜18時）は 10〜18時の値、最低（0〜9時）は 1〜9時の値から数える（2026-11-30 渡辺さん：
// 気象庁の原文に端の扱いは書かれていないので、アプリの決め方として日界と同じ向きに。前は両端を含め、9時の値を両方に数えていた）。

import { hoursOf, JMA_MAX, JMA_MIN } from "../../../shared/timeBands";
import type { WeatherRow } from "../../../shared/types";

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export interface ActualHour {
  /** 1〜24（気象庁の表の「時」。h の値は h−1 時〜h 時） */
  h: number;
  precip: number | null;
  temp: number | null;
  wx: string | null;
}
export interface ActualDay {
  max: number | null;
  min: number | null;
  hours: ActualHour[];
}

/** 日の表の行と1時間ごとの表の行から。予報の行（まだ来ていない時間）は入れない：実績だけ。 */
export function actualOf(day: WeatherRow | null | undefined, hours: WeatherRow[] | null | undefined): ActualDay | null {
  const obs = (hours ?? []).filter((r) => r.type !== "forecast");
  const actualDay = day && day.type !== "forecast" ? day : null;
  if (!actualDay && !obs.length) return null;
  return {
    max: num(actualDay?.max),
    min: num(actualDay?.min),
    hours: obs
      .map((r) => ({
        h: r.n,
        precip: num(r.rain),
        temp: num(r.temp),
        // 予報の天気を借りた時間（正本管理）は、見たものではないので出さない。
        wx: typeof r.weather === "string" && r.weather && (r.origin as Record<string, string> | undefined)?.weather !== "forecast" ? r.weather : null,
      }))
      .sort((a, b) => a.h - b.h),
  };
}

/**
 * 予報と同じ範囲の気温の実績（要件 R4「気温の範囲」）。府県天気予報：最高（9〜18時）は 10〜18時、最低（0〜9時）は 1〜9時の
 * 毎正時の値から（hoursOf）。週間：0〜24時（日最高・日最低）。そろわなければ null。
 * prev は使わない（前は朝の最低に前の日の24時の値を入れていた。日界と同じ向きにしたので、その日の 1〜9時だけ）。
 */
export function rangedTemps(kind: string, a: ActualDay | null, _prev?: ActualDay | null): { max: number | null; min: number | null } {
  if (!a) return { max: null, min: null };
  if (kind !== "VPFD51") return { max: a.max, min: a.min };
  const at = (band: { from: number; to: number }) => {
    const want = hoursOf(band);
    const t = a.hours.filter((x) => want.includes(x.h)).map((x) => x.temp).filter((v): v is number => v != null);
    return t.length === want.length ? t : null;
  };
  const day = at(JMA_MAX.bands("", null)[0]);
  const morning = at(JMA_MIN.bands("", null)[0]);
  return { max: day ? Math.max(...day) : null, min: morning ? Math.min(...morning) : null };
}
