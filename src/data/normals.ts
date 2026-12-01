// 平年値（/api/normals、2026-11-30）：その地点の日ごとの平年値（気象庁、1991〜2020年）。固定の値なので、一度取れたら取り直さない。
// まだ取れていない・地点に無いときは null（画面は「平年」の行を出さない：無い物を 0 や「平年並み」と言わない）。
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { type DayNormal, type NormalsResponse } from "../../shared/normals";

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
