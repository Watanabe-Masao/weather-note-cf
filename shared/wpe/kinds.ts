// WPE の型×要素の表の登録（12/20 渡辺さん「登録から自動で作る」：新しい正本を増やさず、管理できる形で守られる構造に）。
// ここに書くのは、既にある登録に無い欄だけ：演算ごとの「型」、変数ごとの「要素」、WPE の外にある同じ種類の計算の場所。
// 表そのもの（docs/wpe-kinds.md）は、ここと OPS・MEANINGS から試験（test/wpe/kinds.test.ts）が作る（npm run wpe-map）。手で直さない。
// 画面と Worker は読まない（最初の JS に入れない。試験と文書だけが読む）。
// 作る候補（まだ無いもの）は、使い道（どの札・画面が要るか）と決めた日のあるものだけ PLANNED に書く（12/23 渡辺さん「1から進めてください」：
// 実装待ちがいつでも表で見えるように）。使い道の無い思いつきは書かない（使い道が決まった型から作る）。作った型は PLANNED から外す（試験が見張る）。
// 作る順は工程表で持つ。

/** 型：事実の形。1 つの演算が 2 つ以上の型を出すこともある（series.features など）。 */
export const KINDS = {
  streak: "続き",
  trend: "傾向",
  event: "出来事",
  rank: "順位・極値",
  count: "数え・割合・最多",
  diff: "差",
  place: "位置（最近 5 年の幅・平年の段・季節）",
  alike: "類似",
  calendar: "暦・天文",
  value: "材料の値（平均・合計。ほかの型の土台）",
} as const;
export type Kind = keyof typeof KINDS;

/** 要素：表の列。 */
export const ELEMENTS = {
  temp: "気温",
  rain: "雨・雪",
  sun: "日照・日射",
  air: "風・湿度・気圧ほか",
  weather: "天気・空",
  calendar: "暦・天文",
  hour: "時別（変数を選ぶ）",
} as const;
export type Element = keyof typeof ELEMENTS;

/** 変数（shared/wpe/vars.ts の id と、材料の hour.*）→ 要素。変数を足すと、試験がここへの追加を求める。 */
export const ELEMENT_OF_VAR: Readonly<Record<string, Element>> = {
  "day.max": "temp",
  "day.min": "temp",
  "day.temp": "temp",
  "day.rain": "rain",
  "day.sun": "sun",
  "hour.temp": "temp",
  "hour.rain": "rain",
  "hour.snow": "rain",
  "hour.probability": "rain",
  "hour.humidity": "air",
  "hour.visibility": "air",
  "hour.wind": "air",
  "hour.radiation": "sun",
  "hour.sun": "sun",
  "hour.pressure": "air",
  "hour.feel": "temp",
  "hour.direction": "air",
  "hour.*": "hour",
};

/** 演算（id）→ 型。OPS のすべての演算がちょうど 1 回ずつ載る（試験が見張る）。 */
export const OP_KINDS: Readonly<Record<string, readonly Kind[]>> = {
  "standing.stats": ["place"],
  "standing.rank": ["rank"],
  "hour.mean": ["value"],
  "hour.median": ["value"],
  // 出来事の幅・連続・回数、ピーク・傾き・前後の差。
  "series.features": ["event", "streak", "rank", "trend", "diff"],
  "temp.change": ["diff"],
  "radiation.midday": ["value"],
  "agg.mean": ["value"],
  "agg.sum": ["value"],
  "agg.count": ["count"],
  "agg.streak": ["streak"],
  "agg.extreme": ["rank"],
  // 差と、その差の順位（low・high）。
  "day.delta": ["diff", "rank"],
  // 前の日より下がった（上がった）日の続き（12/20 続き型）。
  "day.run": ["streak"],
};

/**
 * WPE の演算でない場所。at は「ファイル#export の名前」（試験が、その名前が本当に export されているかを見る：消えたり移ったりしたら落ちる）。
 *   source：1 か所に決まった正本（入口がある）。WPE の演算に移す予定は無い。
 *   copy：同じ種類の計算をもう一度している所。to に寄せる先（未定なら「未定」）。寄せたら、ここから外す。
 */
export interface Outside {
  at: string;
  label: string;
  kinds: readonly Kind[];
  els: readonly Element[];
  role: "source" | "copy";
  to?: string;
  /** 画面や札が、同じファイルの別の名前から呼ぶとき、その名前（flowStateOf は flowSayOf の中で使う）。 */
  via?: readonly string[];
}

export const OUTSIDE: readonly Outside[] = [
  { at: "shared/usual.ts#usualOf", label: "最近 5 年のこの時季の値の幅（画面の言葉は USUAL_WORDS）", kinds: ["place"], els: ["temp"], role: "source" },
  { at: "shared/wpe/ops/standing.ts#normalStep", label: "平年の 7 段", kinds: ["place"], els: ["temp"], role: "source" },
  { at: "shared/claims/seasonTemp.ts#seasonTempClaimOf", label: "季節の中の暖かさ（同じ平年の日を逆に引く）", kinds: ["place"], els: ["temp"], role: "source" },
  { at: "shared/wpe/publicPeriod.ts#pairDiffOf", label: "2 つの期間の差（同じ日をそろえて比べる）", kinds: ["diff"], els: ["temp", "rain", "sun"], role: "source" },
  { at: "shared/x1/near.ts#nearAll", label: "前後の日との比べ（X1、最高気温）", kinds: ["diff"], els: ["temp"], role: "source" },
  { at: "shared/claims/dayFlow.ts#flowStateOf", label: "流れの状態（隣り合う日の上がり下がり 3 つから 続く・変わる・繰り返す・動き出す・横ばい・分からない。予報の日も含む。表は docs/day-flow.md）", kinds: ["streak", "trend"], els: ["temp"], role: "source", via: ["flowSayOf"] },
  { at: "shared/claims/solstice.ts#solsticeClaimOf", label: "朝と夕方の折り返し（冬至のころ）", kinds: ["calendar"], els: ["calendar"], role: "source" },
  { at: "shared/koyomiSeason.ts#koyomiSeasonOf", label: "暦の季節（二十四節気）", kinds: ["calendar"], els: ["calendar"], role: "source" },
  { at: "shared/seasonCalendar.ts#seasonOf", label: "気象の季節（3 か月）", kinds: ["calendar"], els: ["calendar"], role: "source" },
  { at: "shared/claims/share.ts#shareOf", label: "日数の割合（数えの答えから。分母は確かめられた日と期間全体の 2 つ、言い方は SHARE_WORDS）", kinds: ["count"], els: ["rain"], role: "source" },
  { at: "shared/dayKinds.ts#tallyKinds", label: "日の天気の種類ごとの日数（概況の初めの言葉で 晴れ・くもり・雨・雪。いちばん多かった天気の言い方は MOST_KIND_WORDS）", kinds: ["count"], els: ["weather"], role: "source" },
  { at: "shared/claims/rainShape.ts#rainShapeOf", label: "雨の降り方（1 時間ごとの雨の並びから、時間の形 9 つのどれか 1 つと、集中・ピークなどの寄り方。12/23、言い方は RAIN_SHAPE_WORDS。表は docs/rain-shape.md）", kinds: ["event", "streak", "rank"], els: ["rain"], role: "source" },
  { at: "shared/claims/skyFlow.ts#skyFlowOf", label: "一日の中の天気の移り変わり（1 時間ごとの天気の記録から、同じ空が 3 時間以上続いた塊と、一日の形 7 つのどれか 1 つ。12/26、毎日の記事の材料のため。雨の時刻と量は rainShapeOf が言う）", kinds: ["event", "streak"], els: ["weather"], role: "source" },
  { at: "shared/claims/sameSeason.ts#sameSeasonOf", label: "1978 年からの前後 7 日（年ごとの同じ月日の前後）の中の順位と、もっと高い・低い（雨は多い）日のあった年の数、上位の日付（12/26、毎日の記事の材料のため。最近 5 年の幅は usualOf）", kinds: ["rank", "count"], els: ["temp", "rain"], role: "source" },
  { at: "shared/claims/rainRange.ts#rainRangeOf", label: "最近 5 年の前後 30 日（年ごとの同じ月日の前後）の、雨の日の割合と、雨の日の中での量の位置と順位（12/26、毎日の記事の材料のため）", kinds: ["place", "count", "rank"], els: ["rain"], role: "source" },
  { at: "shared/claims/seasonSpread.ts#seasonSpreadOf", label: "最近 5 年のこの時季（同じ月日の前後 15 日）の中の、寒暖差・日照・露点の一日の平均の位置と順位、日照が 0 時間の日の割合（12/26、毎日の記事の材料のため）", kinds: ["place", "count", "rank"], els: ["temp", "sun", "air"], role: "source" },
  { at: "shared/claims/seasonFirst.ts#seasonFirstOf", label: "季節の始まり（冬日・夏日など 7 つの線の、今季・今年はじめて、はじめて 3 日続いた、何日ぶり、1978 年からの中の早い・遅い。12/26、毎日の記事の材料のため）", kinds: ["event", "streak", "rank"], els: ["temp"], role: "source" },
  { at: "shared/claims/monthDays.ts#monthDaysOf", label: "月の初めからの日数（雨の日・最低 5℃ 未満など 8 つの線）と日付、1978 年からの同じ月・同じ日数の中の順位（12/26、記事から出た型の候補。毎日の記事の材料のため）", kinds: ["count", "rank"], els: ["temp", "rain"], role: "source" },
  { at: "shared/claims/monthDays.ts#monthDryRunOf", label: "月の初めからこの日までの、1mm 以上の雨の無い日のいちばん長い続きと、1978 年からの同じ月・同じ日数の中の順位（12/27、記事から出た型の候補「雨の日のあいだ」。毎日の記事の材料のため）", kinds: ["streak", "rank"], els: ["rain"], role: "source" },
  { at: "shared/claims/northDry.ts#northDryOf", label: "晴れが 2 日以上続いた中で昼の風が北寄りに変わったかと、昼の露点の前の日との差（12/27、記事から出た仮説 K-04 を確かめて型に。毎日の記事の材料のため）", kinds: ["event", "diff"], els: ["sun", "air"], role: "source" },
  { at: "shared/claims/prevHours.ts#nightFallOf", label: "夜の冷え方：17 時から 24 時まで（前の日とこの日を並べる）と、そのあと 9 時までの気温の下がり、17〜24 時の天気の記録の回数（12/28、記事から出た型の候補。毎日の記事の材料のため）", kinds: ["diff"], els: ["temp"], role: "source" },
  { at: "shared/claims/prevHours.ts#hourDiffOf", label: "前の日の同じ時刻との差：気温と露点の 24 回の差、低い・高い回数と時刻の並び、いちばん大きい差（12/28、記事から出た型の候補。毎日の記事の材料のため）", kinds: ["diff"], els: ["temp", "air"], role: "source" },
  { at: "shared/claims/feelReason.ts#feelReasonOf", label: "昨日と今日の同じ時間帯の体感温度（UTCI、日なたと日かげ）の差と、それを日差し・風・気温・湿度の 4 つに分けた分、いちばん効いた物（決められない・予報が入るときは言わない）（12/28、今日のページの札「体感が変わったわけ」の一言）", kinds: ["diff"], els: ["temp", "sun", "air"], role: "source" },
  { at: "shared/claims/feelReason.ts#exposuresOf", label: "日なたと日かげの対比（昼過ぎ）：片方は昨日との差が小さいか、逆で、もう片方が動いた（札「体感が変わったわけ」のはじめの一言）", kinds: ["diff"], els: ["temp", "sun", "air"], role: "source", via: ["feelReasonOf"] },
  { at: "shared/claims/feelReason.ts#partsOf", label: "朝と昼過ぎの対比：片方は昨日との差が小さいか、逆で、もう片方が動いた（札「体感が変わったわけ」のはじめの一言）", kinds: ["diff"], els: ["temp", "sun", "air"], role: "source", via: ["feelReasonOf"] },
  { at: "shared/claims/feelReason.ts#cancelOf", label: "打ち消し：体感は昨日との差が小さいが、日差し・風・気温の 2 つが大きく逆に効いた（予報が入るときは言わない）（札「体感が変わったわけ」のはじめの一言）", kinds: ["diff"], els: ["temp", "sun", "air"], role: "source", via: ["feelReasonOf"] },
  { at: "shared/claims/feelReason.ts#againstOf", label: "気温と体感が逆：平均気温の上がり下がりと、体感の向きが逆（予報が入るときは言わない）（札「体感が変わったわけ」のはじめの一言）", kinds: ["diff"], els: ["temp", "sun", "air"], role: "source", via: ["feelReasonOf"] },
  { at: "shared/claims/feelReason.ts#feelStepsOf", label: "今日の時間帯と 1 つ前の時間帯（夜明け前は昨日の夜遅く）の体感温度（UTCI）の差と、それを 4 つに分けた分。一言は向きと大きさまで（札「体感が変わったわけ」の切り替え）", kinds: ["diff"], els: ["temp", "sun", "air"], role: "source" },
  { at: "shared/claims/feelFlow.ts#turnOf", label: "体感の一日の流れの反転：前の日との体感温度（UTCI）の差を時間帯の順に読み、同じ向きの区間がちょうど 2 つで向きが逆（前の区間が全部観測のときだけ。札「体感の一日の流れ」）", kinds: ["diff"], els: ["temp", "sun", "air"], role: "source", via: ["feelFlowsOf"] },
  { at: "shared/claims/dryDay.ts#dryDayOf", label: "空気がよく乾いた日：最小湿度と実効湿度が、どちらも高知市の乾燥注意報の基準（40%・60%）まで下がった日。注意報が出たとは言わない（札「体感が変わったわけ」の一言に添える）", kinds: ["event"], els: ["air"], role: "source" },
  { at: "shared/claims/cozySun.ts#cozySunOf", label: "風をよけられる日なたならポカポカする昼過ぎ：風だけを式の下限に替えた日なたの体感温度（UTCI）が 25 以上で、開けた日なたでは 25 未満、日照が半分以上（札「体感の一日の流れ」に添える）", kinds: ["event"], els: ["temp", "sun", "air"], role: "source" },
  { at: "shared/claims/prevHours.ts#hourStepOf", label: "気温か露点が 1 時間でいちばん大きく下がった・上がった時刻と、その前後の風向。高知の周りの地点に使う（12/28、記事から出た型の候補。毎日の記事の材料のため）", kinds: ["diff"], els: ["temp", "air"], role: "source" },
  { at: "shared/claims/upperDiff.ts#upperDiffOf", label: "上空（高層の観測）の気温・湿度・露点の、12 時間前と前の日の同じ時刻との差（12/28、同上）", kinds: ["diff"], els: ["temp", "air"], role: "source" },
  { at: "shared/claims/tenMinutes.ts#rainMarksOf", label: "10 分ごとの雨の記録の続き・回数（0.5mm に届かない雨も数える）（12/28、記事から出た型の候補。毎日の記事の材料のため）", kinds: ["streak", "count"], els: ["rain"], role: "source" },
  { at: "shared/claims/tenMinutes.ts#sunMarksOf", label: "10 分ごとの、日が差した時間の続きと、10 分に足りなかった所（12/28、同上）", kinds: ["streak", "count"], els: ["sun"], role: "source" },
  { at: "shared/claims/tenMinutes.ts#windRunsOf", label: "10 分ごとの風向（北・東・南・西寄り）の、1 時間以上の続き（12/28、同上）", kinds: ["streak"], els: ["air"], role: "source" },
  { at: "shared/claims/tenMoves.ts#dewMoveOf", label: "10 分ごとの露点（計算）の、1 時間でいちばん大きい下がり・上がりと時刻、前後の湿度・気温・風向、一日の低い・高い時刻（12/28、同上）", kinds: ["diff"], els: ["air"], role: "source" },
  { at: "shared/claims/tenMoves.ts#stillOf", label: "10 分ごとの気温が 0.5℃ の幅の中におさまった、いちばん長い続き（12/28、同上）", kinds: ["streak"], els: ["temp"], role: "source" },
  { at: "shared/claims/monthTop.ts#monthTopOf", label: "寒暖差・最大風速・最大瞬間風速の、月の初めからこの日までの中の順位と、上位の日付（12/28、同上。最高・最低・日照は standing.rank）", kinds: ["rank"], els: ["temp", "air"], role: "source" },
  { at: "shared/claims/threeHourly.ts#threeHourlyOf", label: "前の日 17 時の 3 時間ごとの予報と記録：同じ時刻の気温の差と、3 時間ごとの天気の言葉と毎正時の空（12/28、同上。当たり外れは言わない）", kinds: ["diff"], els: ["temp", "weather"], role: "source" },
  { at: "shared/claims/tenMinutes.ts#edgeTimeOf", label: "日の最高・最低が、予報の時間帯（最高 9〜18 時・最低 0〜9 時）の外で出たか（12/28、同上）", kinds: ["event"], els: ["temp"], role: "source" },
  { at: "shared/seasonHistory.ts#seasonMonths", label: "季節の月（seasonOf と同じことをもう一度書いている：K9）", kinds: ["calendar"], els: ["calendar"], role: "copy", to: "shared/seasonCalendar.ts#seasonOf" },
  { at: "shared/insights/month.ts#trendOf", label: "最近の気温の傾向", kinds: ["trend"], els: ["temp"], role: "copy", to: "未定（傾向の型 A24 を調べてから）" },
  { at: "shared/insights/month.ts#aheadOf", label: "この先の気温の傾向", kinds: ["trend"], els: ["temp"], role: "copy", to: "未定（傾向の型 A24 を調べてから）" },
  { at: "shared/insights/month.ts#dayMonth", label: "この 1 か月の中の順位・前の日からの下がり幅の順位", kinds: ["rank", "diff"], els: ["temp"], role: "copy", to: "standing.rank@3・day.delta@1" },
  { at: "src/monthReport.ts#standoutsOf", label: "月の中で目立った日（前の日との差）", kinds: ["diff", "rank"], els: ["temp"], role: "copy", to: "day.delta@1" },
  { at: "src/ui/chartDiff.ts#summaryCells", label: "項目ごとの比べた日との差", kinds: ["diff"], els: ["temp", "rain", "sun", "air"], role: "copy", to: "未定" },
  { at: "shared/claims/ahead.ts#aheadState", label: "この先の日の向きの数え（高い日・低い日）", kinds: ["count", "diff"], els: ["temp"], role: "copy", to: "未定" },
  { at: "shared/claims/daySummary.ts#rainState", label: "1 日のまとめの文（雨・風の出来事）", kinds: ["event"], els: ["rain", "air"], role: "copy", to: "series.features@4" },
  { at: "src/monthStats.ts#statsOf", label: "嵐の日の数え（月の概要、shared/storm.ts stormDays。冬日・夏日・晴れの日は 12/20 に agg.count@2 へ寄せた。予報の行は 12/21 から数えない）", kinds: ["count"], els: ["air"], role: "copy", to: "agg.count@2" },
  { at: "src/ui/month/MonthReport.tsx#MonthReport", label: "寒暖差 10℃ 以上の日の数え（月のレポート。日の寒暖差の変数 day.range が無い）", kinds: ["count"], els: ["temp"], role: "copy", to: "未定（day.range の定義：最高と最低の日・時間帯・品質・出どころがそろうことを先に）" },
  { at: "src/ui/month/FeelMonth.tsx#FeelMonth", label: "肌感の段ごとの日数と構成比（月の概要）", kinds: ["count"], els: ["temp"], role: "copy", to: "未定（割合の部品のあと）" },
  { at: "src/ui/month/WeekDetail.tsx#WeekDetail", label: "曜日をまとめた日数の割合と割合の差（月の曜日）", kinds: ["count"], els: ["temp", "rain", "sun"], role: "copy", to: "未定（割合の部品のあと。分母はまとめた日の数）" },
  { at: "shared/longestRun.ts#longestRun", label: "いちばん長く続いた日（月のレポート。12/21 から日ごとの成立は agg.count@2 の答え）", kinds: ["streak"], els: ["rain", "sun"], role: "copy", to: "未定（期間の中の最長の問い。agg.streak・runBack は終わりの日からの続きで別の問い）" },
];

export const OUTSIDE_ROLE = { source: "◆", copy: "◐" } as const;
export const OP_MARK = "●";

/**
 * 演算を画面から呼ぶ名前（意味の台帳の id 以外の入口）。表の「画面」の欄は、アプリの入口（src/main.tsx）から import をたどって届くファイルが、
 * この名前を import しているか、その演算の意味の id（MEANINGS）を文字で書いているかで決める（試験 test/wpe/kinds.test.ts）。
 */
export const OP_ENTRIES: Readonly<Record<string, readonly string[]>> = {
  "standing.stats": ["standingStats"],
  "standing.rank": ["ranksOf"],
  "hour.mean": ["hourMean"],
  "hour.median": ["hourMedian"],
  "series.features": ["rainCoolOfDay"],
  "temp.change": ["rainCoolOfDay", "tempFallOfDay"],
  "radiation.midday": ["middayRadiationOfDay"],
  "day.delta": ["dayDeltaOf"],
};

/** まだ作っていない型。use＝どの札・画面が要るか、decided＝誰がいつ決めたか（どちらも空にしない）。 */
export interface Planned {
  name: string;
  label: string;
  kinds: readonly Kind[];
  els: readonly Element[];
  use: string;
  decided: string;
  /** 今ある型に数や一覧を足すだけの候補は、自分の番号を持たず、足す先の番号を書く。 */
  addTo?: string;
}

export const PLANNED: readonly Planned[] = [
  { name: "今日の雨", label: "今日の雨の出来事（降った時間・量）", kinds: ["event"], els: ["rain"], use: "今日の札「今日の目立つこと」の出来事", decided: "12/22 今日の札の決まり（渡辺さん「おすすめで」）：あとで作る" },
  { name: "このあと", label: "今日の残りの時間で知っておくこと（雨の降り始め・晴れ間）", kinds: ["event"], els: ["hour"], use: "今日の札「このあと」", decided: "12/22 渡辺さん「おすすめで」：最初の版に入れず、あとで作る" },
  { name: "雨と風のこの時季の幅", label: "最近 5 年のこの時季の雨・風の幅（気温の usualOf と同じ作り方）", kinds: ["place"], els: ["rain", "air"], use: "何もない日の一言に雨と風を入れる", decided: "12/22 渡辺さん「おすすめで」：今は気温だけ。最近 5 年の日ごとの記録を取り込んでから（雨は 12/26 に記事の材料として rainRangeOf を作った。残りは札の言葉と、計器の高さがそろう 2028-03 からの風）" },
  { name: "day.range", label: "日の寒暖差（最高と最低の日・時間帯・品質・出どころがそろう日だけ）", kinds: ["value"], els: ["temp"], use: "月のレポートの寒暖差 10℃ 以上の数え（◐ MonthReport を寄せる先）", decided: "12/21 外部レビュー CNT-R を照らして寄せる先に決めた（day.range の定義が先）" },
  { name: "傾向（A24）", label: "最近とこの先の気温の傾向", kinds: ["trend"], els: ["temp"], use: "◐ trendOf・aheadOf を寄せる先（月の概要の傾向の文）", decided: "12/18 渡辺さん：外部レビュー v2 の足りない 4 つは型の表の最初の材料" },
  { name: "似た日", label: "似た天気の日を過去から探す", kinds: ["alike"], els: ["temp", "rain", "weather"], use: "ウィジェット構想 1「天気の記憶」", decided: "12/18 渡辺さん：ウィジェットは後で作る。要る型は型の表の材料にする" },
];
export const PLANNED_MARK = "○";

/**
 * 基本の型（12/26 渡辺さん「基本系だけ型にしましょう。続き型-対象」）。型は答える問いだけを決め、気温・雨などの対象は型の外に置いて「続き型-対象」とつなぐ（shared/wpe/typeIds.ts）。
 * 最低限にとどめる（同日 渡辺さん「ガチガチになると型を増やせなくなる」）：型ごとの細かい定義の欄や、ここに合わない物を落とす検査は作らない。
 * 型を足すときは、ここに 1 行足すだけ。どの型にも入らない計算は、そのままでよい（一覧では「専用の計算」に並ぶ）。
 */
export const BASIC_TYPES = {
  streak: { name: "続き型", asks: "何日続いているか" },
  rank: { name: "順位型", asks: "何番目か" },
  count: { name: "数え型", asks: "何日あるか（割合も）" },
  diff: { name: "差型", asks: "どれだけ違うか" },
  place: { name: "位置型", asks: "どのあたりか" },
  value: { name: "値型", asks: "いくつか（平均・合計・いちばんの値など）" },
} as const satisfies Partial<Record<Kind, { name: string; asks: string }>>;
export type BasicType = keyof typeof BASIC_TYPES;

/** 型番の頭に付ける、形の短い名前（KINDS と 1 対 1）。 */
export const KIND_SHORT: Readonly<Record<Kind, string>> = {
  streak: "続き",
  trend: "傾向",
  event: "出来事",
  rank: "順位",
  count: "数え",
  diff: "差",
  place: "位置",
  alike: "類似",
  calendar: "暦",
  value: "値",
};

/**
 * 型番の台帳（12/26 渡辺さん「ルールに沿った型番みたいなものがあれば棚卸ししやすい」→「順位-03」の形に決定）。
 *   - 番号は「形の短い名前-2 けた」。候補（PLANNED）の段階で付け、作っても、名前や計算の版が変わっても、番号は変えない。
 *   - of は指す物：演算の id、WPE の外の正本の at、まだ作っていない型の name のどれか。候補を作ったら of だけを書き換える。
 *   - やめた型・見送った候補の行は消さず、retired にわけを書く。番号は使い回さない（次の番号を足す）。
 *   - 形が 2 つ以上ある型も番号は主な形で 1 つだけ。要素（気温・雨）は番号に入れない。写し（copy）には付けない（寄せる先の番号で言う）。
 * 番号はあとから付けてよい（付いていない計算は一覧に「—」で並ぶ。型を足しにくくしない）。試験（test/wpe/kinds.test.ts）は、番号の重なりと、指す物が無い番号だけを止める。
 */
export interface TypeNo {
  no: string;
  of: string;
  retired?: string;
}

export const TYPE_NOS: readonly TypeNo[] = [
  { no: "続き-01", of: "agg.streak" },
  { no: "続き-02", of: "day.run" },
  { no: "続き-03", of: "shared/claims/dayFlow.ts#flowStateOf" },
  { no: "続き-04", of: "shared/claims/monthDays.ts#monthDryRunOf" },
  { no: "続き-05", of: "shared/claims/tenMinutes.ts#rainMarksOf" },
  { no: "続き-06", of: "shared/claims/tenMinutes.ts#sunMarksOf" },
  { no: "続き-07", of: "shared/claims/tenMinutes.ts#windRunsOf" },
  { no: "続き-08", of: "shared/claims/tenMoves.ts#stillOf" },
  { no: "傾向-01", of: "傾向（A24）" },
  { no: "出来事-01", of: "series.features" },
  { no: "出来事-02", of: "shared/claims/rainShape.ts#rainShapeOf" },
  { no: "出来事-03", of: "shared/claims/skyFlow.ts#skyFlowOf" },
  { no: "出来事-04", of: "shared/claims/seasonFirst.ts#seasonFirstOf" },
  { no: "出来事-05", of: "今日の雨" },
  { no: "出来事-06", of: "このあと" },
  { no: "出来事-07", of: "shared/claims/northDry.ts#northDryOf" },
  { no: "出来事-08", of: "shared/claims/tenMinutes.ts#edgeTimeOf" },
  { no: "出来事-10", of: "shared/claims/dryDay.ts#dryDayOf" },
  { no: "出来事-11", of: "shared/claims/cozySun.ts#cozySunOf" },
  { no: "順位-01", of: "standing.rank" },
  { no: "順位-02", of: "agg.extreme" },
  { no: "順位-03", of: "shared/claims/sameSeason.ts#sameSeasonOf" },
  { no: "順位-04", of: "shared/claims/monthTop.ts#monthTopOf" },
  { no: "数え-01", of: "agg.count" },
  { no: "数え-02", of: "shared/claims/share.ts#shareOf" },
  { no: "数え-03", of: "shared/dayKinds.ts#tallyKinds" },
  { no: "数え-04", of: "shared/claims/monthDays.ts#monthDaysOf" },
  { no: "差-01", of: "temp.change" },
  { no: "差-02", of: "day.delta" },
  { no: "差-03", of: "shared/wpe/publicPeriod.ts#pairDiffOf" },
  { no: "差-04", of: "shared/x1/near.ts#nearAll" },
  { no: "差-05", of: "shared/claims/prevHours.ts#nightFallOf" },
  { no: "差-06", of: "shared/claims/prevHours.ts#hourDiffOf" },
  { no: "差-07", of: "shared/claims/prevHours.ts#hourStepOf" },
  { no: "差-08", of: "shared/claims/upperDiff.ts#upperDiffOf" },
  { no: "差-09", of: "shared/claims/tenMoves.ts#dewMoveOf" },
  { no: "差-10", of: "shared/claims/threeHourly.ts#threeHourlyOf" },
  { no: "差-11", of: "shared/claims/feelReason.ts#feelReasonOf" },
  { no: "差-12", of: "shared/claims/feelReason.ts#exposuresOf" },
  { no: "差-13", of: "shared/claims/feelReason.ts#partsOf" },
  { no: "差-14", of: "shared/claims/feelReason.ts#cancelOf" },
  { no: "差-15", of: "shared/claims/feelReason.ts#againstOf" },
  { no: "差-16", of: "shared/claims/feelReason.ts#feelStepsOf" },
  { no: "差-17", of: "shared/claims/feelFlow.ts#turnOf" },
  { no: "位置-01", of: "standing.stats" },
  { no: "位置-02", of: "shared/usual.ts#usualOf" },
  { no: "位置-03", of: "shared/wpe/ops/standing.ts#normalStep" },
  { no: "位置-04", of: "shared/claims/seasonTemp.ts#seasonTempClaimOf" },
  { no: "位置-05", of: "shared/claims/rainRange.ts#rainRangeOf" },
  { no: "位置-06", of: "shared/claims/seasonSpread.ts#seasonSpreadOf" },
  { no: "位置-07", of: "雨と風のこの時季の幅" },
  { no: "類似-01", of: "似た日" },
  { no: "暦-01", of: "shared/claims/solstice.ts#solsticeClaimOf" },
  { no: "暦-02", of: "shared/koyomiSeason.ts#koyomiSeasonOf" },
  { no: "暦-03", of: "shared/seasonCalendar.ts#seasonOf" },
  { no: "値-01", of: "hour.mean" },
  { no: "値-02", of: "hour.median" },
  { no: "値-03", of: "radiation.midday" },
  { no: "値-04", of: "agg.mean" },
  { no: "値-05", of: "agg.sum" },
  { no: "値-06", of: "day.range" },
];
