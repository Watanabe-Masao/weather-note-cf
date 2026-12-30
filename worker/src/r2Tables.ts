// R2 に置いた原本の記録の表の一覧（2026-12-25）。R2 の量（health.ts）・週の点検（weeklyAudit.ts）・原本の控え（offsite.ts）が、
// みなここを読む。前は3か所が別々に表の名前を並べていて、後から足した表が一部にしか入らず、警報の見通しの電文が控えから漏れていた。
// R2 に置く物を足したら、ここに1行を足す（控えに入れない物は、わけを添えて NOT_COPIED へ）。足し忘れは test/r2-tables.test.ts が落とす。

export interface R2Table {
  table: string;
  /** R2 の鍵の列。 */
  key: string;
  /** 保存した時刻の列（UTC の ISO）。控えの「その日」を決める。 */
  at: string;
  /** sha256 の列（電文とアメダスは gzip をほどいた中身の、ほかは置いたファイルそのものの値）。 */
  sha: string;
  /** 大きさの列。 */
  bytes: string;
  /** その大きさが、R2 に置いたファイルそのものの大きさか（週の点検で実物と比べる）。 */
  exact: boolean;
  /** 返事を受け取り終えた時刻の列（ある表だけ）。控えの目録に載せる。 */
  received?: string;
  /** どの計算の値かの列（JSON。ある表だけ）。控えの目録に載せる。 */
  runs?: string;
  /** このファイル（worker/src）が書く。 */
  by: string;
}

/** 並びは控えの分け方（300ファイルずつ）を決めるので、足すときは最後に足す。 */
export const R2_TABLES: readonly R2Table[] = [
  { table: "archive_copies", key: "key", at: "copied_at", sha: "sha256", bytes: "bytes", exact: false, by: "r2Archive.ts" },
  { table: "longrange_telegrams", key: "r2_key", at: "fetched_at", sha: "hash", bytes: "bytes", exact: false, by: "longRangeArchive.ts" },
  { table: "amedas_saved", key: "key", at: "fetched_at", sha: "sha256", bytes: "bytes", exact: true, by: "amedasArchive.ts" },
  { table: "wxchart_saved", key: "key", at: "fetched_at", sha: "sha256", bytes: "bytes", exact: true, by: "r2Archive.ts" },
  { table: "radar_saved", key: "key", at: "fetched_at", sha: "sha256", bytes: "bytes", exact: true, by: "radarArchive.ts" },
  { table: "rain_forecast_saved", key: "key", at: "fetched_at", sha: "sha256", bytes: "bytes", exact: true, by: "rainForecastArchive.ts" },
  { table: "miss_saved", key: "key", at: "fetched_at", sha: "sha256", bytes: "bytes", exact: true, received: "received_at", runs: "runs", by: "missMaterials.ts" },
  { table: "warning_outlook_telegrams", key: "r2_key", at: "fetched_at", sha: "hash", bytes: "gz_bytes", exact: true, by: "warningOutlook.ts" },
  { table: "satellite_saved", key: "key", at: "fetched_at", sha: "sha256", bytes: "bytes", exact: true, by: "satelliteArchive.ts" },
];

/** R2 に置くが、上の一覧（量・点検・控え）に入れない物と、そのわけ。 */
export const NOT_COPIED: Readonly<Record<string, string>> = {
  "normals.ts": "平年値のページ。気象庁の過去の気象データからいつでも取り直せる",
  "dailyHistory.ts": "日ごとの値のページ。気象庁の過去の気象データからいつでも取り直せる",
  "skyPhotos.ts": "ユーザーの写真。控えに入れるかは別に決める",
};
