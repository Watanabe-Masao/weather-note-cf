// wpe-22 続き：1年分（4〜10月）の、高知の黒球温度の実測（環境省 WebAPI）と、気象庁の時別の表（アプリと同じ読み方）を合わせて取る。
// 一時のワークフロー（.github/workflows/research-black-globe-estimate.yml）で動かす。取った物は成果物にだけ置く（黒球の値はリポジトリに置かない）。
// 評価の期間（2023〜2025）は --eval のときだけ取る（決まりの承認のあと1回だけ）。
// 出典：環境省熱中症予防情報サイト（WebAPI）、気象庁ホームページ（過去の気象データ）。
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import stations from "../../shared/stations.json";
import type { Station } from "../../shared/types";
import { sunshineRadiation } from "../../shared/mrt";
import { solarAltitude, stationLatLon } from "../../shared/sunTimes";
import { fetchHourlyDay } from "../../worker/src/jma-tables";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const year = Number(arg("year", "2018"));
const out = arg("out", "research/black-globe-estimate/data");
if (year >= 2023 && !process.argv.includes("--eval")) throw new Error(`評価の期間（${year}）は、決まりの承認のあとに --eval で1回だけ取る`);
mkdirSync(out, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const station = (stations as Station[]).find((s) => s.blockNo === "47893")!;
const ll = stationLatLon("47893")!;

// 1. 黒球温度（地点番号は 2023-03-02 の前が 74181、後が 74182）
const no = year <= 2022 ? 74181 : 74182;
const u = `https://www.wbgt.env.go.jp/api/v1/getSurveyData?data_type=1&location_type=1&wbgt_nos=${no}&date_from=${year}0401000000&date_to=${year}1101000000`;
let tg: Record<string, number> = {};
let qc: Record<string, number> = {};
for (let k = 0; k < 3; k++) {
  try {
    const r = await fetch(u, { headers: { "User-Agent": "weather-note-cf research (wpe-22)" } });
    const j = (await r.json()) as { status: string; data?: Record<string, unknown>[] };
    if (j.status !== "success") throw new Error(j.status);
    for (const x of j.data ?? []) {
      // 品質コード（wbgt_WI：4 ＝ 黒球観測あり、3 ＝ 黒球観測なし。説明書 1-2-5）も残す。wbgt_class は地点の種別で、その時刻に測ったかではない。
      if (x.wbgt_Tg == null || x.wbgt_Tg === "" || Number(x.wbgt_class) !== 1) continue;
      tg[String(x.wbgt_date).replace(/\D/g, "").slice(0, 10)] = Number(x.wbgt_Tg);
      qc[String(x.wbgt_date).replace(/\D/g, "").slice(0, 10)] = Number(x.wbgt_WI);
    }
    break;
  } catch (e) {
    console.error("API", String(e));
    tg = {};
    await sleep(5000);
  }
}
await sleep(2000);

// 2. 気象庁の時別の表（4/1〜10/31）
const DEG = Math.PI / 180;
const rows: Record<string, unknown>[] = [];
const failed: string[] = [];
for (let t = Date.parse(`${year}-04-01T00:00:00Z`); t <= Date.parse(`${year}-10-31T00:00:00Z`); t += 86_400_000) {
  const day = new Date(t).toISOString().slice(0, 10);
  let got: Awaited<ReturnType<typeof fetchHourlyDay>> | null = null;
  for (let k = 0; k < 3 && !got; k++) {
    try {
      got = await fetchHourlyDay(station, day);
    } catch (e) {
      console.error(day, String(e));
      await sleep(5000);
    }
  }
  await sleep(1000);
  if (!got) {
    failed.push(day);
    continue;
  }
  for (const r of got.rows as unknown as Record<string, number>[]) {
    const n = r.n;
    // 太陽：その時間（n−1〜n 時）の 5 分ごとの高さ。日の当たる間の cos 天頂角の平均（Liljegren の形）と、真ん中の高さ。
    let cs = 0, lit = 0;
    for (let m = (n - 1) * 60 + 2.5; m < n * 60; m += 5) {
      const a = solarAltitude(day, m, ll.lat, ll.lon);
      if (a > 0) (cs += Math.sin(a * DEG)), lit++;
    }
    const altMid = solarAltitude(day, (n - 0.5) * 60, ll.lat, ll.lon);
    const end = new Date(Date.parse(`${day}T00:00:00Z`) + n * 3_600_000).toISOString().slice(0, 13).replace(/\D/g, "");
    const radMeas = typeof r.radiation === "number" && Number.isFinite(r.radiation) ? (r.radiation * 1e6) / 3600 : lit === 0 ? 0 : null;
    const est = sunshineRadiation({ date: day, n, sun: r.sun, rain: r.rain }, "47893");
    rows.push({
      date: day,
      n,
      tg: tg[end] ?? null,
      q: qc[end] ?? null,
      ta: r.temp ?? null,
      rh: r.humidity ?? null,
      p: r.pressure ?? null,
      ws: r.wind ?? null,
      sun: r.sun ?? null,
      radMeas,
      radEst: est ?? (lit === 0 ? 0 : null),
      cosz: lit ? cs / lit : 0,
      lit: lit / 12,
      alt: altMid,
    });
  }
}
writeFileSync(join(out, `bg-${year}.json`), JSON.stringify({ year, no, rows, failed, tgCount: Object.keys(tg).length }));
console.log(`${year}: 黒球 ${Object.keys(tg).length} 時刻（地点 ${no}）、気象庁の表 ${rows.length} 時刻（取れなかった日 ${failed.length}）、両方そろう ${rows.filter((x) => x.tg != null).length}`);
