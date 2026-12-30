// レビュー R01 の材料：1つの計算の回（日本時間 朝9時から）を、そのままの形で取る（Open-Meteo Single Runs API、2026-04-02〜）。
// 使い方: node fetch-single.mjs <計算の名前>  → out/<計算の名前>.json.gz
import { mkdirSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const model = process.argv[2]
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const out = {}, bad = []
for (let t = Date.UTC(2026, 3, 2); t <= Date.UTC(2026, 11, 28); t += 864e5) {
  const run = new Date(t).toISOString().slice(0, 13) + ':00'
  const u = `https://single-runs-api.open-meteo.com/v1/forecast?latitude=33.567&longitude=133.549&hourly=temperature_2m,shortwave_radiation,cloud_cover,precipitation&models=${model}&run=${run}&forecast_days=3&timezone=Asia/Tokyo`
  let why = ''
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(30000) }); const j = await r.json()
      if (r.ok && j.hourly) { out[run] = j; why = ''; break }
      why = String(j.reason ?? r.status); if (/not available/.test(why)) break
    } catch (e) { why = String(e) }
    await wait(5000 * (i + 1))
  }
  if (why) bad.push([run, why])
  await wait(400)
}
mkdirSync('out', { recursive: true })
writeFileSync(`out/${model}.json.gz`, gzipSync(JSON.stringify(out)))
console.log(model, Object.keys(out).length, '回', '取れない', bad.length, JSON.stringify(bad.slice(0, 5)))
