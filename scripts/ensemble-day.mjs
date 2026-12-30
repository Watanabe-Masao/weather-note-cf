// アンサンブルの1日分の材料：どの返事を使うか、1本ずつの最高、広がり、採点（research/ensemble-miss/kimekata.md「1日分の材料」）。
// 毎日の採点表（scripts/score.mjs）と、段2（research/ensemble-miss）が同じ物を読む。値だけを受け取り、控えにも通信にも触らない。
// ※ ここでの「何日前」は L。対象日 D の L 日前の 19:00:00（日本時間）までに受け取り終えた返事だけを使う。

/** モデルと本数（worker/src/missMaterials.ts の ENSEMBLE_MODELS と同じ。test/ensemble-day.test.ts が照らす）。 */
export const MODELS = { ecmwf_ifs025_ensemble: 51, ncep_gefs025: 31, icon_global_eps: 40 };

export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const deadlineOf = (day, lead) => Date.parse(`${addDays(day, -lead)}T19:00:00+09:00`);

/** 対象日の1〜24時（24時は次の日の0時）。 */
export const hoursOf = (day) => [...Array.from({ length: 23 }, (_, i) => `${day}T${String(i + 1).padStart(2, "0")}:00`), `${addDays(day, 1)}T00:00`];

const line = (model, i) => (i ? `temperature_2m_member${String(i).padStart(2, "0")}_${model}` : `temperature_2m_${model}`);

/** 1本ずつの、対象日の最高。122本の24時刻が全部そろわなければ、足りない物の名前（missing）を返す。埋めない。 */
export function maxesOf(body, day) {
  const h = body?.hourly ?? {};
  const time = h.time ?? [];
  if (body?.utc_offset_seconds !== 32_400) return { missing: "日本時間でない" };
  const at = time.indexOf(hoursOf(day)[0]);
  if (at < 0 || !hoursOf(day).every((t, i) => time[at + i] === t)) return { missing: "時刻の並び" };
  const maxes = {};
  for (const [model, n] of Object.entries(MODELS)) {
    maxes[model] = [];
    for (let i = 0; i < n; i++) {
      const key = line(model, i);
      if (body.hourly_units?.[key] !== "°C") return { missing: `${key} の単位` };
      const v = (h[key] ?? []).slice(at, at + 24);
      if (v.length !== 24 || !v.every(Number.isFinite)) return { missing: `${key} の欠け` };
      maxes[model].push(Math.max(...v));
    }
  }
  return { maxes };
}

/**
 * 使う返事を1つ選ぶ：18時の回（18:00〜19:00 に始めた物）のうち、締め切りまでに受け取り終え、全部そろった最新。無ければ12時の回。
 * replies は { at: "2026-12-28T18:00"（始めた時刻、日本時間）, receivedAt: UTC ISO か null, sha256, body }。違う返事の値は継ぎ足さない。
 */
export function pickReply(replies, day, lead) {
  const from = addDays(day, -lead);
  const limit = deadlineOf(day, lead);
  const why = [];
  for (const [slot, a, b] of [["18時", "18:00", "19:00"], ["12時", "12:00", "17:59"]]) {
    const mine = replies.filter((r) => r.at >= `${from}T${a}` && r.at <= `${from}T${b}`).sort((x, y) => (Date.parse(y.receivedAt ?? 0) || 0) - (Date.parse(x.receivedAt ?? 0) || 0));
    if (!mine.length) why.push(`${slot}の回が無い`);
    for (const r of mine) {
      const got = Date.parse(r.receivedAt ?? "");
      if (!Number.isFinite(got)) why.push(`${slot}：受け取った時刻の記録が無い`);
      else if (got > limit) why.push(`${slot}：締め切りのあとに届いた`);
      else {
        const m = maxesOf(r.body, day);
        if (m.maxes) return { reply: r, slot, maxes: m.maxes };
        why.push(`${slot}：${m.missing}`);
      }
    }
  }
  return { why: why.join("／") };
}

export const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length;
/** 広がり：標準偏差（本数で割る）。 */
export const spread = (x) => Math.sqrt(mean(x.map((v) => (v - mean(x)) ** 2)));
/** 3つのモデルを同じ重みで平均した広がり（段2の「アンサンブルの割れ」）。 */
export const meanSpread = (maxes) => mean(Object.keys(MODELS).map((m) => spread(maxes[m])));

/** 並べた値の p の位置（間は直線でつなぐ）。 */
export function quantile(x, p) {
  const s = [...x].sort((a, b) => a - b);
  const k = (s.length - 1) * p;
  const i = Math.floor(k);
  return s[i] + (k - i) * (s[Math.min(i + 1, s.length - 1)] - s[i]);
}

/** CRPS：外れの平均から、本数どうしの離れの平均の半分を引いた物（℃。小さいほどよい）。 */
export function crps(x, actual) {
  let apart = 0;
  for (const a of x) for (const b of x) apart += Math.abs(a - b);
  return mean(x.map((v) => Math.abs(v - actual))) - apart / (2 * x.length ** 2);
}

/** 幅に対して、実際がどこにあったか。端ちょうどは「中」。 */
export const sideOf = (lo, hi, actual) => (actual < lo ? "下" : actual > hi ? "上" : "中");

export const BANDS = [50, 80, 90];
/** 1つのモデルの採点。 */
export function scoreOf(x, actual) {
  const bands = BANDS.map((b) => {
    const lo = quantile(x, (1 - b / 100) / 2);
    const hi = quantile(x, 1 - (1 - b / 100) / 2);
    return { band: b, lo, hi, side: sideOf(lo, hi, actual) };
  });
  return { n: x.length, center: mean(x), spread: spread(x), miss: mean(x) - actual, bands, crps: crps(x, actual) };
}
