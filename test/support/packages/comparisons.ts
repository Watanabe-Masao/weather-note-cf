// 層 2：差や比べの文を作る所の共通の確かめ（12/15 再審査 3 回目の傾向 1、計画の順 2。工程表 rd-20）。
// docs/test-quality.md「試験の層」、docs/thread-rules.md「新しい意味を入れたら、その値を読む文を一覧から全部見直す」。
// 「今日ここまで」（今日の最高が今日ここまでの観測：最高は下限）と「資料不足の値（気象庁の「]」）からは差を作らない」（DS-10・12/15 の決定 (a)）は、
// 面を 1 つずつ直してきて、3 回目でもまだ別の面に残っていた。面ごとの試験でなく、値を読んで差や比べの文を作る所を登録し、どこにも同じ入力を通す。
// 登録は test/quality/comparisons.test.ts。場面（同じ入力から出た文・表の行）は登録の側で作る（作り方が所ごとに違うので）。決まりは手で書いた。
export const COMPARISONS = {
  name: "差や比べの文を作る所",
  checks: [
    "A 今日ここまで：今日の最高が今日ここまでの観測のとき、相手との差や比べは「今日ここまで」と言い切るか「見込み」を付けるかのどちらか。1 日の最高として言い切らない（K2-10・K3-05・K4-01）",
    "B 資料不足：比べる片方が資料不足の値なら、差の数と向きの言葉を作らない。値は「]」つきで見せるだけ（DS-10・12/15 の決定 (a)、K4-02）",
  ],
  cannot: [
    "今日ここまでの最低（上限）→ 個別（test/data/chart-today-lead.test.ts の todayLead）。共通の場面は最高だけ（観測は最高だけ替わる）",
    "言い切ってよい向き（最高が相手より高い）で、差の大きさを下限として言っているか → 言い方の決まりの側（今は「今日ここまでの」を付けて言い切る）",
    "文の意味が正しいか（向き・相手）→ 型「値から文」（packages/sentence.ts）、桁・判定の言葉 → 文の登録（packages/sentences.ts）",
  ],
} as const;

/** A の 1 つの場面（相手が今日より低い・高い）の出力。texts は、その所が今日の最高と相手を比べて言う文・行（行は「見出し 値 値 差」を 1 つにした形）。 */
export interface SoFarScene {
  /** 場面の名前（知らせに出す）。 */
  name: string;
  texts: string[];
  /** 今日ここまでの最高と相手の差の大きさ（"4.0" など）。どれかの文に出ること（場面が空振りしていない＝その所が比べを言う）。 */
  diff: string;
}

/** B の場面。texts は資料不足の印を付けた入力から出た文・行、control は同じ入力から印だけ外したもの。 */
export interface InsufficientScene {
  texts: string[];
  /** 資料不足の値（"7.5" など）。文・行に出るなら「]」つき。 */
  value: string;
  /** 差の大きさ（"4.5" など）。texts に出ない、control には出る（対照：守りが無ければ差が出る場面か）。 */
  diff: string;
  control: string[];
  /**
   * 向きの言葉（多い・少ない・高い・低い など）も落とすか（既定は落とす）。週の比べ（「高い日が 0 日、低い日が 1 日」）のように、
   * 向きの言葉が数の名前に出る文は false にし、差（diff）に数の言い方を渡す。
   */
  direction?: boolean;
}

export interface ComparisonScenes {
  soFar?: SoFarScene[];
  insufficient?: InsufficientScene;
}

/** 比べを言う文か：比べの言葉か、符号つきの数がある。 */
const COMPARE = /より|ほぼ同じ|どちらも|番目|いちばん|差|[+−±]\d/;
/** 自分の主語を持つ文か（無ければ、前の文の主語を引き継いで読まれる。#1088）。 */
const SUBJECT = /(最高気温|最低気温|最高|最低)は/;
const num = (t: string, v: string) => new RegExp(`(?<![\\d.])${v.replace(".", "\\.")}(?![\\d])`).test(t);

/** A：外れた所を返す（空なら通る）。 */
export function checkSoFar(scenes: SoFarScene[]): string[] {
  const out: string[] = [];
  for (const s of scenes) {
    if (!s.texts.length) out.push(`A ${s.name}：文が無い（場面を作り直す）`);
    else if (!s.texts.some((t) => num(t, s.diff))) out.push(`A ${s.name}：差 ${s.diff} を言う文が無い。場面が空振りしている：${s.texts.join("／")}`);
    for (const t of s.texts) {
      let certain = false; // 前の文が「今日ここまで」を言い切った（主語の無い次の文は、それを引き継ぐ）
      for (const raw of t.split("。")) {
        const x = raw.trim();
        if (!x) continue;
        const soFar = x.includes("今日ここまで");
        // 「見込み」と、予報の印（ひと目の棒の名前の「（予報）」）は、言い切っていない印。
        const fc = x.includes("見込み") || x.includes("（予報）");
        const ok = soFar || fc || (certain && !SUBJECT.test(x));
        if (COMPARE.test(x) && /\d/.test(x) && !ok) out.push(`A ${s.name}：今日の最高（今日ここまで）を 1 日の最高として言い切っている：${x}`);
        certain = SUBJECT.test(x) || soFar ? soFar && !fc : certain;
      }
    }
  }
  return out;
}

/** 値が「]」を添えずに出ているか（ほかの数の一部は外す）。 */
function unmarked(t: string, v: string): boolean {
  for (let i = t.indexOf(v); i >= 0; i = t.indexOf(v, i + 1)) {
    if (/[\d.]$/.test(t.slice(0, i)) || /^\d/.test(t.slice(i + v.length))) continue;
    if (!/^(?:mm|℃|時間)?\]/.test(t.slice(i + v.length))) return true;
  }
  return false;
}
const DIRECTION = /多い|少ない|高い|低い|ほぼ同じ|どちらも/;

/** B：外れた所を返す（空なら通る）。texts が空（何も言わない）はよい。 */
export function checkInsufficient(s: InsufficientScene): string[] {
  const out: string[] = [];
  if (!s.control.some((t) => num(t, s.diff))) out.push(`B 対照（印を外した同じ入力）に差 ${s.diff} が無い。場面が空振りしている：${s.control.join("／")}`);
  for (const t of s.texts) {
    if (num(t, s.diff)) out.push(`B 資料不足の値から差 ${s.diff} を作っている：${t}`);
    else if (s.direction !== false && DIRECTION.test(t)) out.push(`B 資料不足の値から向きを言っている：${t}`);
    if (unmarked(t, s.value)) out.push(`B 資料不足の値 ${s.value} を「]」なしで見せている：${t}`);
  }
  return out;
}
