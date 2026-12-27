// きのうの振り返りの記事を機械で確かめる部品（決まりの正本：docs/lookback.md 2-2章「機械で確かめる物」）。
// 試験から読めるように、本体（scripts/lookback-check.mjs）とは別のファイルに置く。
// 結果は 2 段：「落ち」（fail：書く役へ戻す）と「要確認」（warn：機械では決められない。レビュー役が見る）。

import { checkValues } from "./lookback-check-values.mjs";

export const NUM = /\d+(?:\.\d+)?/g;
/** 材料の .txt から、次の日の値の行（あとから足す一行と、「これからへ」に引く次の朝の予報）を除いた物。本文の数と引用は、これと照らす。 */
export const bodyMaterial = (text) => text.split("\n").filter((l) => !/^(?:あとから足す一行|次の朝の予報)/.test(l)).join("\n");
export const zen = (s) => String(s).replace(/[０-９．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

/** 記事の文を、所ごとに取り出す（画面に出ない view と、式の calc は入れない）。 */
export function textsOf(a) {
  const out = [];
  const push = (where, t) => { if (t) out.push({ where, text: zen(t) }); };
  push("title", (a.title ?? []).join(""));
  (a.hero ?? []).forEach((t, i) => push(`hero[${i}]`, t));
  push("lead", a.lead);
  (a.s ?? []).forEach((s, i) => { push(`s[${i}].h`, s.h); (s.p ?? []).forEach((p, j) => push(`s[${i}].p[${j}]`, p)); if (s.tbl) push(`s[${i}].tbl`, [s.tbl.h, ...(s.tbl.cols ?? []), ...(s.tbl.rows ?? []).flat(), s.tbl.note ?? ""].join(" ")); });
  if (a.k) {
    push("k.title", (a.k.title ?? []).join(""));
    (a.k.pair ?? []).forEach((p, i) => push(`k.pair[${i}]`, p.join(" ")));
    push("k.line", a.k.line);
  }
  if (a.yo) {
    (a.yo.hero ?? []).forEach((t, i) => push(`yo.hero[${i}]`, t));
    push("yo.lead", a.yo.lead);
    (a.yo.s ?? []).forEach((s, i) => { push(`yo.s[${i}].h`, s.h); (s.p ?? []).forEach((p, j) => push(`yo.s[${i}].p[${j}]`, p)); });
  }
  push("chart.cap", a.chart?.cap);
  (a.sou ?? []).forEach((t, i) => push(`sou[${i}]`, t));
  push("end", a.end);
  push("no", a.no);
  return out;
}

/** 材料の 1 枚にある数の集まり。 */
export function numbersOf(material) {
  return new Set((zen(material).match(NUM) ?? []).map(Number));
}

/**
 * 材料の行を、数の照らしで使える範囲に分ける。「周り 〈地点〉」「上空 〈地点〉」の行の数は、その名前を書いた文だけが使える
 * （高知の値として書いてしまう取り違えを、機械で拾う）。「データ」の行の数は、手元に何があるかの説明で、天気の値ではない。
 */
export function scopedNumbers(material) {
  const own = [];
  const places = [];
  for (const l of zen(material).split("\n")) {
    if (/^データ /.test(l)) continue;
    // 雨雲の機械の読みは、雨雲のことを書いた文だけが使える（km や段の数を、気温や雨の量の数として通さない）
    if (/^雨雲の機械の読み/.test(l)) { places.push({ names: ["雨雲", "雨の域", "レーダー"], nums: numbersOf(l) }); continue; }
    if (/^雨の量の機械の読み/.test(l)) { places.push({ names: ["解析雨量", "雨の量"], nums: numbersOf(l) }); continue; }
    // 警報・注意報の時刻は、警報や注意報のことを書いた文だけが使える
    if (/^警報 /.test(l)) { places.push({ names: ["警報", "注意報", "注意情報", "台風"], nums: numbersOf(l) }); continue; }
    // 海面水温の数は、「海面水温」と書いた文だけが使える（高知の気温として通さない。「水温」と縮めた文も通さない）
    if (/^海 /.test(l)) { places.push({ names: ["海面水温"], nums: numbersOf(l) }); continue; }
    const m = l.match(/^(?:周り|上空) ([^\s（：:]+)(.*)$/);
    if (!m) { own.push(l); continue; }
    places.push({ names: m[1] === "高知の真上" ? ["真上", "上空"] : [m[1]], nums: numbersOf(m[2]) });
  }
  const base = numbersOf(own.join("\n"));
  return (text) => new Set([...base, ...places.filter((p) => p.names.some((n) => text.includes(n))).flatMap((p) => [...p.nums])]);
}

/**
 * 式の検算。calc の 1 行は「〈値〉：〈式〉」。式が「a−b」「a÷b＝c」のように四則だけなら計算し直す。
 * 文で書いた式（「…から…まで12時間」など）は検算できないので「要確認」。
 * 返すのは { label, value, ok, got? , kind }。kind は "calc"（検算した）か "prose"（文の式）。
 */
export function calcOf(line) {
  const s = zen(line);
  const i = s.search(/[：:]/);
  if (i < 0) return { label: s, value: null, ok: false, kind: "shape" };
  const label = s.slice(0, i);
  const labelNums = (label.match(NUM) ?? []).map(Number);
  const near = (a, b) => Math.abs(a - b) < 0.051 || (Number.isInteger(b) && Math.abs(Math.round(a) - b) < 1e-9);
  // 式は「、」で並べてよい。数でない言葉だけのかっこ（「（1時から7時）」など）は説明として外す。
  const pieces = s.slice(i + 1).split("、").map((x) => x.replace(/[（(][^（()）]*[^\d.+\-−ー–＋×÷*/＝=\s][^（()）]*[）)]/g, "").trim()).filter(Boolean);
  const res = [];
  for (const piece of pieces) {
    const eq = piece.split(/[＝=]/);
    if (eq.length > 2) return { label, value: null, ok: true, kind: "prose", labelNums };
    const stated = eq.length === 2 ? Number((eq[1].match(NUM) ?? [])[0]) : null;
    const js = eq[0].trim().replace(/[−ー–]/g, "-").replace(/＋/g, "+").replace(/×/g, "*").replace(/÷/g, "/").replace(/（/g, "(").replace(/）/g, ")").replace(/\s+/g, "");
    if (!/^[\d.+\-*/()]+$/.test(js) || !/\d[+\-*/]/.test(js)) return { label, value: labelNums[0] ?? null, ok: true, kind: "prose", labelNums };
    let got;
    try { got = Function(`"use strict";return (${js})`)(); } catch { return { label, value: null, ok: false, kind: "shape", labelNums }; }
    if (!Number.isFinite(got)) return { label, value: null, ok: false, kind: "shape", labelNums };
    // 書かれた結果（＝のあと）があれば、それと合うか。無ければ、見出しの数のどれかと合うか（0.1 に丸めて。割合は 100 倍も見る）。
    const target = stated != null && !Number.isNaN(stated) ? [stated] : labelNums;
    const ok = target.length === 0 || target.some((t) => near(Math.abs(got), t) || near(Math.abs(got) * 100, t));
    res.push({ got, ok });
  }
  if (!res.length) return { label, value: null, ok: false, kind: "shape", labelNums };
  return { label, value: res.find((r) => !r.ok)?.got ?? res[0].got, ok: res.every((r) => r.ok), kind: "calc", labelNums };
}

/**
 * 上の段が主役にした要素（気温・日差し・雨のほか）。主役＝題・hero・最初の画面・節の見出しに出る、または本文（lead と節）に 2 回以上出る。
 * 画面は、ここで返した要素を必ず図に出す（docs/lookback.md 9章「主役の要素は必ず図に出る」）。
 * 返すのは "hum"（湿度）・"pres"（気圧）・"wind"（風）・"dew"（露点・水蒸気）の並び。
 */
export const ELEMENTS = { hum: /湿度/g, pres: /気圧/g, wind: /風/g, dew: /露点|水蒸気/g };
export function elementsOf(a) {
  const head = [(a.title ?? []).join(""), (a.hero ?? []).join(""), ...(a.s ?? []).map((s) => s.h ?? ""), a.k ? [(a.k.title ?? []).join(""), (a.k.pair ?? []).flat().join(""), a.k.line ?? ""].join("") : ""].join("\n");
  const body = [a.lead ?? "", ...(a.s ?? []).flatMap((s) => s.p ?? [])].join("\n");
  const n = (t, re) => (zen(t).match(re) ?? []).length;
  return Object.entries(ELEMENTS).filter(([, re]) => n(head, re) >= 1 || n(body, re) >= 2).map(([k]) => k);
}

export const BANNED = [
  [/ふつう/, "「ふつう」は使わない"],
  [/平年/, "「平年」は使わない"],
  [/予報官/, "予報官がどう考えたかは書かない"],
  [/→/, "矢印は使わない"],
];
const LATER = /(はじめて|初めて|ぶり|番目|この(?:月|冬|秋|\d+月)(?:に入って|で)|今季|この冬いちばん)/;
const EXTREME_AT = /\d+時(?:に|の)[^。、]{0,10}(?:が)?(?:一日の|この日の)?(?:最高|最低)(?:気温)?(?:でした|です|を記録|が出|となり)/;
const DRY = /(乾いた|乾燥|湿った空気|湿りが)/;
export const KINDS = ["時間", "速さ", "続き", "順序", "対照", "非対称", "意外", "季節", "予報", "連続"];

/**
 * 記事 1 本を確かめる。
 * @param a 記事（JSON）
 * @param material 材料の 1 枚（文字）
 * @param ledger 目線の台帳の行 [{date, kind}]（この日より前の日も入っていてよい）
 * @param data 材料の JSON（あれば、後の日・露点・欠け・対象時間を値で確かめる。無ければ、後の日と露点は言葉だけの印）
 */
export function checkArticle(a, material, ledger = [], data = null) {
  const fail = [], warn = [];
  const F = (rule, where, msg) => fail.push({ rule, where, msg });
  const W = (rule, where, msg) => warn.push({ rule, where, msg });

  // 形
  for (const k of ["date", "view", "title", "hero", "lead", "s", "yo", "end", "calc"]) if (a[k] == null) F("形", k, "欄が無い");
  if (Array.isArray(a.title) && a.title.length !== 2) F("形", "title", `2行のはずが ${a.title.length} 行`);
  if (Array.isArray(a.hero) && a.hero.length !== 4) F("形", "hero", `4つのはずが ${a.hero.length}`);
  if (a.k == null) W("形", "k", "最初の画面（k）が無い");
  else {
    if ((a.k.title ?? []).length !== 2) F("形", "k.title", "2行のはず");
    if ((a.k.pair ?? []).length !== 2) F("形", "k.pair", "2つのはず");
    if (!a.k.line) F("形", "k.line", "1文が無い");
  }
  // 天気図を載せるなら、時刻と、図を読んだ一文が要る。読んだ内容は材料の控えにも書く（数の照らしが見る）。
  if (a.chart != null) {
    if (!Array.isArray(a.chart.t) || !a.chart.t.length || a.chart.t.some((t) => !/^(03|06|09|12|15|18|21)$/.test(t))) F("形", "chart.t", "天気図の時刻は 03・06・09・12・15・18・21 のどれか");
    if (!a.chart.cap) F("形", "chart.cap", "天気図を読んだ一文が無い");
    if (material != null && !/^天気図（/m.test(material)) F("図", "chart", "天気図を読んだ内容が、材料の控えに無い");
  }
  // 目線の種類：view の頭（「種類：一言」）。無ければ台帳のこの日の行。
  let kind = String(a.view ?? "").split(/[：:]/)[0].trim();
  if (!KINDS.includes(kind)) {
    const row = ledger.find((r) => r.date === a.date);
    if (row && KINDS.includes(row.kind)) { kind = row.kind; W("形", "view", "「種類：一言」の形でない（種類は台帳から読んだ）"); }
    else { kind = ""; F("形", "view", "目線の種類が、view にも台帳にも無い（10 種類のどれか）"); }
  }
  const upper = [a.lead ?? "", ...(a.s ?? []).flatMap((s) => [s.h ?? "", ...(s.p ?? [])])].join("").length;
  if (a.lead != null && (upper < 350 || upper > 550)) W("字数", "lead+s", `上の段 ${upper} 字（350〜550）`);
  const ns = (a.s ?? []).length;
  if (a.s != null && (ns < 2 || ns > 4)) W("形", "s", `節が ${ns}（2〜4）`);

  const texts = textsOf(a);
  // 禁じた言葉
  for (const t of texts) for (const [re, msg] of BANNED) if (re.test(t.text)) F("言葉", t.where, msg);

  // 式の検算
  const calcNums = new Set();
  (a.calc ?? []).forEach((line, i) => {
    const c = calcOf(line);
    (c.labelNums ?? []).forEach((n) => calcNums.add(n));
    if (c.kind === "shape") F("式", `calc[${i}]`, `式の形が読めない：${line}`);
    else if (c.kind === "prose") W("式", `calc[${i}]`, `文の式は検算できない：${line}`);
    else if (!c.ok) F("式", `calc[${i}]`, `計算し直すと ${Math.round(c.value * 1000) / 1000}：${line}`);
  });

  // 数の照らし
  if (material != null) {
    // 次の日の値は、結び（end）だけが使える。本文の照らしからは外す。
    const all = scopedNumbers(material);
    const body0 = scopedNumbers(bodyMaterial(material));
    const [, mo, dd] = String(a.date ?? "").split("-").map(Number);
    for (const t of texts) {
      // 日付（11/24、12月4日）と「2つ」「1日」のような数え方は、材料の値ではないので外す。
      const have = (t.where === "end" ? all : body0)(t.text);
      const body = t.text.replace(/\d+\/\d+/g, "").replace(/\d+月\d+日|\d+月|\d+日(?!間)/g, "");
      for (const m of body.match(NUM) ?? []) {
        const n = Number(m);
        if (have.has(n) || calcNums.has(n)) continue;
        if (n === mo || n === dd) continue;
        // 「1030hPa台」「14℃台」：その数で始まる値が材料にあればよい。
        if (Number.isInteger(n) && new RegExp(`${m}[^\\d.。、]{0,4}台`).test(body) && [...have].some((h) => Math.floor(h) === n)) continue;
        F("数", t.where, `${m} が材料にも式にも無い（周りの地点・上空の値なら、同じ段落に地点の名前が要る）`);
      }
    }
  } else W("数", "-", "材料の控えが無いので、数を照らしていない");

  // 予報の引用（下の段のかぎかっこは、材料のかぎかっこの中と、空きを除いて一致する）
  if (material != null) {
    // 空きと読点を除いて比べる（発表の言葉は空きで区切られ、記事は読点で区切る）。言葉の一部を引くのはよい。
    const norm = (x) => x.replace(/[\s、，,]+/g, "");
    const quotes = (zen(bodyMaterial(material)).match(/「[^」]*」/g) ?? []).map((q) => norm(q.slice(1, -1)));
    const words = new Set(zen(material).match(/[:：](晴れ|くもり|雨|雪|雨または雪|雪または雨)/g)?.map((w) => w.slice(1)) ?? []);
    const yoTexts = texts.filter((t) => t.where.startsWith("yo."));
    for (const t of yoTexts) for (const q of t.text.match(/「[^」]*」/g) ?? []) {
      const inner = norm(q.slice(1, -1));
      if (!quotes.some((m) => m.includes(inner)) && !words.has(inner)) F("引用", t.where, `「${inner}」が材料の言葉と一致しない`);
    }
  }

  // 機械では決められない物（印を付けて、レビュー役へ）
  for (const t of texts) {
    if (!data && t.where !== "end" && LATER.test(t.text)) W("後の日", t.where, `「${t.text.match(LATER)[0]}」：その日までの値だけで成り立つか`);
    if (!t.where.startsWith("sou") && EXTREME_AT.test(t.text)) W("毎正時", t.where, `極値の時刻を言い切っていないか：${t.text.match(EXTREME_AT)[0]}`);
    if (!data && DRY.test(t.text)) W("露点", t.where, `「${t.text.match(DRY)[0]}」：露点・水蒸気圧も同じ向きか`);
  }

  if (data) {
    const v = checkValues(a, data, texts);
    fail.push(...v.fail);
    warn.push(...v.warn);
  }

  // 説明と図がつながっているか。図に出す要素（rows）は、書く役が 1 本ごとに選ぶ。機械は抜けを拾う網：
  // 本文が主役にした要素が rows に無ければ落とす。rows にあるのに本文に出てこない要素は印。材料に毎時の値が無い要素は図に出せないので落とす。
  {
    const name = { hum: "湿度", pres: "気圧", wind: "風", dew: "露点" }, col = { hum: "湿度", pres: "気圧", wind: "風速", dew: "露点" };
    const rows = a.rows ?? [], main = elementsOf(a);
    for (const e of rows) if (!(e in name)) F("形", "rows", `図の段「${e}」は hum・dew・pres・wind のどれか`);
    for (const e of main) if (!rows.includes(e)) F("図", "rows", `本文が主役にした「${name[e]}」が、図に無い`);
    const all = texts.map((t) => t.text).join("\n");
    for (const e of rows) if (e in name && !new RegExp(ELEMENTS[e].source).test(all)) W("図", "rows", `図に「${name[e]}」があるのに、本文に出てこない`);
    if (material != null) {
      const header = zen(material).split("\n").filter((l) => /^時[\s　]/.test(l)).join(" ");
      for (const e of rows) if (e in name && !header.includes(col[e])) F("図", "rows", `「${name[e]}」の毎時の値が材料に無い（図に出せない）`);
    }
    for (const [i, sec] of (a.s ?? []).entries()) if (sec.tbl && (!sec.tbl.h || !Array.isArray(sec.tbl.cols) || !(sec.tbl.rows ?? []).every((r) => r.length === sec.tbl.cols.length))) F("形", `s[${i}].tbl`, "表は、題・列の名前・列の数がそろった行が要る");
  }

  // 芯は天気と空：書き出しと最初の画面に、空の言葉（晴れ・くもり・雨・雪・雷・日が差す・雲）が無ければ印。
  {
    const SKY = /晴|くもり|曇|雨|雪|雷|霧|日が差|日がかげ|雲/;
    if (a.lead != null && !SKY.test(a.lead)) W("天気", "lead", "書き出しに、空と天気の言葉が無い");
    if (a.k && !SKY.test([(a.k.title ?? []).join(""), a.k.line ?? "", (a.k.pair ?? []).flat().join("")].join(""))) W("天気", "k", "最初の画面に、空と天気の言葉が無い");
  }

  // 目線の重なり（直近 7 日）
  if (a.date && kind) {
    const d0 = Date.parse(a.date);
    const near = ledger.filter((r) => { const d = Date.parse(r.date); return d < d0 && d0 - d <= 7 * 864e5 && r.kind === kind; });
    if (near.length) W("目線", "view", `「${kind}」は直近7日に ${near.map((r) => r.date).join("・")} で使った`);
  }
  return { date: a.date, fail, warn };
}
