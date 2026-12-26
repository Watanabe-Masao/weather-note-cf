// データの有無を伝える 2 つの面（記事の末尾の「この記事で見たデータ」と、設定の「データについて」）の決まった言葉。
// 2026-12-26 渡辺さんの札「見本の形で両方出す」。物の名前・期間・わけは shared/dataHoldings.ts から（ここには書かない）。
import type { Holding } from "../../../shared/dataHoldings";

export const DATA_WORDS = {
  title: "データについて",
  lead: "高知のデータを、何を、いつから持っているかの一覧です。終わった日の分まであります。",
  open: "データの一覧を見る",
  from: (y: string, m: number) => `${y}年${m}月から`,
  nothing: "無い",
  site: "気象庁などの頁から、そのつど取ります",
  notHeld: "持っていないデータ",
  article: "この記事で見たデータ",
  counts: (seen: number, none: number) => `見た ${seen}・取れない ${none}`,
  seen: "見たデータ",
  unused: "この記事では使っていないデータ",
  unusedWhy: "持っていますが、この日の話に関わらないためです。",
  failed: "取りに行ったが、取れなかったデータ",
  none: "取れないデータ",
  observe: "観測していない",
  before: "保存を始める前だった",
  save: "保存していない",
  since: (y: string, m: number, d: number) => `（${y}年${m}月${d}日から保存）`,
  toList: "いつから何を持っているか",
} as const;

/** 一覧の見出し（この順に出す）。 */
export const KINDS: readonly { kind: Holding["kind"]; title: string }[] = [
  { kind: "obs", title: "観測" },
  { kind: "chart", title: "天気図・雨雲の絵" },
  { kind: "forecast", title: "気象庁の予報・発表" },
  { kind: "model", title: "予報モデルの計算" },
];
