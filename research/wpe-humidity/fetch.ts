// 湿度の急変 S2（wpe-38）：高知（47893）の時別・日別の表を、元の文字のまま1年分取る。出典：気象庁ホームページ（過去の気象データ）。
// 一時のワークフローで動かす。取った物は成果物にし、リポジトリには入れない（Phase 3 と同じ）。
//
// 取ってよい日と要素は、研究の設定（research/wpe-humidity/study.json、S1 承認）と段階だけから決める（共通の決まり v4 3章）。
// - 段階は S2（調整の期間だけ）。評価の期間は、S3 の承認の印と固定のコミットが無い限り開かない（openAccess が断る）。
// - 日ごとに、許された要素の欄だけを書く。許された要素が無い日は取らない。その年に許された日が無ければ止める。
// - 取れなかった日は hourly に null と書く（取得の記録。access の loadDays・assertComplete が読む）。
// 時別は1秒に1日。失敗したら 5秒待って3回まで（Phase 3 の fetch.ts と同じ）。
// 表の見出しに要る列が無いとき（表の形式が違う）は、取れなかった日にせず、取得全体を止める（12/6 渡辺さん）。
// 列はあるが空欄の値・品質の印は、元の文字のまま残す。
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import stations from "../../shared/stations.json";
import type { Station } from "../../shared/types";
import { tableUrl } from "../../worker/src/jma-tables";
import { fingerprint, openAccess, type Stage } from "../wpe-common/access";
import { DAILY, FIELDS, planYear, rowsWithColumns, TableFormatError } from "./lib";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const year = Number(arg("year", "2016"));
const out = arg("out", "research/wpe-humidity/data");
const stage = arg("stage", "S2") as Stage;
if (stage !== "S2") throw new Error("この取得は S2（調整の期間）だけ。評価の期間は S3 の承認の印と固定のコミットのあとに、別の手順で");
const access = openAccess({ repo: ".", study: "research/wpe-humidity/study.json", stage });
const plan = planYear(access, year);
if (!plan.size) throw new Error(`${year} 年は、研究の設定と段階 ${stage} で取ってよい日が無い`);
const station = (stations as Station[]).find((s) => s.blockNo === "47893");
if (!station) throw new Error("no station 47893");
mkdirSync(out, { recursive: true });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function tryThree<T>(what: string, f: () => Promise<T>): Promise<T | null> {
  for (let k = 0; k < 3; k++) {
    try {
      const v = await f();
      await sleep(1000);
      return v;
    } catch (e) {
      if (e instanceof TableFormatError) throw e; // 形式が違うのは、待っても直らない
      console.error(what, String(e));
      await sleep(5000);
    }
  }
  return null;
}

async function getHtml(url: string): Promise<string> {
  const r = await fetch(url, { signal: AbortSignal.timeout(25_000) });
  if (!r.ok) throw new Error(`気象庁への接続に失敗（${r.status}）`);
  return r.text();
}

// 時別：許された要素の欄だけ（欄の名前は jma-tables の hourly の名前と同じ：FIELDS）。
const hourly: Record<string, { n: number; raw: Record<string, string | null> }[] | null> = {};
const failed: string[] = [];
for (const [day, els] of plan) {
  const keys = els.map((el) => FIELDS[el as keyof typeof FIELDS]);
  const [y, m, d] = day.split("-").map(Number);
  const got = await tryThree(day, async () => rowsWithColumns(await getHtml(tableUrl(station, y, m, d)), true, keys, day));
  hourly[day] = got;
  if (!got) failed.push(day);
}

// 日別：K5（日照・日降水・日最大風速）と K6（日平均湿度・日最小湿度）。許された要素の欄だけ、その年の日だけ。
const daily: Record<string, Record<string, string | null>> = {};
const failedMonths: string[] = [];
for (let m = 1; m <= 12; m++) {
  const month = `${year}-${String(m).padStart(2, "0")}`;
  if (![...plan.keys()].some((d) => d.startsWith(month))) continue;
  // その月に要る日別の欄（許された要素の欄の和）。見出しが無ければ止める。
  const need = [...new Set([...plan].filter(([d]) => d.startsWith(month)).flatMap(([, els]) => els.flatMap((el) => DAILY[el] ?? [])))];
  const got = await tryThree(month, async () => rowsWithColumns(await getHtml(tableUrl(station, year, m)), false, need, month));
  if (!got) {
    failedMonths.push(month);
    continue;
  }
  for (const r of got) {
    const date = `${month}-${String(r.n).padStart(2, "0")}`;
    const els = plan.get(date);
    if (!els) continue;
    daily[date] = Object.fromEntries(els.flatMap((el) => DAILY[el] ?? []).map((k) => [k, r.raw[k]]));
  }
}

const file = { station: "47893", year, study: access.study.study, stage, record: access.record, hourly, daily, failed, failedMonths };
writeFileSync(join(out, `kochi-${year}.json`), JSON.stringify(file));
console.log(`${year}: 時別 ${Object.keys(hourly).length} 日（取れなかった ${failed.length}）、日別 ${Object.keys(daily).length} 日（取れなかった月 ${failedMonths.length}）、指紋 ${fingerprint({ hourly, daily })}`);
