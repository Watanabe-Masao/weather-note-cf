// 言葉：1 日のまとめの 6 行。状態（shared/claims/daySummary.ts）の名前から文を選ぶだけで、数えない・比べない。
// 決まり：読み込み中・取れなかった・一部だけは、そう言う（雨なしと言わない）。予報の日の雨の量と日照は「見込み」（12/13 渡辺さん a）。
// 欠けた時間があるときは「取得できた範囲」か、分かっている時間の数を添える（2026-11-24、12/13 渡辺さん J6）。
import type { AirState, RainAmount, RainState, RainWait, RestRain, SkyState, TempState, VisibilityState, WindState } from "../claims/daySummary";
import { type Said, say, sayClock, sayNumber } from "../said";
import { feelNameOf, windDirNameOf } from "../wordNames";
import { nextMorningSaid } from "./nextMorning";

/** 言うことが無い行。 */
export const NOTHING_SAID = say`—`;
/** 2 つの文をつなぐ（片方が無ければ、ある方だけ）。 */
const join = (a: Said | null, sep: Said, b: Said | null): Said | null => (a && b ? say`${a}${sep}${b}` : (a ?? b));
const STOP = say`。`;
/** 取得できた範囲だけで数えたとき（欠けた時間があるとき）に添える言葉（2026-11-24 渡辺さんの共有したレビュー）。 */
const PART = say`取得できた範囲`;
const partNote = (partial: boolean): Said => (partial ? say`（${PART}）` : say``);

/** 気温の行。 */
export function tempSaid({ now, feel, next }: TempState): Said {
  const at = now && now.at !== null ? say`（${sayClock(now.at)}観測）` : say``;
  const nowSaid = now && say`いま ${sayNumber(now.v, 1)}℃${at}`;
  const nextSaid = next && nextMorningSaid(next, say`まで`);
  return join(join(nowSaid, STOP, feel && say`日中は${feelNameOf(feel)}`), STOP, nextSaid) ?? NOTHING_SAID;
}

const DAY_WAIT: Readonly<Record<RainWait, Said>> = { loading: say`読み込み中…`, error: say`雨のデータを取れませんでした`, none: say`雨のデータがありません` };
const REST_WAIT: Readonly<Record<RainWait, Said>> = { loading: say`このあとの雨の予報を読み込み中…`, error: say`このあとの雨の予報を取れませんでした`, none: say`このあとの雨の予報データがありません` };
/** 「]」は数のすぐ後（気象庁の書き方、値の言葉の正本 src/claimWords.ts と同じ。12/15 K4-08 (b)）。 */
const amountSaid = (a: RainAmount): Said => (a.kind === "short" ? say`${sayNumber(a.mm, 1)}]mm（資料不足）` : say`${sayNumber(a.mm, 1)}mm${a.outlook ? say`の見込み` : say``}`);
/** 量はあるが、どの 1 時間も線に届かないこと。 */
const weakNote = (known: number | null, line: number): Said => say`（${known === null ? say`` : say`分かっている ${known}時間は、`}どの1時間も${line}mmに届かない）`;
const DRY = { none: say`雨は降らなかった`, under: say`0.5mm 以上の雨は無し`, outlook: say`雨の見込みはありません` } as const;

/** 雨の行。 */
export function rainSaid(r: RainState): Said {
  switch (r.kind) {
    case "hours":
      return say`雨は${r.count}時間${r.amount ? say`・${amountSaid(r.amount)}` : say``}${r.known === null ? say`` : say`（${r.known}時間分）`}。多いのは${r.peak}時台`;
    case "amount":
      return say`雨 ${amountSaid(r.amount)}`;
    case "weak":
      return say`雨 ${amountSaid(r.amount)}${weakNote(r.known, r.line)}`;
    case "insufficient":
      return say`雨の量は資料不足`;
    case "wait":
      return DAY_WAIT[r.why];
    case "dryKnown":
      return say`分かっている ${r.known}時間は雨なし`;
    case "dry":
      return DRY[r.how];
    case "today":
      return r.seen ? seenSaid(r.seen, r.rest) : restSaid(r.rest);
  }
}
const restAmount = (r: Extract<RestRain, { kind: "rain" }>): Said => say`このあと 合計 ${sayNumber(r.mm, 1)}mm、${r.line}mm 以上の雨は ${r.count}時間の見込み${r.partial ? say`、${PART}` : say``}`;
const weakRest = (r: Extract<RestRain, { kind: "weak" }>): Said => say`このあと ${r.known === null ? say`` : say`少なくとも `}${sayNumber(r.mm, 1)}mm の予報${weakNote(r.known, r.line)}`;
/**
 * 線に届かない雨の予報：主語（雨・予報）を言う（rd-25、12/18 渡辺さん「勧めで」：「少し降るかも」は主語が無かった。#551 の「弱い雨」と言わない
 * 決まりは守る。「◯時間分だけ分かっています（その中では雨なし）」は主語が無かった）。
 */
const lightNote = (r: Extract<RestRain, { kind: "dry" }>): Said => (r.light === null ? say`` : say`。${r.light}時台に ${r.line}mm 未満の雨の予報`);
const knownDry = (known: number): Said => say`このあと分かっている ${known}時間は雨なし`;

/** 今降っているとき：観測を先に、このあとの予報を添える。 */
function seenSaid({ at }: { at: string | null }, r: RestRain): Said {
  const seen = say`雨を観測（${at === null ? say`いま` : sayClock(at)}時点）`;
  switch (r.kind) {
    case "over":
      return seen;
    case "wait":
      return say`${seen}。${REST_WAIT[r.why]}`;
    case "rain":
      return say`${seen}。${restAmount(r)}`;
    case "weak":
      return say`${seen}。${weakRest(r)}`;
    case "dry":
      return say`${seen}。${r.known === null ? say`このあと 24時までの雨の見込みはなし` : knownDry(r.known)}${lightNote(r)}`;
  }
}
/** まだ降っていないとき：降り始めの見込みを先に。 */
function restSaid(r: RestRain): Said {
  switch (r.kind) {
    case "over":
      return say`今日の残りの時間はありません`;
    case "wait":
      return REST_WAIT[r.why];
    case "rain":
      return r.sure ? say`${r.hour}時ごろから雨の見込み（${restAmount(r)}）` : say`${r.hour}時台に雨の見込み。降り始めは不明（${restAmount(r)}）`;
    case "weak":
      return weakRest(r);
    case "dry":
      return say`${r.known === null ? say`24時までに雨の見込みはなし` : knownDry(r.known)}${lightNote(r)}`;
  }
}

/** 風の行：主な風向と、日中の風速の幅。 */
export function windSaid({ dir, speed }: WindState): Said {
  const dirSaid = dir && (dir === "calm" ? say`風はほとんどない` : say`${windDirNameOf(dir)}の風`);
  const speedSaid = speed && say`日中は ${speed.lo}${speed.hi === null ? say`` : say`〜${speed.hi}`} m/s${partNote(speed.partial)}`;
  return join(dirSaid, say`、`, speedSaid) ?? NOTHING_SAID;
}

function sunSaid(s: NonNullable<SkyState["sun"]>): Said {
  switch (s.kind) {
    case "insufficient":
      return say`日照は資料不足`;
    case "little":
      return s.outlook ? say`日差しはほとんどない見込み` : say`日差しはほとんどなし`;
    case "soFar":
      return say`日照 ${s.seen === null ? say`` : say`ここまで ${sayNumber(s.seen, 1)}時間、`}このあと ${sayNumber(s.rest, 1)}時間の見込み`;
    case "hours":
      return say`日照 ${sayNumber(s.v, 1)}時間${s.outlook ? say`の見込み` : say``}`;
  }
}
const clockSaid = (at: string | null): Said => (at === null ? say`なし` : sayClock(at));
/** 空・光の行：日照の時間と、日の出・日の入り。 */
export const skySaid = ({ sun, rise, set }: SkyState): Said => say`${sun ? say`${sunSaid(sun)}。` : say``}日の出 ${clockSaid(rise)}・日の入り ${clockSaid(set)}`;

/** 大気の行：湿度の平均と、気圧の幅（11/25 から見通しは空気の行）。 */
export function airSaid({ humidity: h, pressure: p }: AirState): Said {
  const hum = h && (h.kind === "insufficient" ? say`湿度は資料不足` : say`湿度 平均 ${sayNumber(h.v, h.digits)}%`);
  const pre = p && say`気圧 ${sayNumber(p.lo, p.digits)}${p.hi === null ? say`` : say`〜${sayNumber(p.hi, p.digits)}`} hPa${partNote(p.partial)}`;
  return join(hum, say`・`, pre) ?? NOTHING_SAID;
}

/** 空気の行の、見通しの最小。 */
export const visibilitySaid = (v: VisibilityState): Said | null => v && say`見通しの最小 ${sayNumber(v.min, 1)}km${partNote(v.partial)}`;
