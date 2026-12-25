// 層 2：文を作る所の共通の確かめ（文の登録、段2 工程6。12/13 段2 に足した 7 つの 1・2・3・5・7 を同時に当てる）。
// docs/test-quality.md「試験の層」。登録は test/quality/sentences.test.ts。登録し忘れ（数と単位を文に埋める所が登録の外に増える）は、
// 同じ試験の見張り（test/quality/sentence-sites.json）が落とす。
// 文を作る所ごとに、決まった場面の入力から出た文を渡す（作り方は文ごとに違うので、場面を作るのは登録の側）。答えは手で書いた。
import { STAT_JUDGEMENT } from "../../../shared/judgement";

export const SENTENCES = {
  name: "文を作る所",
  checks: [
    "K1 予報の場面の文は「見込み」を付け、観測だけの場面の文には付けない（予報を事実の形で言わない・事実を見込みと言わない。C23）",
    "K2 文の中の ℃・mm・日照の時間の数は、表と同じ小数 1 桁（C16・Y10）",
    "K3 文の差は表の差（見せる桁に丸めてから引いた差、N9。C04・C19）",
    "K4 資料不足の値は文に入れない（数を言わない。C22・Y6・DS-10）",
    "K5 判定の言葉（異常・記録的・稀 など）を使わない（DS-13）",
  ],
  cannot: [
    "言葉の境目と見せる数の食い違い（D7）→ 境目のすぐ下・すぐ上を置いた個別（test/insights/shown-bounds.test.ts）",
    "否定はそろったときだけ（D2・D10）→ 個別（1 日のまとめの雨の行）。場面の作り方が文ごとに違う",
    "どの側・どの日の値か（入れ替え）→ 個別（使う所）。AI の文は工程 8b",
    "文の意味が正しいか（向き・相手）→ 型「値から文」（packages/sentence.ts）",
  ],
} as const;

/** 1 つの文を作る所の場面ごとの出力。場面が無い確かめは当てない（当てないことを試験の名前に出す）。 */
export interface SentenceScenes {
  /** K1：予報の場面の文。どれにも「見込み」が要る。 */
  forecast?: string[];
  /** K1 の反対側：観測だけの場面（その日も、集まりの日も全部観測）の文。どれにも「見込み」を付けない（12/14 試験の見直し B）。 */
  observed?: string[];
  /** K2・K5：ふつうの場面の文（数の桁と判定の言葉を見る）。 */
  plain: string[];
  /** K3：差を言う場面。文に want（表の差）があり、wrong（引いてから丸めた差）が無い。 */
  diff?: { texts: string[]; want: string; wrong: string };
  /** K4：資料不足の値を置いた場面。文に value の数が出ない。 */
  /**
   * K4：資料不足の値を置いた場面。文に value の数が出ない。control は同じ入力から資料不足の印だけを外した場面の文で、value が出る
   * こと（対照。守りが無ければ値が文に出る場面か＝空振りしていないか。段3 の最初の条件 4、段2 完了審査 A の 1 日のまとめの K4 の空振り）。
   */
  insufficient?: { texts: string[]; value: string; control: string[] };
}

/**
 * 部品（.tsx）の中で文を作る所の登録は、jsx を読める試験の側（test/data/sentences-ui.test.ts）に置く。見張り（test/quality）は jsx を
 * 読めないので、ここに並べたファイルを登録済みとみなす。並びと test/data の登録が同じことは、その試験が確かめる。
 */
export const UI_REGISTERED = ["src/ui/month/MonthReport.tsx", "src/ui/YearReview.tsx"] as const;

const NUM_UNIT = /(\d+(?:\.\d+)?)(?:℃|mm)|日照(\d+(?:\.\d+)?)時間/g;

/** 値が「]」（または単位のあとの「]」）を添えずに文に出ているか。 */
function unmarked(t: string, v: string): boolean {
  for (let i = t.indexOf(v); i >= 0; i = t.indexOf(v, i + 1)) {
    const after = t.slice(i + v.length);
    if (/^\d/.test(after)) continue; // 12.6 の中の 2.6 のような、ほかの数の一部
    if (!/^(?:mm|℃|時間)?\]/.test(after)) return true;
  }
  return false;
}

/** 文を作る所の共通の確かめ。外れた所を返す（空なら通る）。 */
export function checkSentences(s: SentenceScenes): string[] {
  const out: string[] = [];
  // 場面が空なら確かめたことにならない（文が 1 つも出ない場面は、場面の作り方の誤り）。
  if (s.forecast && !s.forecast.length) out.push("K1 予報の場面に文が無い（場面を作り直す）");
  if (!s.plain.length) out.push("K2 ふつうの場面に文が無い（場面を作り直す）");
  if (s.diff && !s.diff.texts.length) out.push("K3 差の場面に文が無い");
  if (s.insufficient && !s.insufficient.texts.length) out.push("K4 資料不足の場面に文が無い");
  if (s.observed && !s.observed.length) out.push("K1 観測だけの場面に文が無い（場面を作り直す）");
  for (const t of s.forecast ?? []) if (!t.includes("見込み")) out.push(`K1 予報の場面なのに「見込み」が無い：${t}`);
  for (const t of s.observed ?? []) if (t.includes("見込み")) out.push(`K1 観測だけの場面なのに「見込み」：${t}`);
  for (const t of [...s.plain, ...(s.forecast ?? [])]) {
    for (const m of t.matchAll(NUM_UNIT)) {
      // 境目（「25℃以上」「1mm以上」）は定義の数で、表の値ではない（線の正本 shared/weatherThresholds.ts の値）。桁の確かめから外す。
      if (/^(以上|以下|未満|より)/.test(t.slice(m.index! + m[0].length))) continue;
      const n = m[1] ?? m[2];
      if (!/^\d+\.\d$/.test(n)) out.push(`K2 小数 1 桁でない数「${m[0]}」：${t}`);
    }
    if (STAT_JUDGEMENT.test(t)) out.push(`K5 判定の言葉：${t}`);
  }
  if (s.diff) {
    const all = s.diff.texts.join("／");
    if (!all.includes(s.diff.want)) out.push(`K3 表の差「${s.diff.want}」が文に無い：${all}`);
    if (all.includes(s.diff.wrong)) out.push(`K3 引いてから丸めた差「${s.diff.wrong}」を言っている：${all}`);
  }
  // 資料不足の値は、気象庁の表と同じ「]」を添えて見せるだけならよい（DS-10、12/15 渡辺さん (a)：まとめの雨の行も「7.5]mm（資料不足）」）。
  // 印の無いまま文に出たら落とす（比べ・言い切りの材料にしている）。
  if (s.insufficient) for (const t of s.insufficient.texts) if (unmarked(t, s.insufficient.value)) out.push(`K4 資料不足の値 ${s.insufficient.value} を印なしで言っている：${t}`);
  if (s.insufficient && !s.insufficient.control.some((t) => t.includes(s.insufficient!.value)))
    out.push(`K4 の対照（資料不足の印を外した同じ入力）の文に ${s.insufficient.value} が無い。場面が空振りしている：${s.insufficient.control.join("／")}`);
  return out;
}
