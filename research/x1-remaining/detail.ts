export {};
// X1 の調べ残し（README 問い 2 (ii) の続き）：1 回目で「その時刻の行が無い」と出た毎正時について、地点のファイル（3 時間ごと）に
// どの時刻の行があるか（10 分ごと）と、前後の 10 分の気温を書き出す。欠けが正時だけか、その前後の 10 分もかを見る。1 秒に 1 回まで。
//
//   npx --yes tsx@4.19.2 research/x1-remaining/detail.ts 20261208090000 20261208100000 …
const BASE = "https://www.jma.go.jp/bosai/amedas/data/point/74182";
const UA = { "User-Agent": "weather-note research (GitHub Actions)" };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const keys = process.argv.slice(2);
const blocks = new Map<string, Record<string, Record<string, unknown>> | null>();
const lines: string[] = ["# 正時の行が無かった時刻の、前後の 10 分（高知 74182、地点のファイル）", ""];
for (const k of keys) {
  const b = `${k.slice(0, 8)}_${String(Math.floor(+k.slice(8, 10) / 3) * 3).padStart(2, "0")}`;
  if (!blocks.has(b)) {
    await sleep(1000);
    const r = await fetch(`${BASE}/${b}.json`, { headers: UA, signal: AbortSignal.timeout(20_000) });
    blocks.set(b, r.ok ? await r.json() : null);
    const d = blocks.get(b);
    lines.push(`- ファイル ${b}：HTTP ${r.status}、Last-Modified ${r.headers.get("last-modified")}、行 ${d ? Object.keys(d).length : 0}（${d ? Object.keys(d).sort().map((x) => x.slice(8, 12)).join(" ") : "—"}）`);
  }
  const d = blocks.get(b);
  const t = Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8), +k.slice(8, 10) - 9);
  const near = [-20, -10, 0, 10, 20].map((m) => {
    const x = new Date(t + 9 * 3_600_000 + m * 60_000).toISOString().replace(/[-:T]/g, "").slice(0, 12) + "00";
    const v = d?.[x];
    return `${m >= 0 ? "+" : ""}${m}分 ${v ? JSON.stringify(v.temp) : "行なし"}`;
  });
  lines.push(`- ${k}：${near.join("、")}`);
}
console.log(lines.join("\n"));
