// AI の言い回しの検査（2026-11-29）：ルールの文（元の文）と、AI が言い換えた文を 1 文ずつ見比べ、
// 中身が変わっていないと確かめられた文だけを通す。通らなければルールの文のまま。
//
// 見る所（どれも「元の文に無い物を足していないか・元の文にある物を落としていないか」）：
//   数字      文の数字（日付「11/22」も 1 つの数字として）が、元の文と同じ集まりか。全角の数字も読む。
//   向き      高い・低い・多い・少ない・上がる・下がる・同じ が、元の文と同じか（逆に言い換えていないか）。
//   だれと    昨日・明日・先週・来週・1日前… など、比べる相手の言葉が同じか。
//   言葉      前後・直前・平均・最高・最低・約 など、意味を決める言葉が同じか（11/30 の見比べ：「前後1か月」を「近い1か月」、
//             「手前の7日」を「前の7日」に変えた文が通っていたので足した）。
//   話題      雨・雪・風・台風・黄砂・雷・霜・晴れ・くもり は、元の文にあるときだけ。
//   言い方    予報の文（見込み・予報）を実績のように言っていないか、その逆も。
//   助言      「上着を」「お出かけ日和」など、根拠が元の文に無い勧めを足していないか。
//   判定      「異常」「記録的」など、統計の判定の言葉を元の文に無いのに足していないか（DS-13、shared/judgement.ts）。
//   文の数    1 文を 2 文に増やしていないか。空・長すぎ・英字のまじり。
// Worker（保存する前）と端末（出す前。保存された文が、表の今の文とまだ合っているか）の両方で同じ検査を掛ける。

import { hasStatJudgement } from "../judgement";

export type VerifyReason = "empty" | "long" | "sentences" | "numbers" | "binding" | "direction" | "who" | "terms" | "topic" | "tense" | "advice" | "judgement" | "latin";

/** 全角の数字・小数点・斜線・符号を半角に。 */
export const half = (s: string) => s.replace(/[０-９．／－＋]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

/** 文の数字（「11/22」のような日付は 1 つ）。値として比べる（6 と 6.0 は同じ）。 */
export function numbersOf(s: string): string[] {
  return (half(s).match(/\d+(?:\.\d+)?(?:\/\d+)?/g) ?? []).map((t) => (t.includes("/") ? t.split("/").map(Number).join("/") : String(Number(t)))).sort();
}

const DIRECTIONS: [string, RegExp][] = [
  ["高", /高[いくめ]|上回/],
  ["低", /低[いくめ]|下回/],
  ["多", /多[いくめ]/],
  ["少", /少な[いくめ]|少なく/],
  ["上", /上が[るりっ]|上昇/],
  ["下", /下が[るりっ]|低下|冷え込/],
  ["同", /同じ|変わら/],
  ["無", /なし|ありません|無[いく]|降ら/],
];
const WHO = ["昨日", "明日", "先週", "来週", "1日前", "1週前", "1日後", "1週後", "今日", "この日", "比較日", "対象日", "前年", "この1か月", "この先"];
/** 意味を決める言葉：元の文にあれば AI の文にも要り、無ければ足してはいけない（言い換えると意味が変わる）。 */
const TERMS = ["前後", "直前", "平均", "最高", "最低", "約", "朝晩", "日中", "番目", "いちばん", "ほぼ"];
const TOPICS: [string, RegExp][] = [
  ["雨", /雨|傘|降[るりっら]/],
  ["雪", /雪/],
  ["風", /風/],
  ["台風", /台風/],
  ["黄砂", /黄砂/],
  ["雷", /雷/],
  ["霜", /霜/],
  ["晴", /晴|日差し|日照/],
  ["曇", /くもり|曇/],
];
/** 予報の言い方。元の文にあれば AI の文にも要り、無ければ AI の文にあってはいけない。 */
const FORECAST = /見込み|予報|予想|でしょう|そうです|見通し/;
/** 根拠が元の文に無い勧め・気持ちの言葉。 */
const ADVICE = /上着|傘|お出かけ|日和|注意|気をつけ|ください|ましょう|おすすめ|洗濯|熱中症|体調|暖かくして|快適|過ごしやす|絶好|残念|嬉し|楽し/;

/** 数を、どの側・どの項目に結ぶかを見る言葉（段2 工程8b、SA-10・外部の P4：数と言葉の集まりが同じなら、側や最高・最低を入れ替えても通っていた）。 */
const ITEMS = ["最高", "最低", "平均", "寒暖差", "雨", "日照", "風", "朝"];
/**
 * 数ごとに、すぐ前にある側の言葉（WHO）と項目の言葉（ITEMS）を結んだ組（「比較日|雨|5.1」）。並べ替えた集まりで比べる。
 * 語順を大きく入れ替えた言い換えは、意味が同じでも落ちることがある（落ちれば決まりの文に戻るので、利用者に誤りは出ない）。
 */
export function bindingsOf(s: string): string[] {
  const t = half(s);
  // 言葉の終わりがいちばん近い前の言葉（終わりが同じなら長い言葉）。
  const last = (words: string[], at: number, from = -1) => {
    let best = "";
    let pos = -1;
    for (const w of words) {
      const i = t.lastIndexOf(w, at - 1);
      if (i <= from) continue;
      const end = i + w.length;
      if (end > pos || (end === pos && w.length > best.length)) [best, pos] = [w, end];
    }
    return pos < 0 ? "" : best;
  };
  // 項目は同じ句（「、」「。」で区切った所）の中で、前に無ければ後ろ（「5.1mmの雨」）。
  const item = (at: number, len: number) => {
    const from = Math.max(t.lastIndexOf("、", at - 1), t.lastIndexOf("。", at - 1));
    const before = last(ITEMS, at, from);
    if (before) return before;
    const rest = t.slice(at + len).split(/[、。]/)[0];
    const after = ITEMS.map((w) => [w, rest.indexOf(w)] as const).filter(([, i]) => i >= 0).sort((p, q) => p[1] - q[1] || q[0].length - p[0].length)[0];
    return after ? after[0] : last(ITEMS, at);
  };
  return [...t.matchAll(/\d+(?:\.\d+)?(?:\/\d+)?/g)].map((m) => `${last(WHO, m.index!)}|${item(m.index!, m[0].length)}|${m[0].includes("/") ? m[0] : String(Number(m[0]))}`).sort();
}

const has = (s: string, re: RegExp) => re.test(s);
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** 1 文の検査。通れば null、通らなければ理由。 */
export function verifyLine(rule: string, ai: string): VerifyReason | null {
  const a = half(ai).trim();
  const r = half(rule);
  if (!a) return "empty";
  if (a.length > Math.max(60, r.length * 2)) return "long";
  // 文を増やしていない（「。」の数。終わりの「。」は無くてもよい）。改行もしない。
  const count = (s: string) => s.replace(/。\s*$/, "").split("。").length;
  if (/\n/.test(a) || count(a) > count(r)) return "sentences";
  if (!sameSet(numbersOf(r), numbersOf(a))) return "numbers";
  if (!sameSet(bindingsOf(r), bindingsOf(a))) return "binding";
  for (const [, re] of DIRECTIONS) if (has(r, re) !== has(a, re)) return "direction";
  for (const w of WHO) if (r.includes(w) !== a.includes(w)) return "who";
  for (const w of TERMS) if (r.includes(w) !== a.includes(w)) return "terms";
  for (const [, re] of TOPICS) if (has(a, re) && !has(r, re)) return "topic";
  if (has(r, FORECAST) !== has(a, FORECAST)) return "tense";
  if (has(a, ADVICE) && !has(r, ADVICE)) return "advice";
  if (hasStatJudgement(a) && !hasStatJudgement(r)) return "judgement";
  // 元の文に無い英字の並び（m/s・mm などは元の文にある）。
  for (const w of a.match(/[A-Za-z]{2,}/g) ?? []) if (!r.includes(w)) return "latin";
  return null;
}

/**
 * まとめて：AI の文を元の文と 1 つずつ。数が合わなければ全部落とす。
 * 返すのは、通った文（通らなかった所は null）と、落ちた理由。
 */
export function verifyAll(rules: string[], ais: string[]): { lines: (string | null)[]; failed: VerifyReason[] } {
  if (ais.length !== rules.length) return { lines: rules.map(() => null), failed: rules.map(() => "sentences") };
  const failed: VerifyReason[] = [];
  const lines = rules.map((rule, i) => {
    const why = verifyLine(rule, ais[i]);
    if (why) failed.push(why);
    return why ? null : half(ais[i]).trim();
  });
  return { lines, failed };
}
