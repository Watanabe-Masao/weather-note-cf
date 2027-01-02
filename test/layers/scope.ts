// 札の 4 つの層の決まりを当てる範囲（12/23 渡辺さん：今日のページから進める）を、画面の入口から読み込みをたどって決める。
// 正本はここだけ。層の見張りは、範囲をフォルダやファイルの名前で決めず、layerScope() の答えを読む
// （フォルダで決めると、別のフォルダに置いた札や、間に 1 ファイル挟んだ読み込みが抜けた：棚卸し B17・B18）。
//
// たどる線：実行時の import（後から読む import(…) を含む）。型だけの import は、実行時に消えるのでたどらない。
// 止まる所：SEAMS のファイル（ほかの画面を開く入口・対象外へのつなぎ目）。止まったファイル自体は範囲に入れない。
// 1 つのファイルが 2 つ以上の区分の画面から読まれるときは、強い方（対象 → 例外 → 未定 → 対象外）にする。
//   例：気温の比べの部品を今日のページと比べるページが読むなら「対象」。ほかに誰が読むかは pagesOf が返す。
// 画面を足して PAGES・FRAME のどちらにも書かなければ、scope.test.ts が落とす（決めないまま範囲の外に置けない）。
import type { Graph } from "../structure/graph";

/** target：層の決まりを当てる／later：いずれ移行する例外／undecided：渡辺さんがまだ区分を言っていない／outside：対象外（移行もしない）。 */
export type Area = "target" | "later" | "undecided" | "outside";
/** 強い順。 */
export const AREAS: readonly Area[] = ["target", "later", "undecided", "outside"];

export interface Page {
  name: string;
  area: Area;
  entries: readonly string[];
  /** 区分を決めた人と日時、または決まっていないわけ。 */
  by: string;
}

export const PAGES: readonly Page[] = [
  // DayGlance（日ごとの概要の札）と metrics（項目の表）は、12/26 に最初に読む JS を減らすため今日のページからの読み込みを外した。
  // 違反 0 にした部品なので、決まりが黙って緩まないように「対象」のまま残す（区分は前と同じ）。
  { name: "今日", area: "target", entries: ["src/ui/TodayPage.tsx", "src/ui/DayGlance.tsx", "src/metrics.ts"], by: "12/23 22:02 渡辺さん" },
  { name: "比べる", area: "later", entries: ["src/ui/CompareBoard.tsx", "src/ui/CompareSummary.tsx", "src/ui/HourFace.tsx", "src/ui/AirCompare.tsx", "src/ui/LightTrend.tsx", "src/ui/Chart.tsx"], by: "12/23 22:02 渡辺さん" },
  // StatsFace（統計の面）は 1 日の画面の中の面（12/25 に後から読む形にした。区分は前のまま）。LookbackSheet（きのうの振り返りの記事の面、12/26）と RainNowBoard（雨の見込みの板）は 1 日の画面から開くシート（12/25 に後から読む形にした。区分は前のまま）。SeasonWalk（この季節の歩み）は、日ごとの統計の気温の立ち位置（TempStanding）の中の欄。暦ではない。
  { name: "日ごと", area: "later", entries: ["src/ui/DayDetail.tsx", "src/ui/DaySummaryCard.tsx", "src/ui/SeasonWalk.tsx", "src/ui/StatsFace.tsx", "src/ui/rainNow/RainNowBoard.tsx", "src/ui/lookback/LookbackSheet.tsx"], by: "12/23 22:02 渡辺さん" },
  { name: "月・年の概要", area: "later", entries: ["src/ui/MonthReview.tsx", "src/ui/YearReview.tsx"], by: "12/23 22:08 渡辺さん" },
  { name: "満月の絵本", area: "outside", entries: ["src/ui/MoonStory.tsx"], by: "12/23 22:02 渡辺さん" },
  { name: "読みもの", area: "outside", entries: ["src/reading/ReadingSheet.tsx", "src/reading/RisshunSheet.tsx", "src/reading/ShunbunSheet.tsx", "src/reading/RikkaSheet.tsx", "src/reading/GeshiSheet.tsx", "src/reading/RisshuSheet.tsx", "src/reading/ShubunSheet.tsx", "src/reading/RittouSheet.tsx", "src/reading/SoraSheet.tsx", "src/reading/MonosashiSheet.tsx", "src/reading/EquinoxDaysSheet.tsx", "src/reading/ReadingGo.tsx"], by: "12/23 22:02 渡辺さん" },
  { name: "暦・七十二候", area: "outside", entries: ["src/koyomi/KoyomiSheet.tsx", "src/koyomi/HeadLine.tsx", "src/koyomi/ReadingShelf.tsx"], by: "12/23 22:03 渡辺さん" },
  // 12/23 の時点では未定だった入口。天気の事実を伝えるものは比べる・日ごとと同じ扱い、アプリの操作だけのものは対象外。
  {
    name: "天気のシートと札",
    area: "later",
    entries: [
      "src/ui/ConditionSheet.tsx",
      "src/ui/FeelSheet.tsx",
      "src/ui/TyphoonSheet.tsx",
      "src/ui/TyphoonCard.tsx",
      "src/ui/EventSheet.tsx",
      "src/ui/SunSheet.tsx",
      "src/ui/AirBreakdownSheet.tsx",
      "src/ui/SoramameStopNote.tsx",
      "src/beta/BasisSheet.tsx",
      "src/beta/ReportSheet.tsx",
      "src/beta/AfterAnswer.tsx",
    ],
    by: "12/24 3:56 渡辺さん",
  },
  // DataSheet（データについて、12/26）は、設定から開く「何をいつから持っているか」の一覧。その日の天気は語らないので、設定と同じ扱い。
  { name: "設定・管理・カレンダー", area: "outside", entries: ["src/ui/Settings.tsx", "src/ui/dataAbout/DataSheet.tsx", "src/account/AdminPage.tsx", "src/ui/CalendarModal.tsx"], by: "12/24 3:56 渡辺さん" },
];

/** 区分がまだ決まっていない入口の数の上限。新しい画面を「未定」で足して通さない。区分が決まったら下げる（12/24 に 13 → 0）。 */
export const UNDECIDED_MAX = 0;

/** 画面の中身を持たない枠と共通の部品（src/App.tsx・src/app/・src/main.tsx が直に読む .tsx のうち、画面でない物）。 */
export const FRAME: Readonly<Record<string, string>> = {
  "src/App.tsx": "画面を並べる枠",
  "src/app/AppHead.tsx": "いちばん上の見出し",
  "src/app/HeadMenu.tsx": "見出しの右端の「…」（記録と設定）",
  "src/app/DaySheets.tsx": "日を選ぶ・日や月を見るシートを開く枠",
  "src/app/ModeSelect.tsx": "比べ方を選ぶ欄",
  "src/app/SheetHead.tsx": "引き出しの見出し",
  "src/ui/lazyScreens.tsx": "ほかの画面を開く入口",
  "src/ui/Brand.tsx": "いちばん上の名前と空の行事の印",
  "src/ui/ItemBar.tsx": "項目を選ぶ帯",
  "src/ui/StatusBar.tsx": "取得の状態の帯",
  "src/ui/GraphSheet.tsx": "グラフを入れる引き出し",
  "src/ui/ErrorBoundary.tsx": "こわれたときの画面",
  "src/ui/ModalSheet.tsx": "シートの枠",
  "src/ui/kit.tsx": "共通の部品",
  "src/ui/icons.tsx": "共通の絵",
  "src/ui/FeelBar.tsx": "共通の部品",
};

/** たどるのを止めるファイルと、そのわけ。 */
export const SEAMS: Readonly<Record<string, string>> = {
  "src/ui/lazyScreens.tsx": "全部の画面を後から読む入口。止めないと、どの画面からも全部の画面に届く。先の画面は PAGES に自分の行を持つ",
  "src/reading/catalog.ts": "今日のページの冬至の札が、読みものの目次を読む所（対象外へのつなぎ目）",
};

/** entries から実行時の線でたどれるファイル（entries を含む。seams で止まり、seams は入れない）。 */
export function reachFrom(g: Pick<Graph, "edges">, entries: readonly string[], seams: ReadonlySet<string>): Set<string> {
  const out = new Map<string, string[]>();
  for (const e of g.edges) if (e.kind === "runtime") (out.get(e.from) ?? out.set(e.from, []).get(e.from)!).push(e.to);
  const seen = new Set(entries);
  const stack = [...entries];
  while (stack.length)
    for (const t of out.get(stack.pop()!) ?? [])
      if (!seen.has(t) && !seams.has(t)) {
        seen.add(t);
        stack.push(t);
      }
  return seen;
}

export interface LayerScope {
  /**
   * そのファイルの区分。どの画面からもたどれなければ null（枠・サーバー・試験や研究だけが使う物・まだ画面につないでいない物）。
   * null は「決まりが当たらない」ではない：言葉の層のように置き場所で当てる決まりは、つないでいない物にも当てる。
   */
  areaOf(file: string): Area | null;
  /** そのファイルを読む画面の名前（PAGES の順）。 */
  pagesOf(file: string): string[];
  /** その区分のファイル（名前の順）。 */
  filesIn(area: Area): string[];
}

export function layerScope(g: Pick<Graph, "edges">, pages: readonly Page[] = PAGES, seams: Iterable<string> = Object.keys(SEAMS)): LayerScope {
  const stop = new Set(seams);
  const by = new Map<string, Page[]>();
  for (const p of pages) for (const f of reachFrom(g, p.entries, stop)) (by.get(f) ?? by.set(f, []).get(f)!).push(p);
  const areaOf = (f: string) => AREAS.find((a) => by.get(f)?.some((p) => p.area === a)) ?? null;
  return {
    areaOf,
    pagesOf: (f) => (by.get(f) ?? []).map((p) => p.name),
    filesIn: (a) => [...by.keys()].filter((f) => areaOf(f) === a).sort(),
  };
}
