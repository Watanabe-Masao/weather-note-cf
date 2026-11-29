// まとめの文の「気づきの候補」（README 7.5、2026-11-29）。
//
// 決まり：
//   - 候補は、表に出している値からだけ作る（新しく計算した天気の値を足さない）。値を受け取って候補を返すだけの関数。
//   - 候補1つが「文に出してよい数字（facts）」と「ルールの文（text）」を持つ。text だけで読める（AI なしで画面が出る）。
//   - 文の数は切らない。出す・出さないを決めるのは点数の境目だけ（params.ts）。画面の広さでは決めない（渡辺さん 11/29）。
import type { WeatherRow } from "../types";

/** 画面での区切り。1日：lead の下に back・ahead・month・day。比較：lead の下に premise・other・week。 */
export type Section = "day" | "back" | "ahead" | "month" | "premise" | "other" | "week" | "issue";

export interface Insight {
  kind: string;
  section: Section;
  /** 0〜3.3。並べる順と、出す・出さないの境目。 */
  score: number;
  /** 点数に関係なく出す（台風・雨・強風、前後との比べ、比べる条件の違い）。 */
  must?: boolean;
  /** 文に出してよい数字（AI の文の検査と、根拠の表示が見る）。 */
  facts: Record<string, number | string>;
  /** ルールの文。 */
  text: string;
}

export interface DayInput {
  date: string;
  today: string;
  row: WeatherRow | null;
  /** 前の日・次の日、7日前・7日後（同じ曜日）。持っていなければ null。 */
  prev: WeatherRow | null;
  next: WeatherRow | null;
  prevWeek: WeatherRow | null;
  nextWeek: WeatherRow | null;
  /** 前の30日と後の30日（持っている日だけ、日付順）。後ろは予報を含む。 */
  before: WeatherRow[];
  after: WeatherRow[];
  /** 台風の文（dayComment と同じ文。あれば先頭）。 */
  typhoon?: string | null;
}

export type Sky = "sun" | "cloud" | "rain" | null;

export interface PairInput {
  target: string;
  compare: string;
  /** 見ている日の呼び方（今日・明日・昨日・対象日）。無ければ「対象日」。 */
  targetName?: string;
  /** 比較日の日付の書き方（見出しと同じ：今年以外は年を付ける）。 */
  compareLabel?: string;
  /** 対象日を真ん中にした7日と、比較日を真ん中にした7日（表と同じ並び）。 */
  targetWeek: (WeatherRow | null)[];
  compareWeek: (WeatherRow | null)[];
  /** 天気の絵と同じ分け方（shared/dayWeather.ts の weatherGroup）。 */
  targetSky: Sky;
  compareSky: Sky;
  /** 片方だけが台風の日のとき。 */
  typhoon?: { target: boolean; compare: boolean } | null;
}

export interface Picked {
  /** いちばん大事な1つ（太字で先頭）。 */
  lead: Insight | null;
  /** 区切りごと。lead に出した物は入れない。 */
  sections: { section: Section; items: Insight[] }[];
}
