// まとめの文の「気づきの候補」（README 7.5、2026-11-29）。
//
// 決まり：
//   - 候補は、表に出している値からだけ作る（新しく計算した天気の値を足さない）。値を受け取って候補を返すだけの関数。
//   - 候補1つが「文に出してよい数字（facts）」と「ルールの文（text）」を持つ。text だけで読める（AI なしで画面が出る）。
//   - 文の数は画面の広さでは切らない。出す・出さないを決めるのは点数の境目（params.ts、渡辺さん 11/29）。数で切るのは「新たな視点」だけで 1 画面 2 件まで（12/13 J2。種類は段2〜3 で入れる）。
import type { DayFound } from "../claims/dayInsight";
import type { X1Input } from "../x1/near";
import type { RestTemp } from "../restTemp";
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
  /**
   * 短い形（1日のまとめの概要の、項目の欄に並べる。11/30 渡辺さん「だらだら文書でのっぺり」）：
   * 文ではなく「何と比べて／どうか」の組。文（text）と同じ事実を、同じ数字で言う。
   */
  rows?: Brief[];
  /** 見出しの形（11/30）：先頭の1文に選ばれたときに出す、その候補の中でいちばん目立つ比べ1つ。無ければ text。 */
  head?: string;
  /** 見出しの形に添える条件（改善レビュー R-08、12/10 渡辺さん A）：見出しは言い切り、条件は下の小さい行に。text は条件まで含めたまま。 */
  note?: string;
}

/** 1 日の気づき 1 つの、文になる前の形：何が言えるか（found）と、並べる順・出してよい数。文を付けるのは shared/insightText.ts。 */
export type Finding = Omit<Insight, "text" | "head" | "note" | "rows"> & { found: DayFound };

export interface Brief {
  /** 何の話か（「昨日」「明日（12/1）」「この先7日の平均」「寒暖差」）。 */
  k: string;
  /** どうか（「ほぼ同じ」「+2.1℃」「20℃」「12.0℃」「前後1か月で3番目に低い」）。 */
  v: string;
  /** 添える一言（「今日より +4.0℃」「手前の7日より −1.3℃」「大きめ」）。値より小さく出す。 */
  d?: string;
  /** 予報の値を含む（小さく「見込み」と添える）。 */
  fc?: boolean;
  /** 最高気温の比べではない、その日だけの話（朝の冷え込みなど）。 */
  own?: boolean;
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
  /**
   * 今日の「このあと」の気温（shared/restTemp.ts。今日でない日・分からないときは null）。今日ここまでの最高の文に添える言葉
   * （まだ上がりそう／このあと変わることがある）を、比べのグラフ・表と同じ決め方で決める（12/17 渡辺さん「おすすめで」）。
   */
  rest: RestTemp | null;
  /**
   * 今日だけ：今の観測（アメダスのいちばん新しい 10 分の気温。store.getLatest）。明日の朝を「まで下がる」と言うかを、まとめの気温の行・
   * 今日の分け方と同じ決め方で決める（shared/nextMorning.ts、保守 12/20）。今日でない日・無い（古い形の送り）ときは null か省く。
   */
  nowTemp?: number | null;
  /**
   * 前後の日との比べの材料（X1、shared/x1/near.ts）。送りの版 3 から。無い（古い形の送り・まだ作っていない端末）ときは null で、
   * X1 の比べだけを止める（ほかの気づきは止めない。構想書 7 章）。12/17 PR 4 の時点では、気づきの文はまだ読まない（PR 5 で読む）。
   */
  x1?: X1Input | null;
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
