// 平年値（/api/normals、2026-11-30）：その地点の日ごとの平年値（気象庁、1991〜2020年）。固定の値なので、一度取れたら取り直さない。
// まだ取れていない・地点に無いときは null（画面は「平年」の行を出さない：無い物を 0 や「平年並み」と言わない）。
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { type DayNormal, normalOver, type NormalsResponse } from "../../shared/normals";
import type { WeatherRow } from "../../shared/types";

const fetchNormals = (station: string) =>
  fetch(`/api/normals?station=${encodeURIComponent(station)}`).then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json() as Promise<NormalsResponse>;
  });

export interface Normals {
  period: string | null;
  days: ReadonlyMap<string, DayNormal>;
}

export function useNormals(station: string): Normals | null {
  const q = useQuery({ queryKey: ["normals", station], queryFn: () => fetchNormals(station), staleTime: Infinity });
  return useMemo(() => (q.data?.supported && q.data.days?.length ? { period: q.data.period ?? null, days: new Map(q.data.days.map((d) => [d.md, d])) } : null), [q.data]);
}

const has = (r: WeatherRow | null, k: string) => {
  const v = r?.[k];
  return v != null && v !== "" && Number.isFinite(Number(v));
};

/**
 * 概要の3つの値（平均気温・雨・日照）の平年：その値のあった日々だけで、日ごとの平年値を平均・合計する
 * （途中の月や、値の欠けた日があっても、同じ日々どうしで比べる）。
 */
export function normalsFor(normals: Normals | null, days: readonly string[], rows: readonly (WeatherRow | null)[]): { temp: number | null; rain: number | null; sun: number | null } | null {
  if (!normals) return null;
  const over = (k: "temp" | "rain" | "sun") => normalOver(normals.days, days.filter((_, i) => has(rows[i], k)))[k];
  return { temp: over("temp"), rain: over("rain"), sun: over("sun") };
}
