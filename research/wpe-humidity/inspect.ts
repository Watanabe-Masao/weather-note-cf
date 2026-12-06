// 湿度の急変 S2-1（wpe-39）：観測の契約の入口の点検（S1 4-1、外部レビュー HS1-07・HS1-09）。調整の期間（2016〜2022）だけ。
// **急変の閾値を決めるための探索ではない。** 年ごとの表を並べ、段差があれば止めて報告する（閾値も候補も見ない）。
// 読み込みは openAccess（S2）→ loadDays → assertComplete（共通の決まり v4 3章）。結果はログに出す（成果物はリポジトリに入れない）。
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { assertComplete, fingerprint, loadDays, openAccess } from "../wpe-common/access";
import { delta, obsSeries, type Obs } from "./lib";

const dir = process.argv[2] ?? "research/wpe-humidity/data";
const access = openAccess({ repo: ".", study: "research/wpe-humidity/study.json", stage: "S2" });
const T = access.study.elements.humidity.tuning;
const days = loadDays(dir, { humidity: "humidity", temp: "temp" }, access);
assertComplete(days, T.from, T.to, ["humidity", "temp"]);
console.log(`研究 ${access.study.study}・段階 ${access.stage}・コミット ${access.record.commit}・設定の変更なし ${access.record.studyClean}`);
console.log(`期間 ${T.from}〜${T.to}・日数 ${days.size}・入力の指紋 ${fingerprint([...days].map(([d, v]) => [d, v]))}`);

const years = [2016, 2017, 2018, 2019, 2020, 2021, 2022];
const pct = (xs: number[], p: number) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round((p / 100) * (s.length - 1))))];
};
const f1 = (x: number) => (Number.isFinite(x) ? (Math.round(x * 10) / 10).toFixed(1) : "—");
const share = (k: number, n: number) => (n ? `${f1((100 * k) / n)}%` : "—");
const row = (cells: (string | number)[]) => console.log(`| ${cells.join(" | ")} |`);
const head = (cells: string[]) => (row(cells), row(cells.map(() => "---")));

// 取得の記録（日の数）
console.log("\n## 0. 取得の記録（日）");
head(["年", "取れた", "行が0", "取れなかった"]);
for (const y of years) {
  const ds = [...days].filter(([d]) => d.startsWith(`${y}`));
  row([y, ds.filter(([, v]) => v.fetch === "ok").length, ds.filter(([, v]) => v.fetch === "empty").length, ds.filter(([, v]) => v.fetch === "failed").length]);
}

// 2・3. 刻みと品質（元の文字から）
console.log("\n## 2・3. 表記の刻みと品質（湿度の元の文字、時刻の数）");
head(["年", "時刻", "正常", "小数あり", "準正常 )", "資料不足 ]", "疑問値 #", "× ///", "空欄・--", "範囲の外"]);
for (const y of years) {
  let n = 0, ok = 0, dec = 0, par = 0, ins = 0, dou = 0, x = 0, blank = 0, out = 0;
  for (const [d, v] of days) {
    if (!d.startsWith(`${y}`) || v.fetch !== "ok") continue;
    for (const r of v.rows) {
      const s = (r.raw.humidity ?? "").trim();
      n++;
      if (s.includes(")")) par++;
      else if (s.includes("]")) ins++;
      else if (s.includes("#")) dou++;
      else if (/×|\/\/\//.test(s)) x++;
      else if (s === "" || s === "--") blank++;
      else {
        const v2 = Number(s);
        if (!Number.isFinite(v2)) x++;
        else if (v2 < 0 || v2 > 100) out++;
        else (ok++, s.includes(".") && dec++);
      }
    }
  }
  row([y, n, ok, dec, par, ins, dou, x, blank, out]);
}

// 観測の並び（範囲の外の値はここで止まる：rhOf）
const obs = obsSeries(days, T.from, T.to);
const byYear = (y: number) => obs.filter((o) => o.date.startsWith(`${y}`));

// 4. 湿度の水準（年ごとの分位点。同じ月での比べは月ごとの中央値）
console.log("\n## 4. 湿度の水準（年ごと、%）");
head(["年", "数", "10%点", "中央値", "90%点"]);
for (const y of years) {
  const v = byYear(y).flatMap((o) => (o.rh == null ? [] : [o.rh]));
  row([y, v.length, pct(v, 10), pct(v, 50), pct(v, 90)]);
}
console.log("\n月ごとの中央値（%）");
head(["年", ...Array.from({ length: 12 }, (_, i) => `${i + 1}月`)]);
for (const y of years)
  row([y, ...Array.from({ length: 12 }, (_, m) => pct(byYear(y).filter((o) => Number(o.date.slice(5, 7)) === m + 1 && o.rh != null).map((o) => o.rh!), 50))]);
console.log("\n同じ時刻（14時・5時）の、月ごとの中央値の年の幅（7年の最大 − 最小、%）");
head(["時刻", ...Array.from({ length: 12 }, (_, i) => `${i + 1}月`)]);
for (const h of [14, 5])
  row([
    `${h}時`,
    ...Array.from({ length: 12 }, (_, m) => {
      const meds = years.map((y) => pct(byYear(y).filter((o) => o.n === h && Number(o.date.slice(5, 7)) === m + 1 && o.rh != null).map((o) => o.rh!), 50));
      return Math.max(...meds) - Math.min(...meds);
    }),
  ]);

// 5. 飽和の近く
console.log("\n## 5. 飽和の近く（年ごと、使える時刻に対する割合）");
head(["年", "90% 以上", "95% 以上", "100%", "30% 未満"]);
for (const y of years) {
  const v = byYear(y).flatMap((o) => (o.rh == null ? [] : [o.rh]));
  row([y, share(v.filter((x) => x >= 90).length, v.length), share(v.filter((x) => x >= 95).length, v.length), share(v.filter((x) => x === 100).length, v.length), share(v.filter((x) => x < 30).length, v.length)]);
}

// 6. 短い時間の変化（閾値は決めない。分布の形が年で変わらないかだけを見る）
console.log("\n## 6. 1・2・3 時間の差の分布（年ごと、パーセントポイント）。閾値は決めない");
head(["幅", "年", "組", "1%点", "5%点", "中央値", "95%点", "99%点", "|差|=0 の割合"]);
for (const w of [1, 2, 3])
  for (const y of years) {
    const ds: number[] = [];
    obs.forEach((b, i) => {
      if (i < w || !b.date.startsWith(`${y}`)) return;
      const d = delta(obs[i - w], b);
      if (d != null) ds.push(d);
    });
    row([`${w}時間`, y, ds.length, pct(ds, 1), pct(ds, 5), pct(ds, 50), pct(ds, 95), pct(ds, 99), share(ds.filter((d) => d === 0).length, ds.length)]);
  }

// 7. 時刻の続き方
console.log("\n## 7. 同じ値の続き方と、観測の抜け（年ごと）");
head(["年", "使えない時刻", "同じ値が6回以上続いた回数", "いちばん長い続き", "そのうち 100% の続き"]);
for (const y of years) {
  const o = byYear(y);
  let miss = 0, runs6 = 0, longest = 0, longest100 = 0, run = 1;
  for (let i = 0; i < o.length; i++) {
    if (o[i].rh == null) {
      miss++;
      run = 1;
      continue;
    }
    if (i > 0 && o[i - 1].rh != null && o[i - 1].rh === o[i].rh) run++;
    else {
      if (run >= 6) runs6++;
      run = 1;
    }
    if (run > longest) longest = run;
    if (o[i].rh === 100 && run > longest100) longest100 = run;
  }
  if (run >= 6) runs6++;
  row([y, miss, runs6, longest, longest100]);
}

// 参考（S1 2-2）：0℃ 以下の時刻の割合（Magnus を水の上で使うことの確かめ）
const temps = (o: Obs[]) => o.flatMap((x) => (x.temp == null ? [] : [x.temp]));
const all = temps(obs);
console.log(`\n参考：気温 0℃ 以下の時刻 ${share(all.filter((t) => t <= 0).length, all.length)}（${all.filter((t) => t <= 0).length} / ${all.length}）`);

// 日別の表の欄（12/6 渡辺さん：列が無いことと空欄を分ける）。取得の前に見出しを確かめるようにした（#810）が、すでに取った物も
// 空欄の数を数えて確かめる（列が無かったなら、その月の全部の日が空欄になる）。許された日だけ数える。
console.log("\n## 8. 日別の表の欄の空欄（日の数）");
head(["年", "日", "湿度 平均", "湿度 最小", "最高気温", "最低気温", "降水量", "日照", "最大風速"]);
for (const f of readdirSync(dir).filter((x) => /^kochi-\d{4}\.json$/.test(x)).sort()) {
  const data = JSON.parse(readFileSync(join(dir, f), "utf-8")) as { year: number; daily?: Record<string, Record<string, string | null>> };
  const ds = Object.entries(data.daily ?? {}).filter(([d]) => access.allowed("humidity", d));
  const blank = (k: string) => ds.filter(([, v]) => v[k] == null || v[k] === "").length;
  row([data.year, ds.length, blank("humidity"), blank("humidityMin"), blank("max"), blank("min"), blank("rain"), blank("sun"), blank("windMax")]);
}
