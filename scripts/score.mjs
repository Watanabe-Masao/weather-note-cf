// 毎日の採点表（2026-12-30 渡辺さん「両方作る」、工程表 fc-19）：高知の最高気温を、1・3・5日前の予報ごとに採点して CSV にする。
//
//   npm run score -- 2026-12-29                 1日分を画面に出す
//   npm run score -- fill --out <先>            まだ無い日を <先>/2026-12.csv に足す（倉庫の Actions が毎朝動かす）
//
// 控えを読むだけ。使う返事の選び方と計算は scripts/ensemble-day.mjs（決まりは research/ensemble-miss/kimekata.md、採点の決まりと読み方は同じ所の saiten.md）。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { catalog, filesOfTar, githubSource, kindOfKey, timeOfKey } from "./archive.mjs";
import { addDays, BANDS, meanSpread, MODELS, pickReply, scoreOf, sideOf } from "./ensemble-day.mjs";
import { load } from "./shelf.mjs";

/** 受け取った時刻の記録が 12/28 からなので、1日前の予報を採点できる初めの日。 */
export const FIRST = "2026-12-29";
/** この日からは点を出さない：段2の決め方を固める前と段3の間に、成績を見ないため（kimekata.md「期間」）。日が過ぎても自動では開かない。変えるのは渡辺さんの決定だけ。 */
export const CLOSED_FROM = "2027-06-16";
export const LEADS = [1, 3, 5];
const STATION = "74182";

export const COLUMNS = ["day", "lead", "source", "status", "slot", "received", "sha256", "n", "center", "spread", "miss", ...BANDS.flatMap((b) => [`lo${b}`, `hi${b}`, `side${b}`]), "crps", "rangeLo", "rangeHi", "rangeSide", "actual"];

/** 気象庁の予報：L 日前の 18:55 までに届いた最新の発表から、高知の対象日の最高。1日前は府県天気予報、3・5日前は週間予報。取消は使わない。 */
export function officialMax(issues, day, lead) {
  const kind = lead === 1 ? "VPFD51" : "VPFW50";
  const from = addDays(day, -lead);
  const last = issues.filter((x) => x.kind === kind && x.at >= `${from}T00:00` && x.at <= `${from}T18:55`).sort((a, b) => (a.at < b.at ? 1 : -1))[0];
  if (!last) return { why: "発表が無い" };
  if (last.issue.infoType === "取消") return { why: "取消の発表" };
  const type = lead === 1 ? "日中の最高気温" : "最高気温";
  const e = last.issue.entries.find((x) => x.element === "temp_max" && x.place === STATION && x.jmaType === type && x.validFrom.startsWith(day));
  if (!e || e.value === null || !Number.isFinite(+e.value)) return { why: "対象日の値が無い" };
  return { value: +e.value, lower: e.lower, upper: e.upper, at: last.at, sha256: last.sha256 };
}

/** 実際：アメダスの23:50の、その日の最高。品質の印がある日は使わない。 */
export function actualMax(points, day) {
  const p = points[`${day.replaceAll("-", "")}235000`]?.maxTemp;
  if (!p) return { why: "まだ無い" };
  if (p[1] !== 0 || !Number.isFinite(p[0])) return { why: "品質の印" };
  return { value: p[0] };
}

const r2 = (v) => (Number.isFinite(v) ? String(Math.round(v * 100) / 100) : "");
const both = (...why) => why.filter(Boolean).join("／");
const row = (o) => Object.fromEntries(COLUMNS.map((c) => [c, o[c] ?? ""]));

/** 1日分の行（何日前 × 4つの予報 と、3つのモデルを平均した広がり）。使えない物も、わけを書いて行を残す。 */
export function rowsOf({ day, issues, replies, actual }) {
  if (day >= CLOSED_FROM) throw new Error(`${day}：${CLOSED_FROM} からの点は出さない約束（research/ensemble-miss/kimekata.md）`);
  const out = [];
  for (const lead of LEADS) {
    if (addDays(day, -lead) < addDays(FIRST, -1)) continue;
    const base = { day, lead, actual: actual.value ?? "" };
    const no = actual.value === undefined ? `実際：${actual.why}` : null;
    const o = officialMax(issues, day, lead);
    out.push(
      row(
        o.why || no
          ? { ...base, source: "気象庁", status: both(o.why, no) }
          : {
              ...base, source: "気象庁", status: "ok", received: o.at, sha256: o.sha256, center: r2(o.value), miss: r2(o.value - actual.value),
              ...(o.lower !== null && o.upper !== null ? { rangeLo: r2(o.lower), rangeHi: r2(o.upper), rangeSide: sideOf(o.lower, o.upper, actual.value) } : {}),
            },
      ),
    );
    const p = pickReply(replies, day, lead);
    const from = p.reply && { slot: p.slot, received: p.reply.receivedAt, sha256: p.reply.sha256 };
    for (const model of Object.keys(MODELS)) {
      if (!p.maxes || no) {
        out.push(row({ ...base, source: model, status: both(p.why, no), ...from }));
        continue;
      }
      const s = scoreOf(p.maxes[model], actual.value);
      const bands = Object.fromEntries(s.bands.flatMap((b) => [[`lo${b.band}`, r2(b.lo)], [`hi${b.band}`, r2(b.hi)], [`side${b.band}`, b.side]]));
      out.push(row({ ...base, source: model, status: "ok", ...from, n: s.n, center: r2(s.center), spread: r2(s.spread), miss: r2(s.miss), ...bands, crps: r2(s.crps) }));
    }
    out.push(row(p.maxes ? { ...base, source: "3つの平均", status: "ok", ...from, spread: r2(meanSpread(p.maxes)) } : { ...base, source: "3つの平均", status: p.why }));
  }
  return out;
}

const cell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v));
export const csvOf = (rows) => rows.map((r) => COLUMNS.map((c) => cell(r[c])).join(",")).join("\n") + "\n";

/** 控えから、要る日の物だけを読む。 */
export async function reader({ source = githubSource(), cache = join(homedir(), ".cache", "weather-note-archive") } = {}) {
  const cat = await catalog(source, cache);
  const { parseForecastXml } = await load(new URL("../shared/forecastXml.ts", import.meta.url));
  const kept = new Map();
  const files = async (want) => {
    const out = [];
    for (const { asset, manifest } of cat) {
      if (!manifest.files.some((f) => want(f.key))) continue;
      if (!kept.has(asset.id)) kept.set(asset.id, source.whole(asset).then((b) => filesOfTar(b).filter((f) => ["forecast", "ensemble", "amedas"].includes(kindOfKey(f.key)?.id))));
      out.push(...(await kept.get(asset.id)).filter((f) => want(f.key)));
    }
    return [...new Map(out.map((f) => [f.key, f])).values()];
  };
  const onDay = (kind, days) => (key) => kindOfKey(key)?.id === kind && days.includes(timeOfKey(key)?.slice(0, 10));
  const textOf = (f) => gunzipSync(f.data).toString("utf8");
  return async (day) => {
    const from = LEADS.map((l) => addDays(day, -l));
    const issues = (await files(onDay("forecast", from)))
      .map((f) => ({ f, kind: /_(VPFD51|VPFW50)_390000/.exec(f.key)?.[1] }))
      .filter((x) => x.kind)
      .map(({ f, kind }) => ({ kind, at: timeOfKey(f.key), sha256: f.sha256, issue: parseForecastXml(textOf(f), kind, "390000") }));
    const replies = (await files(onDay("ensemble", from))).map((f) => ({ at: timeOfKey(f.key), receivedAt: f.receivedAt ?? null, sha256: f.sha256, body: JSON.parse(textOf(f)) }));
    const points = Object.assign({}, ...(await files(onDay("amedas", [day]))).filter((f) => f.key.includes(`/${STATION}/`)).map((f) => JSON.parse(textOf(f))));
    return { day, issues, replies, actual: actualMax(points, day) };
  };
}

/** まだ無い日を足す。前の行は書き換えない。観測がまだ控えに無ければ、そこから先は次の回に回す（23:50 の値は、次の日の夜の控えに入る）。3日たっても無ければ、わけを書いて残す。 */
export async function fill(out, { read, now = Date.now(), log = console.log }) {
  const today = new Date(now + 9 * 36e5).toISOString().slice(0, 10);
  mkdirSync(out, { recursive: true });
  const added = [];
  for (let day = FIRST; day < today && day < CLOSED_FROM; day = addDays(day, 1)) {
    const path = join(out, `${day.slice(0, 7)}.csv`);
    const old = existsSync(path) ? readFileSync(path, "utf8") : `${COLUMNS.join(",")}\n`;
    if (!old.startsWith(`${COLUMNS.join(",")}\n`)) throw new Error(`${path}：列がちがう。足さない`);
    if (old.includes(`\n${day},`)) continue;
    const got = await read(day);
    if (got.actual.why === "まだ無い" && today <= addDays(day, 3)) {
      log(`${day}：観測がまだ控えに無い。次の回に回す`);
      break; // 先の日を先に足すと、日の順が崩れる
    }
    writeFileSync(path, old + csvOf(rowsOf(got)));
    added.push(day);
    log(`${day}：足した`);
  }
  if (today > CLOSED_FROM) log(`${CLOSED_FROM} からの点は出さない（決まるまで閉じてある）`);
  return added;
}

export async function run(argv, deps = {}) {
  const log = deps.log ?? console.log;
  const [cmd, flag, out] = argv;
  if (cmd === "fill" && flag === "--out" && out) return fill(out, { read: deps.read ?? (await reader()), now: deps.now, log });
  if (!/^\d{4}-\d\d-\d\d$/.test(cmd ?? "")) throw new Error("使い方：<日> / fill --out <先>");
  if (cmd >= CLOSED_FROM) throw new Error(`${CLOSED_FROM} からの点は出さない約束（research/ensemble-miss/kimekata.md）`);
  const rows = rowsOf(await (deps.read ?? (await reader()))(cmd));
  log(`${COLUMNS.join(",")}\n${csvOf(rows)}`);
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  run(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
