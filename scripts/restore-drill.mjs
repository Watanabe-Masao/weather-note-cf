// 戻す練習（docs/archive.md）：`npm run archive -- restore --out <先>` で戻したファイルを、手元の空の R2（wrangler の手元の模擬）へ
// 全部入れ、読み返して確かめ、アプリの関数で開けるかを見る。何度やっても、どこにも残らない。
//
//   npm run archive:drill -- /tmp/r2
//
// 本番の設定（wrangler.jsonc）は読まない：下で作る空の設定だけを使うので、本番の置き場所にはつながらない。
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createTestHarness } from "wrangler";
import { kindOfKey } from "./archive.mjs";

const [from, shard] = process.argv.slice(2);
if (!from) throw new Error("戻したファイルの場所を");
const all = JSON.parse(readFileSync(join(from, "restore.json"), "utf8"));

// 全部を1つでやると4分かかるので、4つに分けて同時に動かす（それぞれが自分の空の R2 を持つ）。
const SHARDS = 4;
if (shard === undefined) {
  if (new Set(all.map((r) => r.key)).size !== all.length) throw new Error("同じ名前が2つある（あとの物が前の物を消す）");
  const ends = await Promise.all(
    Array.from({ length: SHARDS }, (_, k) => new Promise((ok) => spawn(process.execPath, [fileURLToPath(import.meta.url), from, String(k)], { stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, CLOUDFLARE_CF_FETCH_ENABLED: "false" } }).on("close", ok))),
  );
  const failed = ends.filter((c) => c !== 0).length;
  console.log(failed ? `だめ：${SHARDS}組のうち${failed}組` : `よし：${all.length}件すべて、入れて・読み返して・開けた。`);
  process.exit(failed ? 1 : 0);
}
const rows = all.filter((_, i) => i % SHARDS === Number(shard));

const dir = mkdtempSync(join(tmpdir(), "restore-drill-"));
const configPath = join(dir, "wrangler.json");
writeFileSync(configPath, JSON.stringify({ name: "restore-drill", main: fileURLToPath(new URL("restore-drill-worker.mjs", import.meta.url)), compatibility_date: "2026-01-01", r2_buckets: [{ binding: "BUCKET", bucket_name: "restore-drill" }] }));

const BATCH = 250;
const server = createTestHarness({ workers: [{ configPath }] });
const bad = [];
const count = {};
try {
  await server.listen();
  let i = 0;
  const send = async () => {
    while (i < rows.length) {
      const part = rows.slice(i, (i += BATCH));
      const data = part.map((r) => readFileSync(join(from, r.key)));
      const head = Buffer.from(JSON.stringify(part.map((r, k) => ({ ...r, size: data[k].length, kind: kindOfKey(r.key)?.id ?? "?" }))));
      const len = Buffer.alloc(4);
      len.writeUInt32BE(head.length);
      const r = await server.fetch("/", { method: "POST", body: Buffer.concat([len, head, ...data]) });
      if (!r.ok) throw new Error(`手元の Worker が止まった：HTTP ${r.status}`);
      bad.push(...(await r.json()));
      for (const { key } of part) count[kindOfKey(key)?.id ?? "?"] = (count[kindOfKey(key)?.id ?? "?"] ?? 0) + 1;
    }
  };
  await Promise.all([send(), send()]);
  const there = await (await server.fetch("/")).json();
  if (there !== rows.length) bad.push(`置き場所にある数 ${there}／${rows.length}`);
} finally {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
}
console.log(`${Number(shard) + 1}/${SHARDS}組  ${Object.entries(count).map(([k, n]) => `${k}:${n}`).join(" ")}  だめ:${bad.length}`);
for (const b of bad.slice(0, 20)) console.log(`✗ ${b}`);
process.exit(bad.length ? 1 : 0);
