// きのうの振り返りの記事（form 2、docs/lookback.md 3 章）を機械で確かめる。前の構成（form 1）は lookback-check-lib.mjs。
// 結果は 2 段：「落ち」（fail：書く役へ戻す）と「要確認」（warn：機械では決められない。レビュー役が見る）。
// 考え方（2026-12-26 渡辺さん「おすすめで」）：字数の線は本文全体に 1 つ。欄ごとの目安は、超えた所をまとめて 1 行の印にする。
// 機械で確かめられない数（根拠の控えにあって、材料の 1 枚に無い数）も、1 記事 1 行の印にまとめる。
import { BANNED, bodyMaterial, KINDS, NUM, numbersOf, zen } from "./lookback-check-lib.mjs";
import { sketchMapOf, SKETCH_MAP_VIEWS } from "./lookback-sketch-map.mjs";
import { checkFigs } from "./lookback-check-figs.mjs";
import { checkValues } from "./lookback-check-values.mjs";
import { FIG_GAINS, hasFig, prevOf, SIDE_FIGS } from "./lookback-wire-lib.mjs";

/** 支える図を選んだわけ（why）の字数の上限。 */
const SIDE_FIG_WHY = 80;

/** 位置の線の色の名前（shared/lookback.ts の LOOKBACK_TONES と同じ。同じであることは試験が見張る）。 */
export const POS_TONES = ["hot", "cold", "sun", "rain"];

/** アプリの画面の形の上限（shared/lookback.ts の LOOKBACK_LIMITS と同じ数。同じであることは試験が見張る）。 */
export const SCREEN_LIMITS = {
  title: 40, lead: 160, pos: 100, posCap: 80, posDays: 120, posRank: 160, posMarks: 4,
  findH: 40, findP: 200, findPs: 3, note: 160, figCols: 6, figRows: 12, figParts: 3, figItems: 3, cell: 60,
  flowH: 30, flowP: 260, flows: 4,
  forecastText: 200, forecastP: 280,
  thinkingQ: 50, thinking: 260,
  sketchH: 560, sketchItems: 160, sketchText: 40, sketchPath: 600, sketchLand: 8000, sketchAlt: 120, sketchNotes: 3, sketchNote: 80,
  aheadWrote: 20, aheadK: 12, aheadW: 20, aheadP: 90, aheadFacts: 4, aheadNote: 260,
  after: 200, memo: 200, memos: 16, model: 40,
};

/** 本文全体の字数の線（題・見出し・根拠の控えは数えない）。仮の数：4 本の見本が 1,080〜1,220 字、「これからへ」（所感と位置）で 300 字ほど。 */
export const BODY_MAX = 1600;
/** 欄ごとの目安（書くときの線。超えても落とさず、まとめて 1 行の印）。 */
export const GUIDE = { view: 40, title: 22, lead: 90, pos: 60, findH: 24, findP: 120, note: 90, flowH: 16, flowP: 150, yoP: 160, souQ: 30, sou: 150, memo: 110, end: 110, aheadP: 60, aheadNote: 160 };

/** 本文（読者がふつうに読む所）。根拠の控え（memo）と view は入れない。 */
export function bodyOf(a) {
  const sou = a.sou && typeof a.sou === "object" ? [a.sou.idea, a.sou.against, a.sou.unknown] : [];
  const ahead = a.ahead && typeof a.ahead === "object" ? [...(Array.isArray(a.ahead.facts) ? a.ahead.facts.map((f) => f?.p) : []), a.ahead.note] : [];
  return [a.lead, a.pos, ...(a.find?.p ?? []), a.find?.note, ...(a.flow ?? []).map((f) => f.p), a.yo?.p, ...sou, ...ahead, a.end].filter((t) => typeof t === "string");
}

/** 記事の文を、所ごとに取り出す（画面に出ない view は入れない）。 */
export function textsOf2(a) {
  const out = [];
  const push = (where, t) => { if (typeof t === "string" && t) out.push({ where, text: zen(t) }); };
  push("title", a.title);
  push("lead", a.lead);
  push("pos", a.pos);
  push("find.h", a.find?.h);
  (a.find?.p ?? []).forEach((t, i) => push(`find.p[${i}]`, t));
  push("find.note", a.find?.note);
  const fig = a.find?.fig;
  if (fig?.kind === "table") push("find.fig", [...(fig.cols ?? []), ...(fig.rows ?? []).flat()].join(" "));
  // 分けた量の hours（時間の長さ）は数え方なので、数の照らしに入れない（量は、材料の値で別に確かめる）。
  if (fig?.kind === "split") push("find.fig", (fig.parts ?? []).map((p) => `${p.label} ${p.v}`).join(" "));
  if (fig?.kind === "points") push("find.fig", (fig.items ?? []).map((p) => `${p.label} ${p.from} ${p.fromLabel} ${p.to} ${p.toLabel}`).join(" "));
  (a.flow ?? []).forEach((f, i) => { push(`flow[${i}].h`, f.h); push(`flow[${i}].p`, f.p); });
  push("yo.p", a.yo?.p);
  if (a.sou && typeof a.sou === "object") for (const k of ["q", "idea", "against", "unknown"]) push(`sou.${k}`, a.sou[k]);
  (a.memo ?? []).forEach((t, i) => push(`memo[${i}]`, t));
  // 気象庁の予報の引用（ahead.fc）は発表の言葉なので、ここには入れない（数の照らし・言葉の検査の外。発表との照らしはレビュー役）。
  if (a.ahead && typeof a.ahead === "object") {
    push("ahead.wrote", a.ahead.wrote);
    (Array.isArray(a.ahead.facts) ? a.ahead.facts : []).forEach((f, i) => push(`ahead.facts[${i}]`, [f?.k, f?.w, f?.p].filter((x) => typeof x === "string").join(" ")));
    push("ahead.note", a.ahead.note);
  }
  push("end", a.end);
  return out;
}

/** 画面の形の上限を超える所（超えると、アプリが記事を受け取らない）。 */
export function screenLimitsOf2(a) {
  const L = SCREEN_LIMITS, out = [];
  const long = (where, text, max) => { if (typeof text === "string" && text.length > max) out.push({ where, msg: `${text.length} 字（画面の上限 ${max} 字）` }); };
  const many = (where, list, max) => { if (Array.isArray(list) && list.length > max) out.push({ where, msg: `${list.length} 個（画面の上限 ${max} 個）` }); };
  long("title", a.title, L.title); long("lead", a.lead, L.lead); long("pos", a.pos, L.pos);
  long("find.h", a.find?.h, L.findH); many("find.p", a.find?.p, L.findPs);
  (a.find?.p ?? []).forEach((t, i) => long(`find.p[${i}]`, t, L.findP));
  long("find.note", a.find?.note, L.note);
  const fig = a.find?.fig;
  if (fig?.kind === "table") { many("find.fig.cols", fig.cols, L.figCols); many("find.fig.rows", fig.rows, L.figRows); [...(fig.cols ?? []), ...(fig.rows ?? []).flat()].forEach((c) => long("find.fig", c, L.cell)); }
  if (fig?.kind === "split") many("find.fig.parts", fig.parts, L.figParts);
  if (fig?.kind === "points") many("find.fig.items", fig.items, L.figItems);
  many("flow", a.flow, L.flows);
  (a.flow ?? []).forEach((f, i) => { long(`flow[${i}].h`, f.h, L.flowH); long(`flow[${i}].p`, f.p, L.flowP); });
  long("yo.p", a.yo?.p, L.forecastP);
  if (a.sou && typeof a.sou === "object") { long("sou.q", a.sou.q, L.thinkingQ); for (const k of ["idea", "against", "unknown"]) long(`sou.${k}`, a.sou[k], L.thinking); }
  if (a.ahead && typeof a.ahead === "object") {
    long("ahead.wrote", a.ahead.wrote, L.aheadWrote); long("ahead.note", a.ahead.note, L.aheadNote); many("ahead.facts", a.ahead.facts, L.aheadFacts);
    (Array.isArray(a.ahead.facts) ? a.ahead.facts : []).forEach((f, i) => { long(`ahead.facts[${i}].k`, f?.k, L.aheadK); long(`ahead.facts[${i}].w`, f?.w, L.aheadW); long(`ahead.facts[${i}].p`, f?.p, L.aheadP); });
    long("ahead.fc.text", a.ahead.fc?.text, L.forecastText);
  }
  long("end", a.end, L.after);
  many("memo", a.memo, L.memos);
  (a.memo ?? []).forEach((t, i) => long(`memo[${i}]`, t, L.memo));
  return out;
}

/** 挿絵の形の種類（shared/lookback.ts の LOOKBACK_SKETCH_SHAPES・LOOKBACK_SKETCH_TEXTS と同じ。同じであることは試験が見張る）。 */
export const SKETCH_SHAPES = ["ground", "sea", "frame", "warm", "cold", "idea", "idea-arrow", "idea-head", "cold-arrow", "cold-head", "rec-box", "rec-arrow", "rec-head", "rec-dot", "rec-line", "plate", "map-sea", "land"];
export const SKETCH_TEXTS = ["head", "label", "num", "warm-t", "cold-t", "ask"];
const SKETCH_W = 320;

/**
 * 挿絵の落ち：形（画面が受け取る形か）と、中身（絵の中の数は、記事の本文にある数だけ。絵が新しい数を言い出さない）。
 * 色・線・字の大きさは絵に書けない（種類だけ）。記録と考えの見分けは種類で付くので、考えの種類の字（warm-t・cold-t・ask）に数を書かない。
 */
export function sketchWhy(a, sk) {
  const L = SCREEN_LIMITS, out = [];
  const n = (x) => typeof x === "number" && Number.isFinite(x);
  if (!sk || typeof sk !== "object" || Array.isArray(sk)) return ["絵の中身が読めない"];
  if (!n(sk.h) || sk.h < 60 || sk.h > L.sketchH) out.push(`高さ（h）は 60〜${L.sketchH}（横幅 ${SKETCH_W} の座標で）`);
  if (typeof sk.alt !== "string" || !sk.alt || sk.alt.length > L.sketchAlt) out.push(`絵を見られない人への一言（alt）が要る（${L.sketchAlt} 字まで）`);
  if (!Array.isArray(sk.items) || sk.items.length < 1 || sk.items.length > L.sketchItems) return [...out, `絵の部品（items）は 1〜${L.sketchItems} 個`];
  if (sk.notes != null && !(Array.isArray(sk.notes) && sk.notes.length <= L.sketchNotes && sk.notes.every((t) => typeof t === "string" && t && t.length <= L.sketchNote))) out.push(`絵の外の事実（notes）は ${L.sketchNotes} 個まで、1 つ ${L.sketchNote} 字まで`);
  if (Object.keys(sk).some((k) => !["h", "alt", "items", "notes"].includes(k))) out.push("絵の欄は h・alt・items・notes だけ（色・線の太さ・字の大きさは書かない）");
  const KEYS = { map: ["t", "v", "x", "y", "w"], path: ["t", "c", "d"], rect: ["t", "c", "x", "y", "w", "h", "r"], circle: ["t", "c", "x", "y", "r"], line: ["t", "c", "x1", "y1", "x2", "y2"], text: ["t", "c", "x", "y", "s", "a"] };
  const inW = (x) => n(x) && x >= -8 && x <= SKETCH_W + 8, inH = (y) => n(y) && y >= -8 && y <= (n(sk.h) ? sk.h : L.sketchH) + 8;
  sk.items.forEach((it, i) => {
    const at = `items[${i}]`;
    if (!it || typeof it !== "object" || !KEYS[it.t]) { out.push(`${at}：形は path・rect・circle・line・text・map だけ`); return; }
    if (it.t === "map") {
      // 地図の下絵：範囲と置き場所だけを書く。陸の形は、送る道具が海岸線から描く。
      if (Object.keys(it).some((k) => !KEYS.map.includes(k))) out.push(`${at}：map に書ける欄は ${KEYS.map.join("・")} だけ`);
      const m = sketchMapOf(it.v, it.x, it.y, it.w);
      if (!m) out.push(`${at}：地図の範囲（v）は ${Object.keys(SKETCH_MAP_VIEWS).join("・")}、置き場所は x・y・w（数）`);
      else if (!(inW(it.x) && inW(it.x + it.w) && inH(it.y) && inH(it.y + m.h))) out.push(`${at}：地図が絵の外に出ている（この範囲と横幅だと、縦は ${m.h}）`);
      else if (!m.land()) out.push(`${at}：この大きさでは陸の線が描けない`);
      return;
    }
    if (it.c === "land" || it.c === "map-sea") { out.push(`${at}：陸と地図の海（land・map-sea）は手で描かない。地図は { t: "map", v, x, y, w } で置く`); return; }
    if (Object.keys(it).some((k) => !KEYS[it.t].includes(k))) out.push(`${at}：${it.t} に書ける欄は ${KEYS[it.t].join("・")} だけ`);
    if (!(it.t === "text" ? SKETCH_TEXTS : SKETCH_SHAPES).includes(it.c)) out.push(`${at}：種類（c）「${it.c}」は無い（${it.t === "text" ? SKETCH_TEXTS.join("・") : SKETCH_SHAPES.join("・")}）`);
    if (it.t === "path" && !(typeof it.d === "string" && it.d && it.d.length <= L.sketchPath && /^[MmLlHhVvCcSsQqTtAaZz0-9 .,-]+$/.test(it.d))) out.push(`${at}：線（d）は、線の命令の字と数だけ、${L.sketchPath} 字まで`);
    if (it.t === "text" && !(typeof it.s === "string" && it.s && it.s.length <= L.sketchText)) out.push(`${at}：字（s）は 1〜${L.sketchText} 字`);
    if (it.t === "text" && it.a != null && !["start", "middle", "end"].includes(it.a)) out.push(`${at}：字のそろえ（a）は start・middle・end`);
    if (it.t === "line" ? !(inW(it.x1) && inW(it.x2) && inH(it.y1) && inH(it.y2)) : it.t !== "path" && !(inW(it.x) && inH(it.y))) out.push(`${at}：絵の外に出ている（横 0〜${SKETCH_W}、縦 0〜h）`);
    if (it.t === "rect" && !(n(it.w) && it.w > 0 && n(it.h) && it.h > 0)) out.push(`${at}：幅と高さが要る`);
    if (it.t === "circle" && !(n(it.r) && it.r > 0 && it.r <= 40)) out.push(`${at}：半径（r）は 40 まで`);
  });
  // 絵の中の数：記事の本文（仮説の節を含む）にある数だけ。こまの見出しの時刻（「1時」など）も本文にある物だけ。
  const body = bodyOf(a).join(" ");
  const have = numbersOf(body);
  for (const [where, t] of [...sk.items.filter((it) => it?.t === "text" && typeof it.s === "string").map((it) => [`「${it.s}」`, it.s]), ...(Array.isArray(sk.notes) ? sk.notes.map((t) => [`絵の外の事実「${t}」`, t]) : [])]) {
    for (const x of numbersOf(String(t))) if (!have.has(x)) out.push(`${where}：数「${x}」が本文に無い（絵は、本文に無い数を言い出さない）`);
  }
  for (const it of sk.items) if (it?.t === "text" && ["warm-t", "cold-t", "ask"].includes(it.c) && /[0-9]/.test(zen(String(it.s ?? "")))) out.push(`「${it.s}」：考えの種類の字（${it.c}）に数を書かない（数は、記録の種類 num で）`);
  if (!sk.items.some((it) => it?.t === "text" && it.c === "num")) out.push("絵の中に記録の数（種類 num）が 1 つも無い（考えだけの絵は置かない。記録を絵に置く）");
  return out;
}

/** 欄ごとの目安を超えた所（「lead 96/90」のような短い言葉の並び）。 */
export function overGuideOf(a) {
  const out = [];
  const over = (where, n, max) => { if (n > max) out.push(`${where} ${n}/${max}`); };
  const len = (t) => (typeof t === "string" ? t.length : 0);
  over("view", len(a.view), GUIDE.view); over("title", len(a.title), GUIDE.title); over("lead", len(a.lead), GUIDE.lead); over("pos", len(a.pos), GUIDE.pos);
  over("find.h", len(a.find?.h), GUIDE.findH); over("find.p", (a.find?.p ?? []).join("").length, GUIDE.findP); over("find.note", len(a.find?.note), GUIDE.note);
  (a.flow ?? []).forEach((f, i) => { over(`flow[${i}].h`, len(f.h), GUIDE.flowH); over(`flow[${i}].p`, len(f.p), GUIDE.flowP); });
  over("yo.p", len(a.yo?.p), GUIDE.yoP);
  if (a.sou && typeof a.sou === "object") { over("sou.q", len(a.sou.q), GUIDE.souQ); for (const k of ["idea", "against", "unknown"]) over(`sou.${k}`, len(a.sou[k]), GUIDE.sou); }
  if (a.ahead && typeof a.ahead === "object") { (Array.isArray(a.ahead.facts) ? a.ahead.facts : []).forEach((f, i) => over(`ahead.facts[${i}].p`, len(f?.p), GUIDE.aheadP)); over("ahead.note", len(a.ahead.note), GUIDE.aheadNote); }
  over("end", len(a.end), GUIDE.end);
  return out;
}

/** 先の天気を言う言葉（独自の予報になる）。「気になっています」「見ておきたい」は所感なので落とさない。 */
export const AHEAD_FORECAST = /でしょう|見込み|なりそう|降りそう|晴れそう|上がりそう|下がりそう|続きそう|予想され|と予想|おそれがあ|可能性が高/;
const FIG_KINDS = ["none", "table", "split", "points"];
// 本文で使わない言葉（form 2 で足した物）。「手元に無い・見ていない」は、記事の置き場の検査（持っている記録の一覧と照らす）が見る。
const BANNED2 = [
  [/毎正時/, "本文では「毎正時」と言わず「1時間ごとの記録」"],
  [/外れ(?:た|まし)|当た(?:った|りまし)/, "予報を「外れた」「当たった」と言わない"],
];
// 「きのう・きょう・あす・けさ」は、同じ文に日付（◯日）を添える（2026-12-26 渡辺さん「来年これを見る人もいます」）。
const RELDAY = /きのう|昨日|おととい|きょう|今日|本日|あす|明日|あした|あさって|けさ|今朝|ゆうべ|昨夜|今夜/;
/** 日付の無い「きのう・きょう…」の文（見つけた言葉を返す。無ければ null）。 */
export function relDayOf(text) {
  for (const sentence of String(text).split(/(?<=。)/)) { const m = sentence.match(RELDAY); if (m && !/\d+日/.test(sentence)) return m[0]; }
  return null;
}
const QUESTION = /[？?]$|なぜ|わけは|どうして|いつ降った/;
/** 日付と数え方を外す（材料の値ではない）。 */
const plain = (t) => t.replace(/\d+\/\d+/g, "").replace(/\d{4}年/g, "").replace(/\d+月\d+日|\d+月|\d+日(?!間)/g, "");

/**
 * form 2 の記事 1 本を確かめる。
 * @param a 記事（JSON）
 * @param material 材料の 1 枚（文字）
 * @param ledger 目線の台帳の行 [{date, kind}]
 * @param data 材料の JSON（あれば、後の日・露点・欠け・発見の図の量を値で確かめる）
 */
export function checkArticle2(a, material, ledger = [], data = null) {
  const fail = [], warn = [];
  const F = (rule, where, msg) => fail.push({ rule, where, msg });
  const W = (rule, where, msg) => warn.push({ rule, where, msg });

  // 形
  for (const k of ["date", "station", "view", "title", "lead", "find", "flow", "yo", "memo"]) if (a[k] == null) F("形", k, "欄が無い");
  for (const k of ["title", "lead"]) if (a[k] != null && typeof a[k] !== "string") F("形", k, "1 つの文のはず");
  if (!("sou" in a)) F("形", "sou", "欄が無い（仮説を書かない日は null）");
  else if (a.sou !== null && !(typeof a.sou === "object" && !Array.isArray(a.sou) && ["q", "idea", "against", "unknown"].every((k) => typeof a.sou[k] === "string" && a.sou[k]))) F("形", "sou", "書く日は、q・idea・against・unknown の 4 つ");
  if (a.find != null) {
    if (!a.find.h || !Array.isArray(a.find.p) || a.find.p.length < 1) F("形", "find", "見出し（h）と、1〜2 文（p）が要る");
    const fig = a.find.fig;
    if (!fig || !FIG_KINDS.includes(fig.kind)) F("形", "find.fig", "図は none・table・split・points のどれか");
    else if (fig.kind === "table" && !(Array.isArray(fig.cols) && fig.cols.length >= 2 && Array.isArray(fig.rows) && fig.rows.length >= 1 && fig.rows.every((r) => Array.isArray(r) && r.length === fig.cols.length))) F("形", "find.fig", "表は、列の名前と、列の数がそろった行が要る");
    else if (fig.kind === "split" && !(Array.isArray(fig.parts) && fig.parts.length >= 2 && fig.parts.every((p) => p.label && typeof p.v === "number"))) F("形", "find.fig", "分けた量は、2 つ以上の部分（label と v）が要る");
    else if (fig.kind === "points" && !(Array.isArray(fig.items) && fig.items.length >= 1 && fig.items.every((p) => p.label && typeof p.from === "number" && typeof p.to === "number" && p.fromLabel && p.toLabel))) F("形", "find.fig", "2 点の図は、label・from・to・fromLabel・toLabel が要る");
  }
  if (Array.isArray(a.flow)) {
    if (a.flow.length < 2 || a.flow.length > 3) W("形", "flow", `節が ${a.flow.length}（2〜3）`);
    a.flow.forEach((f, i) => { if (!f?.h || typeof f?.p !== "string" || !f.p) F("形", `flow[${i}]`, "見出し（h）と本文（p、1 つの文のまとまり）が要る"); });
  } else if (a.flow != null) F("形", "flow", "節の並びのはず");
  if (a.yo != null && (typeof a.yo.p !== "string" || !a.yo.p)) F("形", "yo.p", "予報との比べの文が無い");
  if (Array.isArray(a.memo)) { if (a.memo.length < 3 || a.memo.length > 12) W("形", "memo", `根拠の控えが ${a.memo.length} 行（3〜12）`); }
  else if (a.memo != null) F("形", "memo", "行の並びのはず");
  // これからへ：位置（1〜4 つ）と所感。所感と位置に、先の天気を言う言葉（独自の予報）を書かない。予報は気象庁の発表を 1 つ引くだけ。
  if (a.ahead != null) {
    const h = a.ahead, isText = (x) => typeof x === "string" && x.length > 0;
    if (typeof h !== "object" || Array.isArray(h) || !isText(h.wrote) || !isText(h.note) || !Array.isArray(h.facts) || h.facts.length < 1 || !h.facts.every((f) => f && isText(f.k) && isText(f.w) && isText(f.p))) F("形", "ahead", "wrote・facts（k・w・p）・note が要る");
    else {
      if (!/\d+月\d+日/.test(h.wrote)) F("日付", "ahead.wrote", "いつ書いたかは日付で（「12月25日の朝」）");
      if (h.fc != null && !(isText(h.fc.issued) && /\d+月\d+日\d+時/.test(h.fc.issued) && isText(h.fc.text))) F("形", "ahead.fc", "予報の引用は、発表の日時（「12月25日5時」）と発表の言葉");
      // 予報の引用：材料に次の朝の発表（nextForecast）があれば、日時と言葉が同じかを比べる。前の材料（無い）なら印のまま。
      const nf = data?.nextForecast;
      if (h.fc != null && nf && typeof nf === "object") { if (h.fc.issued !== nf.issued || h.fc.text !== nf.text) F("引用", "ahead.fc", `材料の発表（${nf.issued}「${nf.text}」）と違う`); }
      else if (h.fc != null) W("引用", "ahead.fc", "気象庁の予報の引用は、発表の言葉と日時をレビュー役が照らす");
      for (const [where, t] of [["ahead.note", h.note], ...h.facts.map((f, i) => [`ahead.facts[${i}]`, `${f.w}${f.p}`])]) {
        const m = AHEAD_FORECAST.exec(t);
        if (m) F("予報", where, `「${m[0]}」：先の天気を自分の言葉で言わない（予報は気象庁の発表を引くだけ）`);
      }
    }
  }
  // 支える図（図の役が選ぶ）：型と選んだわけだけ。数は書かない（図は、送る道具が材料から描く）。図に要る記録が材料に無ければ落ち。
  if (a.figs != null) {
    const ok = Array.isArray(a.figs) && a.figs.length <= SIDE_FIGS.length && a.figs.every((f) => f && typeof f === "object" && SIDE_FIGS.includes(f.kind) && typeof f.why === "string" && f.why.length > 0 && f.why.length <= SIDE_FIG_WHY && typeof f.lost === "string" && f.lost.length > 0 && f.lost.length <= SIDE_FIG_WHY && Array.isArray(f.gain) && f.gain.length >= 1 && f.gain.every((g) => FIG_GAINS.includes(g)) && Object.keys(f).every((k) => ["kind", "why", "gain", "lost"].includes(k)));
    if (!ok) F("形", "figs", `支える図は、kind（${SIDE_FIGS.join("・")}）・gain（5 つの基準のどれか：${FIG_GAINS.join("・")}。1 つ以上）・why（選んだわけ）・lost（図を外すと分かりにくくなること）だけ。わけは ${SIDE_FIG_WHY} 字まで。数の欄は作らない`);
    else {
      if (new Set(a.figs.map((f) => f.kind)).size !== a.figs.length) F("形", "figs", "同じ型の図は 1 つまで");
      if (data) {
        const th = data.forecast?.threeHourly;
        const eight = (x) => Array.isArray(x) && x.length === 8 && x.every((v) => v && v.v != null);
        if (hasFig(a, "axis") && !(eight(th?.weather) && eight(th?.temp) && typeof a.yo?.p === "string" && a.yo.p)) F("図", "figs", "予報と記録を同じ軸に並べる図（axis）に要る、3 時間ごとの予報の天気と気温（8 つずつ）が材料に無い");
        if (hasFig(a, "prev") && !prevOf(a, data)) F("図", "figs", "前の日との比べの図（prev）に要る、前の日の最高か、この日の最低・最高の時刻が材料に無い");
      }
      // 図が、文に無いことを言い出さない：前の日との比べは、本文が前の日と比べているときだけ。
      if (hasFig(a, "prev") && !/前の日|前日/.test(bodyOf(a).join(""))) F("図", "figs", "前の日との比べの図（prev）を置くのに、本文に前の日との比べが無い");
      // 挿絵（考えを絵にした物）：絵の中身は仮説の節（sou.sketch）に置く。選んだ印（figs）と中身は、両方あるか、両方無いか。
      const sk = a.sou && typeof a.sou === "object" ? a.sou.sketch : undefined;
      if (hasFig(a, "sketch") !== (sk != null)) F("図", "sou.sketch", "挿絵は、選んだ印（figs の sketch）と絵の中身（sou.sketch）の両方が要る（片方だけがある）");
      else if (sk != null) for (const m of sketchWhy(a, sk)) F("図", "sou.sketch", m);
    }
  }
  if (a.figs == null && a.sou && typeof a.sou === "object" && a.sou.sketch != null) F("図", "sou.sketch", "挿絵は、選んだ印（figs の sketch）と絵の中身（sou.sketch）の両方が要る（片方だけがある）");
  if (a.end == null) W("形", "end", "あとから足す一行がまだ無い（次の日の記録が出たら足す）");
  for (const x of screenLimitsOf2(a)) F("形", x.where, x.msg);

  // 字数：線は本文全体に 1 つ。欄ごとの目安は、まとめて 1 行。
  const body = bodyOf(a).join("").length;
  if (body > BODY_MAX) F("字数", "本文", `${body} 字（本文全体の線 ${BODY_MAX} 字。足すなら、同じ字数を削る）`);
  const over = overGuideOf(a);
  if (over.length) W("字数", "目安", `欄の目安を超えた所 ${over.length} 件：${over.join("、")}`);

  // 目線の種類：view の頭（「種類：一言」）。
  const kind = String(a.view ?? "").split(/[：:]/)[0].trim();
  if (a.view != null && !KINDS.includes(kind)) F("形", "view", "「種類：一言」の形で、種類は 10 種類のどれか");

  // 位置の一行には、根拠の図と表を添える（12/26 渡辺さん）。
  if (typeof a.pos === "string" && a.pos) {
    const pf = a.posFig, g = pf?.graph;
    if (!pf) F("位置", "posFig", "この日の位置の一行に、根拠の図と表が無い");
    else {
      const L = SCREEN_LIMITS, len = (t) => (typeof t === "string" ? t.length : 0);
      if (!(typeof pf.cap === "string" && pf.cap && len(pf.cap) <= L.posCap)) F("形", "posFig.cap", `図の題は 1〜${L.posCap} 字`);
      if (!g || !["series", "rank", "ruler"].includes(g.kind)) F("形", "posFig.graph", "図は series・rank・ruler のどれか");
      if (g?.kind === "series" && g.tone !== undefined && !POS_TONES.includes(g.tone)) F("形", "posFig.graph", `線の色（tone）は ${POS_TONES.join("・")} のどれか。合う物が無ければ書かない（アプリが受け取らない）`);
      const many = g?.kind === "rank" ? [g.vals, L.posRank] : g?.kind === "series" ? [g.s, L.posDays] : null;
      if (many && Array.isArray(many[0]) && many[0].length > many[1]) F("形", "posFig.graph", `図に並べる日は ${many[1]} まで（${many[0].length} ある。アプリが受け取らない）`);
      if (!(Array.isArray(pf.cols) && pf.cols.length >= 2 && Array.isArray(pf.rows) && pf.rows.length >= 1 && pf.rows.every((r) => Array.isArray(r) && r.length === pf.cols.length))) F("形", "posFig.rows", "表は、2 列以上・1 行以上で、どの行も列の数が同じ");
      // 日ごとの線の値は、材料の日ごとの値と照らす（材料にある日だけ）。
      if (g?.kind === "series" && Array.isArray(g.s) && Array.isArray(data?.days)) {
        const key = /最低/.test(pf.cap) ? "min" : /最高/.test(pf.cap) ? "max" : null;
        const of = new Map(data.days.map((d) => [`${+d.date.slice(5, 7)}/${+d.date.slice(8)}`, d]));
        if (key) for (const p of g.s) { const d = of.get(p.d); if (d && typeof d[key] === "number" && Math.abs(d[key] - p.v) > 0.051) { F("図", "posFig.graph", `${p.d} は ${p.v}（材料は ${d[key]}）`); break; } }
      }
    }
  } else if (a.posFig) F("形", "posFig", "位置の図は、位置の一行があるときだけ");

  const texts = textsOf2(a);
  const isBody = (w) => !w.startsWith("memo");
  // 使わない言葉
  for (const t of texts) {
    for (const [re, msg] of BANNED) if (re.test(t.text)) F("言葉", t.where, msg);
    if (isBody(t.where)) for (const [re, msg] of BANNED2) if (re.test(t.text)) F("言葉", t.where, msg);
    const rel = relDayOf(t.text);
    if (rel) F("言葉", t.where, `「${rel}」には、同じ文に日付を添える（来年読む人にも分かるように）`);
    if (t.where.startsWith("sou") && /つじつまが合います/.test(t.text)) W("言葉", t.where, "「つじつまが合います」を決まり文句にしない");
  }
  if (typeof a.yo?.p === "string") {
    if (/[（(]/.test(a.yo.p)) F("言葉", "yo.p", "予報との比べの文に、かっこは使わない");
    const n = (plain(zen(a.yo.p)).replace(/\d+時(?:\d+分)?/g, "").match(NUM) ?? []).length;
    if (n > 2) W("数", "yo.p", `数が ${n} つ（2 つまで。時刻は数えない）`);
  }
  if (a.sou && QUESTION.test(a.find?.h ?? "") && QUESTION.test(a.sou.q ?? "")) W("言葉", "sou.q", "発見の見出しと仮説の問いが、両方とも問いの形");
  // 一日の最高・最低の時刻は、10 分ごとの観測を見た日だけ言える（根拠の控えに出どころが要る）。
  {
    const AT = /(?:最高|最低)[^。]{0,24}\d+時\d+分|\d+時\d+分[^。]{0,24}(?:最高|最低)/;
    const memo = (a.memo ?? []).join("\n");
    for (const t of texts) if (isBody(t.where) && AT.test(t.text) && !/10分/.test(memo)) { F("数", t.where, "最高・最低の出た時刻を言うなら、根拠の控えに 10 分ごとの観測の行が要る"); break; }
  }

  // 数の照らし：本文の数は、材料の 1 枚か、根拠の控えに無ければ落ち。根拠の控えの数で材料に無い物は、1 行の印。
  if (material != null) {
    const haveAll = numbersOf(material);
    const haveBody = numbersOf(bodyMaterial(material));
    const memoNums = numbersOf((a.memo ?? []).join("\n"));
    // 位置の図と表の数：型に無く書く役が数えた数（counted に数え方）は、表にあれば位置の一行で言える。レビュー役が独立に数え直す。
    const posNums = a.posFig?.counted ? numbersOf([a.posFig.cap, ...(a.posFig.cols ?? []), ...(a.posFig.rows ?? []).flat()].join("\n")) : new Set();
    const [, mo, dd] = String(a.date ?? "").split("-").map(Number);
    const known = (n, m, text, have) => have.has(n) || n === mo || n === dd || (Number.isInteger(n) && new RegExp(`${m}[^\\d.。、]{0,4}台`).test(text) && [...have].some((h) => Math.floor(h) === n));
    // 根拠の控えの式（「28.0mm＝32.5−4.5」「8割あまり＝28.0÷32.5」）は計算し直す。合えば、左の数は確かめた数。合わなければ落ち。
    const near = (x, y) => Math.abs(x - y) < 0.051;
    const EQ = /(\d+(?:\.\d+)?)([^\d＝=、。]{0,8})[＝=]((?:\s*\d+(?:\.\d+)?\s*[−ー–\-＋+×÷*/])+\s*\d+(?:\.\d+)?)/g;
    for (const t of texts.filter((x) => !isBody(x.where))) for (const m of t.text.matchAll(EQ)) {
      const n = Number(m[1]), got = Math.abs(Function(`"use strict";return (${m[3].replace(/[−ー–]/g, "-").replace(/＋/g, "+").replace(/×/g, "*").replace(/÷/g, "/").replace(/\s+/g, "")})`)());
      if (near(got, n) || near(got * 100, n) || (/割/.test(m[2]) && Math.abs(got * 10 - n) < 1)) haveBody.add(n), haveAll.add(n);
      else F("式", t.where, `計算し直すと ${Math.round(got * 1000) / 1000}：${m[0]}`);
    }
    for (const t of texts.filter((x) => isBody(x.where) && x.where !== "ahead.wrote")) {
      const have = t.where === "end" ? haveAll : haveBody, text = plain(t.text);
      for (const m of text.match(NUM) ?? []) { const n = Number(m); if (!known(n, m, text, have) && !memoNums.has(n) && !(t.where === "pos" && posNums.has(n))) F("数", t.where, `${m} が、材料にも根拠の控えにも無い`); }
    }
    const loose = new Set();
    for (const t of texts.filter((x) => !isBody(x.where))) { const text = plain(t.text); for (const m of text.match(NUM) ?? []) if (!known(Number(m), m, text, haveBody)) loose.add(m); }
    if (loose.size) W("数", "memo", `根拠の控えにあって、材料の 1 枚で確かめられない数 ${loose.size} 件（出どころをレビュー役が見る）`);
  } else W("数", "-", "材料の控えが無いので、数を照らしていない");

  // 予報の引用（予報との比べのかぎかっこは、材料のかぎかっこの中と、空きを除いて一致する）
  if (material != null && typeof a.yo?.p === "string") {
    const norm = (x) => x.replace(/[\s、，,]+/g, "");
    const quotes = (zen(bodyMaterial(material)).match(/「[^」]*」/g) ?? []).map((q) => norm(q.slice(1, -1)));
    for (const q of zen(a.yo.p).match(/「[^」]*」/g) ?? []) { const inner = norm(q.slice(1, -1)); if (!quotes.some((m) => m.includes(inner))) F("引用", "yo.p", `「${inner}」が材料の言葉と一致しない`); }
  }

  // 発見の図の量を、材料の値で確かめる（雨を分けた図：部分の合計が一日の雨。各部分は checkFigs が見る）。
  const fig = a.find?.fig;
  if (data && fig?.kind === "split" && fig.unit === "mm" && Array.isArray(fig.parts) && Array.isArray(data.hours?.rain)) {
    const near = (x, y) => Math.abs(x - y) < 0.051;
    const sum = fig.parts.reduce((s, p) => s + p.v, 0);
    if (typeof data.day?.rain === "number" && !near(sum, data.day.rain)) F("図", "find.fig", `部分の合計 ${Math.round(sum * 10) / 10}mm が、一日の雨 ${data.day.rain}mm と合わない`);
  }

  // 図と表の値を、時刻・日・項目まで合わせて照らす（数がどこかにあるだけでは、入れ替えを見つけられない）。
  if (data) {
    const r = checkFigs(a, data);
    for (const x of r.fail) F("図", x.where, x.msg);
    if (r.unread) W("図", "図と表", `材料の JSON で照らせなかった値 ${r.unread} 個（レビュー役が見る）`);
  }

  if (data) {
    const v = checkValues(a, data, texts.filter((t) => isBody(t.where)));
    fail.push(...v.fail);
    warn.push(...v.warn);
  }

  // 位置の一行で「1978年から」の順位を言うなら、近い10年の平均を添える（docs/lookback.md「この日の位置」）。材料に平均が無い日もあるので、印だけ。添えた平均の値は、checkValues が材料と照らす。
  if (a.date >= "2026-12-30" && typeof a.pos === "string" && /1978年(?:から|以来|以降)/.test(a.pos) && /番目|\d位|いちばん|最も/.test(a.pos) && !/近い10年/.test(a.pos)) W("近い10年", "pos", "「1978年から」の順位に、近い10年の平均が添えられていない（材料に無い日と、雨の量の順位は、無くてよい）");

  // 芯は天気と空：題と書き出しに、空の言葉が無ければ印。
  {
    const SKY = /晴|くもり|曇|雨|雪|雷|霧|日が差|日差し|日がかげ|雲|空/;
    if (typeof a.lead === "string" && !SKY.test(a.lead)) W("天気", "lead", "書き出しに、空と天気の言葉が無い");
  }

  // 目線の重なり（直近 7 日）
  if (a.date && KINDS.includes(kind)) {
    const d0 = Date.parse(a.date);
    const near = ledger.filter((r) => { const d = Date.parse(r.date); return d < d0 && d0 - d <= 7 * 864e5 && r.kind === kind; });
    if (near.length) W("目線", "view", `「${kind}」は直近7日に ${near.map((r) => r.date).join("・")} で使った`);
  }
  return { date: a.date, fail, warn };
}
