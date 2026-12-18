// X1 の調べ残し（research/x1-remaining/README.md 問い 2 (ii)・問い 3）：防災情報のアメダス（www.jma.go.jp/bosai/amedas）を読む。
//  (ii) 気象庁が残している直近の日の、高知（74182）の毎正時の気温の欠け（アプリの読み方：値があり品質の符号が 0）。
//  問い 3 (a) 直近の日の、毎正時の全国の値のファイル（map）の Last-Modified − その時刻。
//  問い 3 (b) 走らせている間、20 秒ごとに latest_time.txt を読み、毎正時の高知の気温が地点のファイルで読めた最初の時刻。
// 1 秒に 1 回まで（(b) は 20 秒に 1〜2 回）。読んだものは out/ に置くだけで、コミットしない。
//
//   npx --yes tsx@4.19.2 research/x1-remaining/live.ts --days 10 --poll 130 --out research/x1-remaining/out

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const back = +arg("days", "10");
const pollMin = +arg("poll", "130");
const out = arg("out", "research/x1-remaining/out");
mkdirSync(out, { recursive: true });
const ID = "74182";
const BASE = "https://www.jma.go.jp/bosai/amedas/data";
const UA = { "User-Agent": "weather-note research (GitHub Actions)" };
const HOUR = 3_600_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// 日本時間の yyyymmddHH0000
const key = (t: number) => new Date(t + 9 * HOUR).toISOString().replace(/[-:T]/g, "").slice(0, 10) + "0000";
const blockUrl = (t: number) => {
  const k = key(t);
  return `${BASE}/point/${ID}/${k.slice(0, 8)}_${String(Math.floor(+k.slice(8, 10) / 3) * 3).padStart(2, "0")}.json`;
};
const okTemp = (p: unknown) => Array.isArray(p) && p[1] === 0 && Number.isFinite(p[0]);
const q = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  const i = p * (s.length - 1);
  const lo = Math.floor(i);
  return s.length ? s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo) : NaN;
};
const lines: string[] = [];
const say = (s = "") => lines.push(s);
const log: unknown[] = [];

const start = Date.now();
const lastHour = Math.floor(start / HOUR) * HOUR;
const hours: number[] = [];
for (let t = lastHour - back * 24 * HOUR; t <= lastHour - HOUR; t += HOUR) hours.push(t);

// ---- (ii) 地点のファイル（3 時間ごと）----
const blocks = new Map<string, Record<string, Record<string, unknown>> | null>();
for (const t of hours) {
  const u = blockUrl(t);
  if (blocks.has(u)) continue;
  await sleep(1000);
  try {
    const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(20_000) });
    blocks.set(u, r.ok ? await r.json() : null);
    log.push({ u, status: r.status });
  } catch (e) {
    blocks.set(u, null);
    log.push({ u, error: (e as Error).message });
  }
}
const pointState = hours.map((t) => {
  const b = blocks.get(blockUrl(t));
  if (!b) return { t, s: "file" as const };
  const v = b[key(t)];
  if (!v) return { t, s: "key" as const };
  return { t, s: okTemp(v.temp) ? ("here" as const) : ("bad" as const), raw: v.temp };
});
const kept = pointState.filter((x) => x.s !== "file");
say(`# 防災情報のアメダスで数えた結果（高知 ${ID}、走らせた時刻 ${new Date(start).toISOString()}）`);
say();
say(`## 問い 2 (ii)：毎正時の気温（地点のファイル、さかのぼり ${back} 日 = ${hours.length} 時刻）`);
say();
say(`- ファイルが取れた時刻：${kept.length}（取れなかった ${hours.length - kept.length}：気象庁が残していない範囲か、取得の失敗）`);
if (kept.length) {
  say(`- 取れた範囲：${key(kept[0].t)}〜${key(kept.at(-1)!.t)}（日本時間）`);
  say(`- 気温あり（符号 0）：${kept.filter((x) => x.s === "here").length}、値はあるが符号が 0 でない／値が無い：${kept.filter((x) => x.s === "bad").length}、その時刻の行が無い：${kept.filter((x) => x.s === "key").length}`);
  const odd = kept.filter((x) => x.s !== "here");
  say(`- そろわなかった時刻：${odd.length ? odd.map((x) => `${key(x.t)}（${x.s}${"raw" in x ? " " + JSON.stringify(x.raw) : ""}）`).join("、") : "なし"}`);
}

// ---- 問い 3 (a)：全国の値のファイルの Last-Modified ----
async function lastModified(t: number): Promise<{ status: number; lm: number | null }> {
  const u = `${BASE}/map/${key(t)}.json`;
  try {
    let r = await fetch(u, { method: "HEAD", headers: UA, signal: AbortSignal.timeout(20_000) });
    if (r.status === 405 || r.status === 501) r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(20_000) });
    const h = r.headers.get("last-modified");
    return { status: r.status, lm: r.ok && h ? Date.parse(h) : null };
  } catch {
    return { status: 0, lm: null };
  }
}
const delays: { t: number; d: number }[] = [];
const statuses: Record<string, number> = {};
for (const t of hours) {
  await sleep(1000);
  const { status, lm } = await lastModified(t);
  statuses[status] = (statuses[status] ?? 0) + 1;
  if (lm != null) delays.push({ t, d: (lm - t) / 60_000 });
}
say();
say(`## 問い 3 (a)：毎正時の全国の値のファイルの Last-Modified − その時刻（さかのぼり ${back} 日）`);
say();
say(`- 答えの数（HTTP の状態ごと）：${JSON.stringify(statuses)}。Last-Modified が読めた標本：${delays.length}`);
if (delays.length) {
  const ds = delays.map((x) => x.d);
  say(`- 遅れ（分）：最小 ${Math.min(...ds).toFixed(1)}、中央値 ${q(ds, 0.5).toFixed(1)}、90% 点 ${q(ds, 0.9).toFixed(1)}、99% 点 ${q(ds, 0.99).toFixed(1)}、最大 ${Math.max(...ds).toFixed(1)}`);
  const top = [...delays].sort((a, b) => b.d - a.d).slice(0, 10);
  say(`- 遅い順の 10：${top.map((x) => `${key(x.t)} ${x.d.toFixed(1)}分`).join("、")}`);
  const fine = (m: number) => delays.filter((x) => x.d <= m).length;
  say(`- 10 分以内 ${fine(10)}、20 分以内 ${fine(20)}、30 分以内 ${fine(30)}、60 分以内 ${fine(60)}（標本 ${delays.length}）`);
}

// ---- 問い 3 (b)：走らせている間に見張る ----
const seen: { t: number; latestAt: number | null; pointAt: number | null; lm?: number | null }[] = [];
let lastLatest = "";
const latestSeenAt = new Map<string, number>();
const pending = new Map<number, { latestAt: number | null }>();
const until = start + pollMin * 60_000;
let polls = 0;
while (Date.now() < until) {
  polls++;
  const now = Date.now();
  try {
    const r = await fetch(`${BASE}/latest_time.txt`, { headers: UA, signal: AbortSignal.timeout(15_000) });
    const s = (await r.text()).trim();
    if (s !== lastLatest) {
      lastLatest = s;
      if (!latestSeenAt.has(s)) latestSeenAt.set(s, now);
    }
  } catch {
    // この回は読めなかった
  }
  // n 時を過ぎたら、高知の n 時の気温が地点のファイルで読めるまで見る
  const h = Math.floor(now / HOUR) * HOUR;
  if (h > start && !pending.has(h) && !seen.some((x) => x.t === h)) pending.set(h, { latestAt: null });
  for (const [t, p] of pending) {
    const lt = new Date(t + 9 * HOUR).toISOString().slice(0, 19) + "+09:00";
    if (p.latestAt == null && latestSeenAt.has(lt)) p.latestAt = latestSeenAt.get(lt)!;
    await sleep(1000);
    try {
      const r = await fetch(blockUrl(t), { headers: UA, signal: AbortSignal.timeout(15_000) });
      if (r.ok) {
        const b = (await r.json()) as Record<string, Record<string, unknown>>;
        if (b[key(t)] && okTemp(b[key(t)].temp)) {
          seen.push({ t, latestAt: p.latestAt, pointAt: Date.now() });
          pending.delete(t);
        }
      }
    } catch {
      // 次の回にまた見る
    }
  }
  await sleep(Math.max(0, 20_000 - (Date.now() - now)));
}
for (const x of seen) {
  await sleep(1000);
  x.lm = (await lastModified(x.t)).lm;
}
say();
say(`## 問い 3 (b)：走らせている間に見張った毎正時（${pollMin} 分、${polls} 回読んだ）`);
say();
say("| 時刻（日本時間） | latest_time がその時刻になったのを見た（分） | 高知の気温が地点のファイルで読めた（分） | 同じ時刻の map の Last-Modified（分） |");
say("|---|---|---|---|");
const m = (v: number | null | undefined, t: number) => (v == null ? "—" : ((v - t) / 60_000).toFixed(1));
for (const x of seen) say(`| ${key(x.t)} | ${m(x.latestAt, x.t)} | ${m(x.pointAt, x.t)} | ${m(x.lm, x.t)} |`);
if (pending.size) say(`- 読めないまま終わった時刻：${[...pending.keys()].map(key).join("、")}`);
say();
say("- 見張りは 20 秒ごとなので、読めた時刻は実際より最大 20 秒ほど（と取得の時間）遅く出る。");

writeFileSync(join(out, "live-report.md"), lines.join("\n") + "\n");
writeFileSync(join(out, "live-log.json"), JSON.stringify({ log, latestSeenAt: [...latestSeenAt], seen }, null, 1));
console.log(lines.join("\n"));
