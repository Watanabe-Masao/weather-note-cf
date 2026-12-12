// 層 2：型「状態」（値が出せないときの分け方）。docs/test-quality.md「試験の層」。答えは固定の表（手で書いた入力と答え）。
// 状態の見せ方の所の台帳（test/quality/rules/state.json）と、比べから引き継いだ穴「無いわけの印に正しく分けるか」の持ち主。
// 当てる関数は「store の状態・行 → 無いわけ（読み込み中は null）」の形にそろえて渡す。名前は NO_VALUE の id（absent など）。
import type { WeatherRow } from "../../../shared/types";
import { row } from "../weather";

export const STATE = {
  name: "型「状態」",
  checks: [
    "K-1 読み込み中（日の行が empty）は無いわけを出さない（null：骨組み）。値の形にもしない",
    "K-2 取得失敗（error）は「取得失敗」。読み込み中・欠測と取り違えない",
    "K-3 対象外：観測・提供が始まる前の日、予報の範囲の外（行の無い予報の日）",
    "K-4 元の表の書き方で分ける：× は欠測、/// は観測値なし、空欄・知らない書き方は判定できない。行の無い過ぎた日も判定できない（欠測と言うのは × のときだけ）",
    "K-5 時間ごとの記録から出す項目は、時間ごとの状態でも決める（日の行が読めても、時間ごとが empty なら読み込み中、error なら取得失敗）",
    "K-6 夜の日照・日射の空欄は、理由のある空欄で無いわけにしない（昼の空欄は判定できない）。日の値を問うとき、夜の空欄しか無くても値が出ないわけが他にあれば欠測のまま（no-value-undetermined の決まり）。1 時刻を問うときの夜の空欄は個別（hourValueWhy）",
    "K-7 「まだ」は出さない（空欄・未公表の印・日付は根拠にならない。外の審査 R8-02）",
  ],
  cannot: [
    "画面がどの日の行・どの項目で呼ぶか（→ 使う所の個別：描画の試験・e2e）",
    "期間の集計を読み込み中・失敗の間は出さないこと（→ 型「期間の代表」・個別 S7）",
    "資料不足（「]」）は値があるので無いわけではない（→ 共通 C-b）",
    "印と名前の見た目（NoValue の形）→ 見た目の最低限",
    "空気・台風・予報の移り変わりの状態（出どころが別。S1 だけ当てる：12/12 J1）",
  ],
} as const;

export type StateInput = {
  field: string;
  date: string;
  state: "empty" | "ready" | "error" | "outside";
  hoursState?: "empty" | "ready" | "error" | "outside";
  rows?: (WeatherRow | null | undefined)[];
  forecast?: boolean;
  hourly?: boolean;
};
type Why = (x: StateInput) => string | null;

const day = (date: string, field: string, raw: string) => row({ date, n: Number(date.slice(8)), type: "actual", provider: "JMA", [field]: null, raw: { [field]: raw } });
const hourRow = (date: string, n: number, field: string, raw: string) => row({ date, n, type: "actual", provider: "JMA", [field]: null, raw: { [field]: raw } });

const TABLE: { x: StateInput; want: string | null; check: string; what: string }[] = [
  { x: { field: "max", date: "2026-11-10", state: "empty" }, want: null, check: "K-1", what: "日の行が読み込み中" },
  { x: { field: "max", date: "2026-11-10", state: "error" }, want: "failed", check: "K-2", what: "日の行の取得失敗" },
  { x: { field: "max", date: "1976-12-31", state: "ready", rows: [day("1976-12-31", "max", "")] }, want: "outside", check: "K-3", what: "1977 年より前の日" },
  { x: { field: "visibility", date: "1989-03-31", state: "ready", hourly: true, rows: [hourRow("1989-03-31", 12, "visibility", "")] }, want: "outside", check: "K-3", what: "時別の視程が始まる前の日（1989-04-01 から）" },
  { x: { field: "max", date: "2026-11-20", state: "ready", forecast: true, rows: [] }, want: "outside", check: "K-3", what: "行の無い予報の日（予報の範囲の外）" },
  { x: { field: "max", date: "2026-11-10", state: "ready", rows: [day("2026-11-10", "max", "×")] }, want: "absent", check: "K-4", what: "元の表に ×" },
  { x: { field: "max", date: "2026-11-10", state: "ready", rows: [day("2026-11-10", "max", "///")] }, want: "unobserved", check: "K-4", what: "元の表に ///" },
  { x: { field: "max", date: "2026-11-10", state: "ready", rows: [day("2026-11-10", "max", "")] }, want: "undetermined", check: "K-4・K-7", what: "空欄（まだとは言わない）" },
  { x: { field: "max", date: "2026-11-10", state: "ready", rows: [day("2026-11-10", "max", "＊")] }, want: "undetermined", check: "K-4", what: "知らない書き方" },
  { x: { field: "max", date: "2026-11-10", state: "ready", rows: [] }, want: "undetermined", check: "K-4", what: "行の無い過ぎた日" },
  { x: { field: "visibility", date: "2026-11-10", state: "ready", hoursState: "empty", hourly: true }, want: null, check: "K-5", what: "時間ごとの記録が読み込み中" },
  { x: { field: "visibility", date: "2026-11-10", state: "ready", hoursState: "error", hourly: true }, want: "failed", check: "K-5", what: "時間ごとの記録の取得失敗" },
  {
    x: { field: "sun", date: "2026-11-10", state: "ready", hourly: true, rows: [hourRow("2026-11-10", 2, "sun", ""), hourRow("2026-11-10", 12, "sun", "×")] },
    want: "absent",
    check: "K-6",
    what: "夜 2 時の日照の空欄は数えず、昼 12 時の × だけで欠測",
  },
  { x: { field: "sun", date: "2026-11-10", state: "ready", hourly: true, rows: [hourRow("2026-11-10", 12, "sun", "")] }, want: "undetermined", check: "K-6", what: "昼 12 時の日照の空欄は判定できない（夜ではない）" },
];

/** 型「状態」の確かめ。 */
export function checkState(why: Why): string[] {
  return TABLE.flatMap(({ x, want, check, what }) => {
    const got = why(x);
    return got === want ? [] : [`${check} ${what} は ${JSON.stringify(want)} のはずが ${JSON.stringify(got)}`];
  });
}
