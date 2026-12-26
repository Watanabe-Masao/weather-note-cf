#!/usr/bin/env node
// きのうの振り返り：記事の置き場の記事を、アプリの画面に出す形へ変えて、アプリへ送る（docs/lookback.md 2-3章）。
//
//   node scripts/lookback-publish.mjs <記事の置き場の根> [日付 ...] [--send] [--ok-only] [--out <置く場所>]
//
// 日付を書かなければ、状態の台帳（ledger/status.csv）で state が ok の日を全部。
// --ok-only を付けると、書いた日付のうち、状態の台帳で ok の日だけにする（置き場の Actions が使う）。
// --send を付けなければ、変えて確かめるだけ（何も送らない）。--out を付けると、変えた物を <置く場所>/<日付>.json に置く。
// --send のときは、環境変数 WN_APP_URL（アプリの場所）と LOOKBACK_PUBLISH_KEY（鍵）を読む。
// どちらも出力には書かない（このリポジトリは公開。Actions の記録にも残さない）。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { daysInState, wireOf } from "./lookback-wire-lib.mjs";

const args = process.argv.slice(2);
const send = args.includes("--send");
const okOnly = args.includes("--ok-only");
const outAt = args.indexOf("--out");
const out = outAt >= 0 ? args[outAt + 1] : null;
const rest = args.filter((a, i) => a !== "--send" && a !== "--ok-only" && a !== "--out" && (outAt < 0 || i !== outAt + 1));
const root = rest[0];
if (!root) {
  console.error("使い方：node scripts/lookback-publish.mjs <記事の置き場の根> [日付 ...] [--send] [--out <置く場所>]");
  process.exit(2);
}
let days = rest.slice(1);
if (days.some((d) => !/^\d{4}-\d{2}-\d{2}$/.test(d))) {
  console.error("日付は 2026-12-07 の形で書いてください。");
  process.exit(2);
}
const ledger = join(root, "ledger", "status.csv");
const okDays = existsSync(ledger) ? daysInState(readFileSync(ledger, "utf8"), "ok") : [];
if (okOnly) days = days.filter((d) => okDays.includes(d));
else if (days.length === 0) days = okDays;
if (days.length === 0) {
  console.log("送る日はありません（状態の台帳で ok の日が無い）。");
  process.exit(0);
}

const base = (process.env.WN_APP_URL ?? "").replace(/\/+$/, "");
const key = process.env.LOOKBACK_PUBLISH_KEY ?? "";
if (send && (!/^https:\/\//.test(base) || !key)) {
  console.error("送るには、環境変数 WN_APP_URL と LOOKBACK_PUBLISH_KEY が要ります。");
  process.exit(2);
}
// 失敗の文に、アプリの場所や鍵が混ざらないようにする。
const hide = (s) => {
  let t = String(s);
  for (const secret of [base, base.replace(/^https:\/\//, ""), key]) if (secret) t = t.split(secret).join("***");
  return t.slice(0, 200);
};

const readText = (p) => (existsSync(p) ? readFileSync(p, "utf8") : "");
const readJson = (p) => {
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch {
    return null;
  }
};

let failed = 0;
for (const date of days) {
  const [y, m] = date.split("-");
  // 役の返し（runs/<年>/<月>/<日付>.json）があれば、作った AI のモデルの名前を移す。
  const runPath = join(root, "runs", y, m, `${date}.json`);
  const r = wireOf(readJson(join(root, "articles", y, m, `${date}.json`)), readJson(join(root, "materials", y, m, `${date}.json`)), readText(join(root, "materials", y, m, `${date}.txt`)), existsSync(runPath) ? readJson(runPath) : null);
  if (!r.ok) {
    failed++;
    console.log(`${date}  変えられません：${r.why}`);
    continue;
  }
  if (out) {
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, `${date}.json`), JSON.stringify(r.wire));
  }
  if (!send) {
    console.log(`${date}  変えた（送っていない）：節 ${r.wire.sections.length}・予報の節 ${r.wire.forecast?.sections.length ?? 0}・仮説 ${r.wire.thinking?.length ?? 0}・${JSON.stringify(r.wire).length} 字`);
    continue;
  }
  try {
    const res = await fetch(`${base}/api/lookback-publish`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ station: r.station, date, article: r.wire }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok && body.ok) console.log(`${date}  入れた`);
    else {
      failed++;
      console.log(`${date}  入れられません（${res.status}）：${hide(body.error ?? "")}`);
    }
  } catch (e) {
    failed++;
    console.log(`${date}  届きません：${hide(e instanceof Error ? e.message : e)}`);
  }
}
console.log(`${days.length} 本のうち、失敗 ${failed}`);
process.exit(failed ? 1 : 0);
