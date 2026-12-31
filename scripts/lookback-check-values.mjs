// 記事の検査のうち、材料の JSON（npm run lookback:material）の値で確かめる物：後の日・欠け・対象時間・露点（docs/lookback.md 2-2章）。
// 読める形の文だけを値で確かめる。合えば何も出さず、食い違えば「落ち」。読めない形は、今までどおり「要確認」でレビュー役へ回す。

import { whatOf } from "./lookback-check-what.mjs";

const LATER = /((?<!り)はじめて|初めて|ぶり|番目|この(?:月|冬|秋|\d+月)(?:に入って|で)|今季|この冬いちばん)/;
/** 「観測史上」の順位。この月の中だけの順位（claimOf）とは別の物なので、材料の records で見る。 */
const HISTORY = /観測史上|\d{4}年(?:\d+月)?(?:から|以来)の(?:記録|観測|統計)/;
/** 1978 年からの前後 7 日の順位（材料の facts の sameSeasonOf）。「この時季としては」（最近 5 年）とは別の物。 */
const SAME_SEASON = /1978年(?:から|以来)の前後7日|同じ時季/;
/** 最近 5 年の前後 30 日の、雨の日の割合と量の位置（材料の facts の rainRangeOf）。 */
const RAIN_RANGE = /5年の前後30日|この時季[^。]*雨の日|雨の日の中で/;
/** 最近 5 年のこの時季の、寒暖差・日照・湿りの位置と、日照が 0 時間の日の割合（材料の facts の seasonSpreadOf）。 */
const SPREAD = /この時季の(?:中で|\d+日のうち)|この時季[^。]*(?:0時間の日|日が差さなかった日)/;
const SINCE_RECORD = /\d+月\d+日から(?:この日まで)?の記録/;
const DRY = /(乾いた|乾き|乾燥|湿った空気|湿りが)/;
const pad = (n) => String(n).padStart(2, "0");
const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
const apart = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const NAME = { max: "最高", min: "最低", rain: "雨", sun: "日照" };

/** 数える期間の始まり。書かれていなければ null。年は記事の日から決める（記事の月より後の月は前の年）。 */
function scopeOf(s, date) {
  const y = +date.slice(0, 4);
  const m = +date.slice(5, 7);
  const since = s.match(/(\d+)月(\d+)日から/);
  if (since) return `${+since[1] > m ? y - 1 : y}-${pad(+since[1])}-${pad(+since[2])}`;
  const month = s.match(/(?:この)?(\d+)月(?:に入って|で)/);
  if (month && +month[1] === m) return `${date.slice(0, 7)}-01`;
  return /この月(?:に入って|で)/.test(s) ? `${date.slice(0, 7)}-01` : null;
}
/** 何の値の話か。2 つ以上の話が混ざる文は読まない（取り違えない）。 */
function itemOf(s) {
  const hit = [];
  if (/最低|冷えこみ/.test(s)) hit.push("min");
  if (/最高|昼は|℃を(?:こえ|超え)|℃に届か/.test(s)) hit.push("max");
  if (/雨|mm/.test(s)) hit.push("rain");
  if (/日照/.test(s)) hit.push("sun");
  return hit.length === 1 ? hit[0] : null;
}
const dirOf = (s) => (/冷えこみ|低い|低か|少な/.test(s) ? "low" : /高い|高か|多い|多く|多か|長い|長く/.test(s) ? "high" : null);
/** しきい値の文（「20℃をこえた」「1mm以上」「15℃に届かなかった」）。 */
function lineOf(s) {
  const m = s.match(/(\d+(?:\.\d+)?)(?:℃|mm|時間)(以上|をこえ|を超え|に届か(?:なかった|ない|ず)|を下回)/);
  if (!m) return null;
  const v = +m[1];
  return m[2] === "以上" ? (x) => x >= v : /こえ|超え/.test(m[2]) ? (x) => x > v : (x) => x < v;
}

/**
 * 順位・はじめて・何日ぶりの 1 文を、その日までの日ごとの値で確かめる。
 * 返すのは { state: "ok" | "bad" | "gap" | "unread", msg }。gap は、期間に欠けた日がある。
 */
export function laterOf(s, data) {
  if (SAME_SEASON.test(s)) return sameSeasonOf(s, data);
  if (RAIN_RANGE.test(s)) return rainRangeOf(s, data);
  if (SPREAD.test(s)) return seasonSpreadOf(s, data);
  if (HISTORY.test(s)) return historyOf(s, data);
  const month = monthDaysOf(s, data);
  if (month) return month;
  const start = seasonFirstOf(s, data);
  if (start) return start;
  // 「朝の冷えこみがゆるみ、昼は3日ぶりに20℃をこえた」のように話が並ぶ文は、その言葉のある区切りだけで読めればそこだけを見る
  const part = s.split("、").filter((x) => LATER.test(x));
  const alone = part.length === 1 && part[0] !== s ? claimOf(part[0], data) : null;
  return alone && alone.state !== "unread" ? alone : claimOf(s, data);
}
/** 「1978年からの前後7日で、高い方から5番目」「いちばん高い」「もっと高い日があったのは2年」を、材料の事実で確かめる。 */
export function sameSeasonOf(s, data) {
  if (!/1978年(?:から|以来)の前後7日/.test(s)) return { state: "bad", msg: "「1978年からの前後7日」と、いつからの、どの幅の物かを書く" };
  const item = itemOf(s);
  const dir = dirOf(s);
  const n = s.match(/(\d+)番目/)?.[1] ?? (/いちばん|最も/.test(s) ? 1 : null);
  if (!item || item === "sun" || !dir || !n) return { state: "unread", msg: "" };
  const c = data.facts?.find((f) => f.type === "sameSeasonOf" && f.ok && f.claim.item === item)?.claim;
  if (!c) return { state: "unread", msg: "材料に1978年からの前後7日の順位が無い" };
  const side = c[dir];
  if (item === "rain" && dir === "low") return { state: "bad", msg: "雨の順位は、多い方だけを言う" };
  const word = item === "rain" ? "多い" : dir === "high" ? "高い" : "低い";
  const all = s.match(/(\d+)日のうち/)?.[1];
  if (all && +all !== c.n) return { state: "bad", msg: `数えたのは ${c.n}日（この日を含む${item === "rain" ? "、1mm以上の雨の日" : ""}）` };
  if (side.rank !== +n) return { state: "bad", msg: `1978年からの前後7日の${NAME[item]}は、${word}方から ${side.rank}番目（この日 ${c.v}）` };
  if (+n > 10) return { state: "bad", msg: "何番目と言うのは10番目まで" };
  const years = s.match(/年のうち(\d+)年/)?.[1];
  if (years && +years !== side.years) return { state: "bad", msg: `もっと${word}日があった年は ${side.years}年` };
  return c.same && !/並|同じ値|タイ/.test(s) ? { state: "bad", msg: `同じ値の日がほかに ${c.same}日ある。「並ぶ」と書く` } : { state: "ok", msg: "" };
}
/** 「最近5年の前後30日の雨の日39日のうち、多い方から3番目」を、材料の順位（claim.rank）で確かめる。順位の文でなければ null。 */
function recentRankOf(s, rank, dir, where) {
  const n = s.match(/(\d+)番目/)?.[1];
  if (!n) return null;
  if (!rank) return { state: "bad", msg: `この日には、${where}の順位が無い` };
  if (!dir) return { state: "unread", msg: "" };
  const all = s.match(/(\d+)日のうち/)?.[1];
  if (all && +all !== rank.n) return { state: "bad", msg: `数えたのは ${rank.n}日（この日を含む）` };
  if (rank[dir] !== +n) return { state: "bad", msg: `${where}の${rank.n}日の中では ${rank[dir]}番目` };
  if (+n > 10) return { state: "bad", msg: "何番目と言うのは10番目まで" };
  return rank.same && !/並|同じ値|タイ/.test(s) ? { state: "bad", msg: `同じ値の日がほかに ${rank.same}日ある。「並ぶ」と書く` } : { state: "ok", msg: "" };
}
/** 「最近5年の前後30日の雨の日の中では多い方の量」「最近5年の前後30日の雨の日はおよそ8日に1日」を、材料の事実で確かめる。 */
export function rainRangeOf(s, data) {
  if (!/最近(?:の)?5年の前後30日/.test(s)) return { state: "bad", msg: "「最近5年の前後30日」と、いつの、どの幅の物かを書く（「この時季」は前後15日だけの呼び名）" };
  if (/ふつう|普通/.test(s)) return { state: "bad", msg: "雨の量や日数を「ふつう」と呼ばない（「真ん中あたり」と書く）" };
  const c = data.facts?.find((f) => f.type === "rainRangeOf" && f.ok)?.claim;
  if (!c) return { state: "unread", msg: "材料に最近5年の前後30日の雨の位置が無い" };
  if (/少ない方から/.test(s)) return { state: "bad", msg: "雨の順位は、多い方だけを言う" };
  const nth = recentRankOf(s, c.rank, /多/.test(s) ? "high" : null, "最近5年の前後30日");
  if (nth) return nth;
  const every = s.match(/(\d+)日に1日/)?.[1];
  if (every && +every !== c.every) return { state: "bad", msg: c.every ? `雨の日は、およそ${c.every}日に1日（${c.days}日のうち${c.wet}日）` : `「○日に1日」と言わない時季（${c.days}日のうち${c.wet}日）` };
  const of = s.match(/(\d+)日のうち(\d+)日/);
  if (of && (+of[1] !== c.days || +of[2] !== c.wet)) return { state: "bad", msg: `雨の日は、${c.days}日のうち${c.wet}日` };
  const said = /とくに多い|特に多い/.test(s) ? "most" : /多い方|多めの/.test(s) ? "more" : /真ん中/.test(s) ? "middle" : /少ない方|少なめの/.test(s) ? "less" : null;
  const over = /どの日より|いちばん多|最も多/.test(s);
  if (!said && !over) return every || of ? { state: "ok", msg: "" } : { state: "unread", msg: "" };
  if (!c.amount) return { state: "bad", msg: `この日の雨は ${c.v}mm で、雨の日（1mm以上）ではない` };
  const names = { most: "とくに多い方", more: "多い方", middle: "真ん中あたり", less: "少ない方" };
  if (over && !c.amount.over) return { state: "bad", msg: "最近5年の前後30日に、もっと多いか同じ量の日がある" };
  // 「とくに多い方」の日を「多い方」と言うのは、間違いではない
  return !said || said === c.amount.step || (said === "more" && c.amount.step === "most") ? { state: "ok", msg: "" } : { state: "bad", msg: `雨の日の中では${names[c.amount.step]}（この日 ${c.v}mm、真ん中の半分は ${c.amount.middle.join("〜")}mm）` };
}
const SPREAD_ITEMS = [
  { item: "range", re: /寒暖差|最高と最低の差/, low: /小さ/, high: /大き/ },
  { item: "dew", re: /湿|乾|露点/, low: /乾|低/, high: /湿|高/ },
  { item: "sun", re: /日照|日差し|日が差/, low: /短|少な/, high: /長|多/ },
];
/** 「寒暖差は、最近5年のこの時季の中では、とくに小さい方」「日照が0時間の日は、およそ○日に1日」を、材料の事実で確かめる。 */
export function seasonSpreadOf(s, data) {
  if (!/最近(?:の)?5年/.test(s)) return { state: "bad", msg: "「最近5年のこの時季」と、いつの物かを書く" };
  if (/ふつう|普通/.test(s)) return { state: "bad", msg: "寒暖差・日照・湿りを「ふつう」と呼ばない（「真ん中あたり」と書く）" };
  const hit = SPREAD_ITEMS.filter((x) => x.re.test(s));
  if (hit.length !== 1) return { state: "unread", msg: "" }; // 1 文に 2 つの要素：どちらの位置かが読めない
  const [{ item, low, high }] = hit;
  const c = data.facts?.find((f) => f.type === "seasonSpreadOf" && f.ok && f.claim.item === item)?.claim;
  if (!c) return { state: "unread", msg: "材料に最近5年のこの時季の中の位置が無い" };
  const every = s.match(/(\d+)日に1日/)?.[1];
  if (every || /0時間の日|日が差さなかった日/.test(s)) {
    if (!c.zero) return { state: "bad", msg: `この日の日照は ${c.v}時間で、0時間ではない` };
    const n = s.match(/(\d+)日のうち(\d+)日/);
    const ok = (!every || +every === c.zero.every) && (!n || (+n[1] === c.days && +n[2] === c.zero.n));
    return every || n ? (ok ? { state: "ok", msg: "" } : { state: "bad", msg: `日照が0時間の日は、${c.days}日のうち${c.zero.n}日` }) : { state: "unread", msg: "" };
  }
  if (!c.place) return { state: "bad", msg: "日照が0時間の日は、位置でなく、0時間の日がどれくらいあるかで書く" };
  const nth = recentRankOf(s, c.rank, low.test(s) === high.test(s) ? null : low.test(s) ? "low" : "high", "最近5年のこの時季");
  if (nth) return nth;
  const { step, beyond, middle } = c.place;
  const why = `最近5年のこの時季の中では ${{ lowest: "下の1割", low: "下の4分の1", middle: "真ん中の半分", high: "上の4分の1", highest: "上の1割" }[step]}（この日 ${c.v}、真ん中の半分は ${middle.join("〜")}）`;
  if (/真ん中/.test(s)) return step === "middle" ? { state: "ok", msg: "" } : { state: "bad", msg: why };
  const side = low.test(s) === high.test(s) ? null : low.test(s) ? "low" : "high";
  if (!side) return { state: "unread", msg: "" };
  if (/どの日より|いちばん|最も/.test(s)) return beyond && step.startsWith(side) ? { state: "ok", msg: "" } : { state: "bad", msg: why };
  // 「とくに小さい方」の日を「小さい方」と言うのは、間違いではない
  return step === `${side}est` || (step === side && !/とくに|特に/.test(s)) ? { state: "ok", msg: "" } : { state: "bad", msg: why };
}
/** 「12月として観測史上1位」「2位に並ぶ」を、材料の records（その日までの順位）で確かめる。 */
export function historyOf(s, data) {
  if (!data.records) return { state: "unread", msg: "材料に観測史上の順位が無い" };
  const item = itemOf(s);
  // 「記録に並びました」は 1 位の話。高い方か低い方かが文に無ければ、その日に当てはまる側が 1 つだけのときに読む
  const sides = data.records.items.filter((x) => x.key === item).map((x) => x.dir);
  const dir = dirOf(s) ?? (item === "rain" ? "high" : sides.length === 1 ? sides[0] : null);
  const n = s.match(/(\d+)(?:位|番目)/)?.[1] ?? (/いちばん|最も|記録に並/.test(s) ? 1 : null);
  const month = s.match(/(\d+)月(?:として|の|で)/)?.[1];
  if (!item || item === "sun" || !dir || !n || !month) return { state: "unread", msg: "" };
  if (+month !== data.records.month) return { state: "bad", msg: `順位は ${data.records.month}月としての物` };
  const got = data.records.items.find((x) => x.key === item && x.dir === dir);
  if (!got) return { state: "bad", msg: `${data.records.month}月としての10位までに、この日の${NAME[item]}は確かめられていない` };
  if (got.rank !== +n) return { state: "bad", msg: `${got.name}から ${got.rank}位（この日 ${got.v}）` };
  return got.same.length && !/並|同じ|タイ/.test(s) ? { state: "bad", msg: `同じ値の日がある（${got.same.join("・")}）。「並ぶ」と書く` } : { state: "ok", msg: "" };
}
/** 季節の始まりの線を、文の中の呼び名から。2 つ以上あれば読まない。 */
const FIRST_NAMES = [
  ["winterDay", /冬日/],
  ["min5", /最低[^。]*?(?<!\d)5℃(?:未満|を下回)/],
  ["max10", /最高[^。]*?(?<!\d)10℃(?:未満|を下回|に届か)/],
  ["summerDay", /(?<!真)夏日|最高[^。]*?25℃(?:以上|に達)/],
  ["midsummerDay", /真夏日|最高[^。]*?30℃(?:以上|に達)/],
  ["hotDay", /猛暑日|最高[^。]*?35℃(?:以上|に達)/],
  ["min25", /最低[^。]*?25℃(?:以上|を下回らな)/],
];
/** 「12月1日から13日までの13日間で、1mm以上の雨の日は5日。1978年からの49年の中で多い方から1番目に並ぶ」を、材料の事実（monthDaysOf）で確かめる。年どうしの順位の文でなければ null。 */
export function monthDaysOf(s, data) {
  if (!/1978年(?:から|以来)の\d+年/.test(s) || !/(?:多い|少ない)方から|いちばん(?:多|少)/.test(s)) return null;
  const ids = [["rainDay", /雨の日/], ...FIRST_NAMES].filter(([, re]) => re.test(s)).map(([id]) => id);
  const m = s.match(/(\d+)月/)?.[1] ?? String(+data.date.slice(5, 7));
  const c = data.facts?.find((f) => f.type === "monthDaysOf" && f.ok && +f.claim.date.slice(5, 7) === +m)?.claim;
  const l = ids.length === 1 ? c?.lines.find((x) => x.id === ids[0]) : null;
  if (!l) return { state: "unread", msg: "" };
  const bad = (msg) => ({ state: "bad", msg });
  if (!l.rank) return { state: "gap", msg: "この月に値の無い日がある" };
  const side = /少な/.test(s) ? "low" : "high";
  if (l.say !== side) return bad("年どうしの順位は、10日目から3番目までで、同じ数の年が2つ以下のときだけ言う");
  const span = s.match(/(\d+)日間/)?.[1];
  if (span && +span !== c.of) return bad(`数えたのは月の初めから${c.of}日間`);
  const n = s.replace(/\d+月\d+日(?:から|まで)|\d+日(?:から|まで|間|目)/g, "").match(/(\d+)日/)?.[1];
  if (n && +n !== l.days.length) return bad(`当てはまった日は${l.days.length}日`);
  if (+s.match(/の(\d+)年/)[1] !== l.rank.years) return bad(`比べたのは、この年を入れて${l.rank.years}年`);
  const nth = +(s.match(/(\d+)番目/)?.[1] ?? 1);
  if (nth !== l.rank[side]) return bad(`${side === "low" ? "少ない" : "多い"}方から ${l.rank[side]}番目`);
  return l.rank.same && !/並|同じ数|タイ/.test(s) ? bad(`同じ数の年がほかに ${l.rank.same}年ある。「並ぶ」と書く`) : { state: "ok", msg: "" };
}
/**
 * 「近い10年（2016〜2025年）の平均は17.9日です」を、材料の事実の recent で確かめる。何の平均かが文に無ければ、前の 2 つの文（before、近い順）で読む。
 * 平均は材料に何種類も出るので、数が材料にあるだけでは、別の物の平均を写した間違いが通る。
 */
export function recentMeanOf(s, before, data) {
  const v = s.match(/平均は、?(?:およそ|約)?(\d+(?:\.\d+)?)(?:日|℃)/)?.[1];
  if (!v) return { state: "unread", msg: "平均の値が読めない" };
  const facts = (type) => (data.facts ?? []).filter((f) => f.type === type && f.ok).map((f) => f.claim);
  /** その文が言っている物の事実。1 つに決まらなければ null。 */
  const claimFor = (text) => {
    if (/前後7日/.test(text)) {
      const item = itemOf(text);
      return facts("sameSeasonOf").find((c) => c.item === item) ?? null;
    }
    const m = +(text.match(/(\d+)月/)?.[1] ?? data.date.slice(5, 7));
    const ofMonth = (c) => +c.date.slice(5, 7) === m;
    if (/続/.test(text) && /雨/.test(text)) return facts("monthDryRunOf").find(ofMonth) ?? null;
    const ids = [["rainDay", /雨の日/], ...FIRST_NAMES].filter(([, re]) => re.test(text)).map(([id]) => id);
    return ids.length === 1 ? (facts("monthDaysOf").find(ofMonth)?.lines.find((l) => l.id === ids[0]) ?? null) : null;
  };
  const c = [s, ...before].reduce((hit, text) => hit ?? claimFor(text), null);
  if (!c) return { state: "unread", msg: "何の平均かが読めない" };
  const bad = (msg) => ({ state: "bad", msg });
  const r = c.recent;
  if (!r) return bad("材料に、この順位の近い10年の平均が無い");
  const span = s.match(/(\d{4})年?[〜~](\d{4})年/);
  if (span && (+span[1] !== r.from || +span[2] !== r.to)) return bad(`平均したのは ${r.from}〜${r.to}年`);
  return v === r.mean.toFixed(v.includes(".") ? 1 : 0) ? { state: "ok", msg: "" } : bad(`この順位の近い10年の平均は ${r.mean.toFixed(1)}`);
}
/** 「この冬はじめての冬日」「今季はじめて3日続いた」「42日ぶりの夏日」を、材料の事実（seasonFirstOf）で確かめる。読めない文は null（ほかの読み方へ）。 */
export function seasonFirstOf(s, data) {
  const ids = FIRST_NAMES.filter(([, re]) => re.test(s)).map(([id]) => id);
  const lines = data.facts?.find((f) => f.type === "seasonFirstOf" && f.ok)?.claim.lines;
  const l = ids.length === 1 ? lines?.find((x) => x.id === ids[0]) : null;
  if (!l) return null;
  const bad = (msg) => ({ state: "bad", msg });
  const again = s.match(/(\d+)日ぶり/)?.[1];
  const first = /はじめて|初めて/.test(s);
  const wide = /今季|今シーズン|この冬|今年/.test(s);
  if (!again && !(first && wide)) return null;
  if (!l.hit) return bad("この日は、その線に当てはまらない");
  if (again) {
    if (l.ago) return l.ago.days === +again ? { state: "ok", msg: "" } : bad(`前に当てはまったのは ${md(l.ago.last)}（${l.ago.days}日前）`);
    return l.first ? bad(`${md(l.from)}からでは、はじめて（何日ぶりとは言わない）`) : { state: "gap", msg: "前に当てはまった日とのあいだに、値の無い日がある" };
  }
  if (l.side === "cold" ? /今年/.test(s) : /今季|今シーズン|この冬/.test(s)) return bad(l.side === "cold" ? "寒い側は「今季はじめて」（8月1日から数える）" : "暖かい側は「今年はじめて」（1月1日から数える）");
  if (/この冬/.test(s) && !["12", "01", "02"].includes(data.date.slice(5, 7))) return bad("「この冬はじめて」と言うのは12月から2月。ほかの月は「今季はじめて」");
  const run = s.match(/(\d+)日(?:間)?(?:続|連続)/)?.[1];
  if (run && +run !== 3) return { state: "unread", msg: "" };
  const v = run ? l.firstRun : l.first;
  if (v === null) return { state: "gap", msg: `${md(l.from)}からの期間に、値の無い日がある` };
  if (!v) return bad(run ? "はじめて3日続いた日ではない" : `前にも当てはまった日がある${l.ago ? `（${md(l.ago.last)}）` : ""}`);
  const nth = s.match(/(早い|遅い)方から(\d+)番目/);
  if (nth && !run) {
    if (!/1978年(?:から|以来)/.test(s)) return bad("早い・遅いの順位は「1978年からの」と書く");
    const got = nth[1] === "早い" ? l.order.early : l.order.late;
    if (got !== +nth[2]) return bad(`1978年からの${l.order.years}年の中で、${nth[1]}方から ${got}番目`);
  }
  return { state: "ok", msg: "" };
}
function claimOf(s, data) {
  const { date, days } = data;
  const unread = { state: "unread", msg: "" };
  const item = itemOf(s);
  if (!item) return unread;
  const byDate = new Map(days.map((d) => [d.date, d[item]]));
  const today = byDate.get(date);
  /** 期間の、この日より前の日。欠けがあれば gap。 */
  const range = (from) => {
    const out = [];
    for (let t = Date.parse(from); t < Date.parse(date); t += 864e5) out.push(new Date(t).toISOString().slice(0, 10));
    const gap = [...out, date].filter((d) => typeof byDate.get(d) !== "number");
    return { days: out, gap: gap.length ? { state: "gap", msg: `${NAME[item]}の値が無い日がある（${gap.slice(0, 3).map(md).join("・")}${gap.length > 3 ? ` ほか計 ${gap.length} 日` : ""}）` } : null };
  };
  const line = lineOf(s);
  const again = s.match(/(\d+)日ぶり/);
  if (again) {
    if (!line) return unread;
    const from = new Date(Date.parse(date) - again[1] * 864e5).toISOString().slice(0, 10);
    const r = range(from);
    if (r.gap) return r.gap;
    if (!line(today)) return { state: "bad", msg: `この日の${NAME[item]}（${today}）が当てはまらない` };
    const last = r.days.filter((d) => line(byDate.get(d))).at(-1);
    return last === from ? { state: "ok", msg: "" } : { state: "bad", msg: last ? `前に当てはまったのは ${md(last)}（${apart(last, date)}日前）` : `${again[1]}日前（${md(from)}）は当てはまらない` };
  }
  const from = scopeOf(s, date);
  if (!from) return unread;
  const r = range(from);
  if (/はじめて|初めて/.test(s)) {
    if (!line || /続/.test(s)) return unread;
    if (r.gap) return r.gap;
    if (!line(today)) return { state: "bad", msg: `この日の${NAME[item]}（${today}）が当てはまらない` };
    const had = r.days.find((d) => line(byDate.get(d)));
    return had ? { state: "bad", msg: `${md(had)}（${byDate.get(had)}）にもあった` } : { state: "ok", msg: "" };
  }
  const nth = s.match(/(\d+)番目/);
  const dir = dirOf(s);
  if (!dir || !(nth || /いちばん|最も/.test(s))) return unread;
  if (r.gap) return r.gap;
  const want = nth ? +nth[1] : 1;
  const got = 1 + r.days.filter((d) => (dir === "high" ? byDate.get(d) > today : byDate.get(d) < today)).length;
  return got === want ? { state: "ok", msg: "" } : { state: "bad", msg: `${md(from)}からの${NAME[item]}の${dir === "high" ? "高い・多い" : "低い・少ない"}方から ${got}番目（この日 ${today}）` };
}

const at = (h, k, hour) => (hour >= 1 && hour <= 24 ? h[k][hour - 1] : null);
/** 「乾いた」「湿った」の文を、露点で見る。同じ文に「○時から△時」があり、露点が逆に 1℃ 以上動いていれば bad。 */
export function dewOf(s, data) {
  const h = data.hours;
  const span = s.match(/(\d+)時[^。]*?(?:から|→)[^。]*?(\d+)時/);
  const [a, b] = span ? [at(h, "dew", +span[1]), at(h, "dew", +span[2])] : [null, null];
  if (a != null && b != null) {
    const wet = /湿った空気|湿りが/.test(s) && !/乾/.test(s);
    const move = wet ? b - a : a - b;
    const msg = `露点は ${+span[1]}時 ${a}℃、${+span[2]}時 ${b}℃`;
    return move >= 1 ? { state: "ok", msg } : move <= -1 ? { state: "bad", msg: `${msg}で、向きが逆` } : { state: "unread", msg };
  }
  const known = h.dew.flatMap((v, i) => (v == null ? [] : [{ v, hour: i + 1 }]));
  if (!known.length) return { state: "unread", msg: "露点の値が無い" };
  const low = known.reduce((x, y) => (y.v < x.v ? y : x));
  const high = known.reduce((x, y) => (y.v > x.v ? y : x));
  const before = at(data.prevHours, "dew", low.hour);
  return { state: "unread", msg: `露点はこの日 ${high.hour}時 ${high.v}℃〜${low.hour}時 ${low.v}℃${before == null ? "" : `、前の日の${low.hour}時は ${before}℃`}` };
}

/** 予報の最高（9〜18時）・最低（0〜9時）と、一日の最高・最低が、別の時間の物になっている日か（毎正時の値で見る）。 */
export function outsideOf(data) {
  const t = data.hours.temp;
  const { max9to18, min0to9 } = data.sameSpan;
  const out = [];
  const seen = (hours) => hours.filter((h) => t[h - 1] != null);
  if (max9to18 != null) {
    const h = seen([1, 2, 3, 4, 5, 6, 7, 8, 19, 20, 21, 22, 23, 24]).find((x) => t[x - 1] > max9to18);
    if (h) out.push({ key: "max", msg: `一日の最高は 9〜18時の外で出ている（9〜18時は毎正時で ${max9to18}℃ まで、${h}時に ${t[h - 1]}℃）` });
  }
  if (min0to9 != null) {
    const h = seen(Array.from({ length: 15 }, (_, i) => i + 10)).find((x) => t[x - 1] < min0to9);
    if (h) out.push({ key: "min", msg: `一日の最低は 0〜9時の外で出ている（0〜9時は毎正時で ${min0to9}℃ まで、${h}時に ${t[h - 1]}℃）` });
  }
  return out;
}

/**
 * 記事 1 本を、材料の JSON の値で確かめる。texts は textsOf の返す物。
 * 後の日と露点は、JSON があるときはここだけが見る（言葉だけの印は出さない）。
 */
export function checkValues(a, data, texts) {
  const fail = [];
  const warn = [];
  if (data.date !== a.date) return { fail: [{ rule: "材料", where: "-", msg: `材料の JSON が ${data.date} の物` }], warn };
  const put = (rule, where, s, r, ask) => {
    if (r.state === "bad") fail.push({ rule, where, msg: `「${s}」：${r.msg}` });
    else if (r.state === "gap") fail.push({ rule: "欠け", where, msg: `「${s}」：${r.msg}` });
    else if (r.state === "unread") warn.push({ rule, where, msg: `「${s}」：${ask}${r.msg ? `（${r.msg}）` : ""}` });
  };
  for (const t of texts)
    for (const [i, s, all] of t.text.split("。").map((x) => x.trim()).filter(Boolean).map((x, i, all) => [i, x, all])) {
      if (/近い10年/.test(s)) put("近い10年", t.where, s, recentMeanOf(s, all.slice(Math.max(0, i - 2), i).reverse(), data), "材料の、同じ順位の行の平均か");
      if (t.where !== "end" && (LATER.test(s) || SINCE_RECORD.test(s) || HISTORY.test(s) || SAME_SEASON.test(s) || RAIN_RANGE.test(s) || SPREAD.test(s))) put("後の日", t.where, s, laterOf(s, data), "その日までの値だけで成り立つか");
      // 結びは次の日の話、控えは別の日の式が並ぶので、何の数かは見ない。
      if (t.where !== "end" && !t.where.startsWith("memo")) for (const msg of whatOf(s, data).bad) fail.push({ rule: "何の数か", where: t.where, msg });
      if (DRY.test(s)) put("露点", t.where, s, dewOf(s, data), "露点・水蒸気圧も同じ向きか");
    }

  // 欠け：図に出す要素（気温・雨・天気はいつも、ほかは rows）に、値の無い時刻があるか
  const KEYS = { hum: ["humidity"], pres: ["pressure"], wind: ["wind", "direction"], dew: ["dew"] };
  const label = { temp: "気温", rain: "雨", weather: "天気", humidity: "湿度", pressure: "気圧", wind: "風速", direction: "風向", dew: "露点" };
  for (const k of ["temp", "rain", "weather", ...(a.rows ?? []).flatMap((e) => KEYS[e] ?? [])]) {
    const gone = data.hours[k].flatMap((v, i) => (v == null ? [`${i + 1}時`] : []));
    if (gone.length) warn.push({ rule: "欠け", where: "rows", msg: `${label[k]}の値が無い時刻がある（${gone.join("・")}）。図と文で 0 や「無い」にしていないか` });
  }

  // 対象時間：別の時間の物なら、下の段の文（見出しの札は除く）が時間帯を断っているか
  const yo = texts.filter((t) => t.where.startsWith("yo.") && !t.where.startsWith("yo.hero")).map((t) => t.text).join("\n");
  const told = { max: /9[〜~]18時の(?:数字|最高)/, min: /0[〜~]9時の(?:数字|最低)|朝9時まで/ };
  for (const o of outsideOf(data)) if (yo.includes(NAME[o.key]) && !told[o.key].test(yo)) warn.push({ rule: "対象時間", where: "yo", msg: `${o.msg}。予報と比べるなら、時間帯の断りが要る` });
  return { fail, warn };
}
