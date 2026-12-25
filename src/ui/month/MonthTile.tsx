// 月・年の概要の数字の札（Tile）と、表の差の欄・注記。値は src/monthStats.ts、ここは描くだけ。
import type { ReactNode } from "react";
import { lowerText, type MonthStats, overTag, PAIR_NAME, type Pairs, type StatKey } from "../../monthStats";
import type { PairDiff } from "../../../shared/wpe/publicPeriod";
import { pairRead, pairSaid } from "../../pairDiffRead";
import { diffOrNone, signedDiffText } from "../DiffText";
import { countName } from "../../monthCountWords";
import type { RecentItem } from "../../../shared/recent";
import type { Claim } from "../../../shared/claims/types";
import { claimValueParts } from "../../claimWords";
import { formatNumber } from "../../../shared/numbers";
import { claimDiffText } from "../../claimPeriodWords";
import { signedDiff } from "../../shownDiff";
import { cmpOf } from "../../monthWire";
import { claimKeyText } from "../../../shared/claims/period";

/** 表の「※」の注記（P5c-1）：札のある平均を、表の下に 1 行で言う。無ければ何も出さない。 */
export function OverNote({ a, b, keys }: { a: MonthStats; b: MonthStats; keys: StatKey[] }) {
  const tags = [
    ...keys.flatMap((k) => (overTag(a, k) ? [`今の側 ${overTag(a, k)}`] : [])),
    ...keys.flatMap((k) => (overTag(b, k) ? [`前年の側 ${overTag(b, k)}`] : [])),
  ];
  if (!tags.length) return null;
  return <p className="chart-key-note">※ 欠けた日が多い平均（{[...new Set(tags)].join("・")}）。前年との差には使いません。</p>;
}
/** 表の差の欄（読み方は src/pairDiffRead.ts）。出せなければ「—」。 */
export const pairCell = (p: PairDiff | null | undefined, unit: string | number): { diff: ReactNode; diffNote?: string } => {
  const { diff, diffNote } = pairRead(p, unit);
  return { diff: diffOrNone(diff?.signed), ...(diffNote ? { diffNote } : {}) };
};
/** 組が欠けた項目の注記（P5c-2）：「前年との差は、両方の年に値のある日どうしで比べています（平均気温 28 日…／30 日）」。欠けが無ければ何も出さない。 */
export function PairNote({ pairs, keys, banded = false }: { pairs: Pairs; keys: StatKey[]; banded?: boolean }) {
  // 日数の名前は表の行と同じ countName（12/22 CNT-R12）。
  const nameOf = (k: StatKey) => (k === "rainDays" || k === "hot25" || k === "hot30" ? countName(k, banded) : PAIR_NAME[k]);
  const part = keys.flatMap((k) => {
    const p = pairs[k];
    return p && p.pairs < p.expected ? [{ k, p }] : [];
  });
  // 相手の無い日（2/29、暦の決まり 段 2・設計審査 L-03）：値が無くて入れなかった項目（項目ごと）。
  // わけは演算の答えから（資料不足は値があるので「値が無く」と言わない。再審査 3 回目 K4-05）。項目ごとに、資料不足か値が無いかで分けて言う。
  const noLeap = (why: string) => keys.filter((k) => pairs[k]?.only && [...pairs[k]!.only!.a, ...pairs[k]!.only!.b].some((x) => !x.used && (x.why ?? "absent") === why));
  const leapNote = [["insufficient", "が資料不足のため"], ["absent", "の値が無く"]].map(([w, say]) => (noLeap(w).length ? `2/29 は${noLeap(w).map(nameOf).join("・")}${say}、入れていません。` : "")).join("");
  if (!part.length) return leapNote ? <p className="chart-key-note">{leapNote}</p> : null;
  const of = part[0].p.expected;
  // 2/29 を足した項目があれば、「両方の年に値のある日どうし」だけではない（審査 L-03）。
  const withLeap = part.some(({ p }) => p.only && [...p.only.a, ...p.only.b].some((x) => x.used));
  return (
    <p className="chart-key-note">
      前年との差は、両方の年に値のある日どうし{withLeap ? "に 2/29 を足して" : "で"}比べています（{part.map(({ k, p }) => `${nameOf(k)} ${p.pairs} 日`).join("・")}／{of} 日）。{leapNote}
    </p>
  );
}

/** A month's number, big, with the year before's difference under it. */
/** `recent`：ここ5年との比べ（shared/recent.ts の recentCompare）。差が出せるときだけ「ここ5年 +0.5」の行を足す（無い物は出さない）。 */
/**
 * 概要のタイル（月・年）。a・b は見ている日々と前年同曜日の集計、k はその値。欠けのある値（P5c-1、案 A 12/9 渡辺さん）：
 * 下限は「少なくとも」（下限 0 は「—」）、札のある平均は値の下に札。前年との差は、どちらかに印があれば「—」。
 */
export function Tile({ name, a, b, k, unit, digits, color, note, recent, mark = false, pair, claims }: { name: string; a: MonthStats; b: MonthStats; k: StatKey; unit: string; digits: number; color: string; note?: string; recent?: RecentItem | null; mark?: boolean; pair?: PairDiff | null; claims?: { a: Claim; diff: Claim } }) {
  const value = a[k] as number | null;
  const lower = !!a.q[k]?.lower;
  const tag = overTag(a, k);
  // 段2 工程4（移すだけ）：主張を渡されたら（今は雨の合計だけ）、値と前年の差を主張の言葉で（src/claimWords.ts）。data-claim-* の鍵は
  // 試験と照らし合わせのためだけ（画面には出さない。12/14 意味の鍵の独立審査 MK-12：親が渡した主張を拾う）。
  // 主張があれば、差は主張だけから（読み込み中・組が足りないも「—」。印の無い値どうしの差に戻らない。12/14 意味の鍵の独立審査 T36）。
  const shown = claims ? claimValueParts(claims.a, digits) : value == null || (lower && value === 0) ? null : { lower, num: lower ? lowerText(value, digits) : formatNumber(value, digits) };
  const claimDiff = claims ? claimDiffText(claims.diff, digits) : undefined;
  const diff = claimDiff !== undefined ? claimDiff : pair !== undefined ? pairSaid(pair, digits) : (signedDiff(cmpOf(a, k), cmpOf(b, k), digits)?.signed ?? null);
  return (
    <div className="month-tile" data-claim-value={claims && claimKeyText(claims.a.key)} data-claim-diff={claims && claimKeyText(claims.diff.key)}>
      <small>{name}</small>
      <b style={{ color }}>
        {shown === null ? (
          "—"
        ) : (
          <>
            {shown.lower && <span className="month-tile-lower">少なくとも </span>}
            {shown.num}
          </>
        )}
        <span className="unit">{unit}</span>
        {shown?.upper && <span className="month-tile-lower">以下</span>}
      </b>
      {tag && <span className="month-tile-tag">{tag}</span>}
      <em>
        {/* 前年の差：組でそろえた差を渡されたらそれ（P5c-2。組が欠けていれば「（N日で）」）、無ければ印の無い値どうし。
            桁はタイルの値と同じ（12/9 渡辺さん：雨 100mm に「前年 +99.5」と桁が違っていた。見えている数どうしの差、N9）。 */}
        {note ? `${note}・` : ""}前年 {diffOrNone(diff)}
      </em>
      {recent?.diff != null && (
        <em className="month-tile-normal">
          ここ5年 {signedDiffText(signedDiff(recent.diff, 0, digits))}
          {mark && <sup className="month-tile-mark">※</sup>}
        </em>
      )}
    </div>
  );
}
