# WPE Phase 0・時間の区切りの続き：先に確かめたいこと（R1〜R4、2026-11-30）

読むだけの調べ。アプリのコードは変えていない。外部のサイトは、利用条件と robots.txt を先に確かめてから読んだ。読み方は次の2つ。
- WebFetch：ページを取り、要約と引用を返すもの。
- WebSearch：検索結果の抜粋。

**出どころに挙げたのは、ページそのものを WebFetch で読んだものだけ**です。検索結果の抜粋だけで見たものは「未確認」と書きました。WebFetch の答えは、小さなモデルによる要約と引用です。原文の一字一句ではないので、引用の字は原文で見直す余地があります。

記号：**確かめた**＝原文で読んだこと／**推測**＝読んだことからの考え／**確かめられなかった**＝読めなかった、または書かれていなかった。

## 利用条件と robots.txt

| サイト | robots.txt | 利用条件 |
|---|---|---|
| www.jma.go.jp・www.data.jma.go.jp | 今回の WebFetch は client_error（4xx）で、中身は取れなかった。11/23・11/24 の Actions（FS-01・FS-04）で 404（置かれていない＝禁止なし）を確かめている | 気象庁ホームページについて（coment.html）：公共データ利用規約（第1.0版）。出典の記載が要る。加工したときは、加工したことを別に書く。**自動の取得・まとめての取得の決まりは、このページには書かれていない** |
| xml.kishou.go.jp | 今回の WebFetch は client_error。中身は取れなかった | 技術資料のページ（tec_material.html）に、スタイルシートの組み込みを避けること以外の制限は無い |
| open-meteo.com | `User-agent: * / Allow: /` | 利用規約（/en/terms）：無料（商用でない）は 1日 10,000・1時間 5,000・1分 600 回未満、月 300,000 回。CC BY 4.0。乱用は予告なく止めることがある |
| dmdata.jp（第三者） | WebFetch は client_error | 読んだのは公開の PDF 1つだけ（R1 の写し） |
| weather.time-j.net（第三者） | 確かめていない | 説明のページを1つ読んだだけ（R4 の参考） |

## R1　「日中の最高気温（9〜18時）」「朝の最低気温（0〜9時）」の端（18時ちょうど・9時ちょうど）

### 確かめた（原文で読んだもの）
| 原文 | 書かれていること | 端の扱い |
|---|---|---|
| 予報用語 時に関する用語（toki.html） | 日中「午前９時頃から18時頃まで」。「明日（今日）日中の最高気温」と用いるときは９時から18時。朝の備考「『朝の最低気温』と用いるときは０時から９時」 | **書かれていない**。「から…まで」と「頃」だけ。時刻の24時は「０時を用いる」 |
| 予報用語 気温に関する用語（kion.html） | 「最低（最高）気温」：「明日朝の最低気温（明日０時から９時までの最低気温）」「日中の最高気温（９時から18時までの最高気温）」。「発表時刻により異なる場合があるので時刻または時間帯を明示する」 | **書かれていない** |
| 府県天気予報の解説（kurashi/yoho.html） | 最高・最低気温を1℃単位で発表。時間細分の表は「00時から03時 未明」…「21時から24時 夜遅く」 | **書かれていない**（このページには 9〜18時・0〜9時の範囲そのものも無い） |
| 天気予報の検証方法の説明（yoho/kensho/explanation.html） | 「今日日中（9-18時）の最高気温」「明日日中（9-18時）の最高気温、明日朝（0-9時）の最低気温」。誤差は（予報値）−（実況値） | **書かれていない**。実況値をどの観測（10分値・正時の値）から取るかも書かれていない |

### 確かめられなかった
- **気象庁防災情報 XML の解説資料**：「府県天気予報，地域時系列予報（Ｒ１）_解説資料.pdf」。解説資料整理表（jmaxml_20261118_manual_list.pdf）で名前は確かめた。
  - ただし、中身は ZIP（解説資料セット、約 12 MB）の中にしか無い。この作業の環境からは xml.kishou.go.jp に届かず、WebFetch では ZIP を開けない。そのため、**気象庁の置いている原本は読めなかった**。
- 第三者（dmdata.jp）が置いている写し（`docs/jma/manual/0301-0301.pdf`、「府県天気予報（Ｒ１）XML の解説」令和２年１０月１日 気象庁）は読んだ。
  - 予想気温の期間は、始まりの時刻と長さで書く。「今日日中」は今日９時、「明日朝」は明日０時から。長さは「今日日中」「明日日中」「明日朝」が９時間（“PT9H”）。
  - **終わりの時刻を含むかは書かれていない**。気象庁の原本と同じものかは確かめていない。

### まとめ（R1）
- **18時ちょうど（9時ちょうど）の観測値が範囲に入るかは、読んだどの原文にも書かれていない。**
- 推測：XML は「始まり＋長さ（PT9H）」で書かれている。ISO 8601 の期間の書き方では、終わりを含まない読み方が多い。ただし、気象庁がそう決めているとは、どこにも書かれていない。
- 使い道に関わる事実（リポジトリ）：
  - docs/time-bands.md 5章は、点の値（気温）を「始まりを含み、終わりを含まない」と決めている。
  - 一方、src/ui/forecastHistory/actual.ts は、9時も18時も含めている（`at(9, 18)`・`at(0, 9)`）。
  - どちらに合わせるかは、原文からは決まらない（メインが決める）。

## R2　Open-Meteo の値の定義

### 確かめた
- **予報 API（/en/docs）の hourly `precipitation`**：
  - 有効な時間は「Preceding hour sum」、単位は「mm (inch)」。
  - 説明は「Total precipitation (rain, showers, snow) sum of the preceding hour」。
  - rain・showers も「Preceding hour sum」。一般の注意として、ほとんどの変数はその時刻の瞬間の値で、降水などは前の1時間の平均か合計、とある。
  - **→「前1時間の合計（mm）」で、強さ（mm/h）ではない。**
- Historical Weather API の `precipitation` も同じ定義（「sum of the preceding hour」、0.1 mm 単位）。
- **Air Quality API（/en/docs/air-quality-api）の `domains`**：
  - 既定は `auto`。説明は「Automatically combine both domains auto or specifically select the European cams_europe or global domain cams_global.」。
  - 「The European and global domain are not coupled and may show different forecasts」とも書かれている。
- データの出どころ（同じページ）：
  - CAMS Europe：0.1°（約 11 km）、1時間ごと、2023年10月から。
  - CAMS Global：0.4°（約 45 km）、**3時間ごと**、2022年8月から。
  - 出典表示は、CAMS ENSEMBLE と Open-Meteo の両方が要る。
- 変数：`pm2_5`・`pm10`・`dust`（μg/m³、地上 10 m、瞬間の値）、`aerosol_optical_depth`（550 nm、大気全体、単位なし、瞬間の値）。

### 推測・確かめられなかった
- `domains` を指定しないとき（auto）は、「2つを組み合わせる」としか書かれていない。高知のようにヨーロッパの外の点で cams_global になるかは、**原文には書かれていない**。
  - 推測：CAMS Europe はヨーロッパだけの領域なので、高知では cams_global の値になる。リポジトリ（docs/data-map.md）でも、受信の記録のモデルを cams_global と書いている。
- cams_global は「3時間ごと」と書かれているのに、API は1時間ごとの値を返す。間の時間が補間かどうかは確かめていない。

### 使い道に関わる事実（リポジトリ）
- worker/src/skyHistory.ts の `SKY_HISTORY_UNITS.rain` は `"mm/h"`。
  - 値は open-meteo.ts の hourly `precipitation` で、上の定義では「前1時間の合計 mm」。
  - 1時間の合計なので、数字は「その1時間の平均の強さ mm/h」と同じになる。ただ、名前としては mm（前1時間）が原文どおり。
  - docs/data-map.md 55行には「雨の強さ（mm/h）・量（mm）・確率（%）は混ぜない」とある。
- 時刻のそろえ方は合っている：open-meteo.ts は「hour n covers (n-1):00–n:00」で、その時刻の行に入れている。
- worker/src/airQuality.ts の要求は `domains` を付けていない（`hourly`・期間・`timezone` だけ）。つまり既定の auto。

## R3　長い期間の1時間ごとの値を持つ方法（似た日の検索・希少性の土台）

**実際にまとめて取ることはしていない。** 読んだのは、条件を確かめるためのページと、高知の時別値・10分値の表を各1日分（数ページ）だけ。

| 入手方法 | 期間 | 要素・粒度（高知） | 条件・ライセンス | 確かめたこと／確かめられなかったこと |
|---|---|---|---|---|
| **過去の気象データ検索（etrn）の時別値の表**（hourly_s1、高知 47893） | 1965-01-01 の表もある | 1965：気温・風は3時間ごと、気圧・湿度・雲量は6時間ごと、雨は毎時。1991：気温は毎時、日照・日射は毎時、天気・雲量・視程は3時間ごと。視程・天気が毎時になるのは 2020-02 から（KC-04、shared/availability.ts） | 公共データ利用規約（出典の記載・加工の明記）。**まとめての取得・自動の取得の決まりは、利用規約にも、気象データ高度利用ポータルの「利用上の留意事項」（developer/ryuui.pdf）にも書かれていない**。robots.txt は 404（11/23・24 に確かめた） | 1日1ページなので、30年分は約 11,000 ページ（計算）。許可も禁止も書かれていない。量と速さは、こちらで決める必要がある |
| **etrn の10分値の表**（10min_s1） | **2008-06-25 から**（ページに「現在10分値データの閲覧可能な日は、2008年6月25日以降です」） | 気圧・降水・気温・湿度・風・最大瞬間・日照。**視程・天気の列は無い**（KC-04） | 同上 | 1日1ページ |
| **過去の気象データ・ダウンロード**（risk/obsdl） | 読んだヘルプは「昨日までの気象観測データ」。始まりの日は書かれていない | ヘルプ（help2）で読めたのは日別値・7日別値。時別値を選べるかは、ページが JS で読めず、**確かめられなかった** | 画面に「選択済みのデータ量 … 上限」がある（検索結果の抜粋、未確認）。お知らせに「本ページの運用を再開しました」（2025.4.21、抜粋。休止の理由は未確認） | CSV の形はヘルプ（help3）にある |
| **気象庁クラウドの気象観測統計値ファイル**（配信資料に関する技術情報 第678号、令和8年6月8日） | 地上気象観測 10分・時別値：2008-06-25 以降。アメダス 10分・時別値：新形式 2021-03-02〜、旧形式 2008-03-26〜2022-10-02 | 10分・時別値（バイナリ、1地点1か月1ファイル、月ごとの全地点の tar.gz。地上は約 40 MB） | 「令和８年７月頃を予定」。**誰が使えるか・有料か・気象業務支援センター経由かは、この資料に書かれていない** | 高知（地上気象観測の官署）が入るかは、地点の一覧（別紙）を読んでおらず未確認 |
| **Open-Meteo Historical Weather API**（ERA5 など） | ERA5 1940〜（0.25°、約 25 km、毎時、5日遅れ）。ERA5-Land 1950〜（0.1°、約 11 km、毎時）。ECMWF IFS 2017〜（9 km、毎時） | モデルの格子の値（観測ではない）。「返す格子は求めた座標から数 km 離れることがある」、標高で補正 | CC BY 4.0、出典「Generated using Copernicus Climate Change Service information 2022」と Open-Meteo。無料は商用でない利用だけ。料金のページ：10 変数か 2 週間を超える要求は、複数回の呼び出しとして数える（2週間×15変数＝1.5 回） | 計算：1地点 85年（1940〜）×10変数は、約 2,200 回分。無料の 1日 10,000 回の中に入る。料金のページの要約に「Historical は Professional 以上」とあったが、これは商用のプランの話かどうか読み切れていない（未確認） |
| 気象業務支援センターの過去データ（有料の配布） | — | — | — | **読んでいない（未確認）** |

### 推測（R3）
- 観測そのもの（高知の地点）を数十年分、毎時でそろえられるのは、気象庁の時別値（etrn）だけ。
  - ただし、天気・視程・雲量は古い年ほど3時間ごとになる。ここまでは確かめた（1965・1991 の各1日）。年ごとの変わり目は確かめていない。
- まとめて取るのを気象庁が禁じる文は見つからなかった。一方、許す文も無い。
  - 「似た日の検索・希少性」の土台にするなら、次の2つを決めてから取るのがよい。
    - 取る量と間隔（例：1日に何ページ、何秒おき）。
    - 原文の保存（R2）。
  - 気象庁クラウドの統計値ファイル（678号）の使い方が分かれば、10分値はそちらがまとまっている。
- Open-Meteo Historical は、期間（1940〜）と手軽さでは一番。ただしモデルの格子の値なので、高知の観測とは別物になる。「混ぜない」の決まりに合わせるなら、観測とは別の列・別の出典として持つことになる。

## R4　アメダス10分値の原本（R2、worker/src/amedasArchive.ts）の中身

### 確かめた（リポジトリから）
- 保存の仕組み：
  - 気象庁 bosai の地点の JSON（`/bosai/amedas/data/point/<地点>/<YYYYMMDD>_<HH>.json`、3時間ごと、10分ごと18回分）を、**読み解かずに原本のまま** gzip する。
  - 置き場所は R2 `amedas/point/<地点>/<yyyy-mm>/<YYYYMMDD>_<HH>.json.gz`。
  - D1 `amedas_saved` には、時刻の数・大きさ・SHA-256 だけを残す。中身の項目は、保存のときには見ていない（JSON として読めて、時刻が1つ以上あることだけを確かめる）。
- JSON の形（test/fixtures/current-observations.json・midnight-observations.json、高知 74182、11/8 21:00〜23:40 の17回と 11/9 0:00）：
  - 時刻 `YYYYMMDDhhmmss` ごとに、要素が `[値, 印]` の組。
  - 10分の雨：`precipitation10m`。ほかに `precipitation1h`・`precipitation3h`・`precipitation24h`。
  - 日照：`sun10m`・`sun1h`。
  - 視程：`visibility`（例 20000.0）。
  - 天気：`weather`（正時だけ。17回のうち3回）。
  - そのほか：temp・humidity・pressure・normalPressure・wind・windDirection・gust・gustDirection・maxTemp・minTemp・snow 系。最高・最低・突風には時刻（`{hour, minute}`）が付く。
- 欠測・値なしの書き方（見えた範囲）：
  - 印 0 は値あり。
  - `snow` は `[null, 5]`（値なし）。`snow1h` などは `[0, 6]`。
  - worker/src/amedas.ts の `value()` は、**印が 0 で数のときだけ**値として使い、それ以外は null（欠測）にしている。
- 単位（リポジトリの扱い）：
  - 視程は m。amedas.ts が 1000 で割って km にしている。KC-04 でも、ふだん 20000 m、雨の日 6,010〜10,480 m を見た。
  - 1時間の雨は mm、日照は h として、行の rain・sun に入れている（`precipitation1h`・`sun1h`）。

### 確かめられなかった
- **R2 の実物は読めなかった。** この作業の環境には、R2 に入る手段も鍵も無く、使ってもいない。
- **気象庁の、bosai のアメダス JSON の項目・単位・印の意味を書いた原文は見つからなかった。** 次のものは確かめていない：
  - `precipitation10m` の単位（mm と思われる）。
  - `sun10m` の単位（分か時間か）。
  - 印 5・6 などの意味。
- 第三者の説明（weather.time-j.net のアメダス10分値アーカイブ）：`precipitation10m` は mm、`sun10m` は **min（分）**、`sun1h` は h、`visibility` は m。品質の印は「気象庁の配信のまま。0 が正常」。ほかの番号の意味は書かれていない。気象庁の資料は挙げていない。**気象庁の原文ではないので、確かめたことには入れない。**
- 手元の見本は夜の17回だけで、`sun10m` は全部 0、雨も全部 0.0 だった。昼の日照・雨の降った時の値の姿は見ていない。

### まとめ（R4）
- 降水パターン（第1段）に10分の雨を使うことはできそう（推測）。R2 の原本に `precipitation10m` が10分ごとに入っている形だから。
  - ただし、保存が始まったのは #（アメダスの保存の PR）のマージからで、それより前は無い。
  - 2008-06-25 以降は、etrn の10分値の表に降水の列がある（取り直せる）。
- 使う前に、次の2つを確かめる必要がある。
  - 単位と印の意味（気象庁の原文が無ければ、etrn の10分値の表と同じ時刻で突き合わせる）。
  - R2 の実物の中身（雨の日を含む）。

## 出どころ（ページそのものを読んだもの）
- 気象庁｜気象庁ホームページについて https://www.jma.go.jp/jma/kishou/info/coment.html
- 気象庁｜予報用語 時に関する用語 https://www.jma.go.jp/jma/kishou/know/yougo_hp/toki.html
- 気象庁｜予報用語 気温に関する用語 https://www.jma.go.jp/jma/kishou/know/yougo_hp/kion.html
- 気象庁｜天気予報（府県天気予報の解説） https://www.jma.go.jp/jma/kishou/know/kurashi/yoho.html
- 気象庁｜天気予報の検証方法の説明 https://www.data.jma.go.jp/yoho/kensho/explanation.html
- 気象庁｜天気予報の検証結果の見方（PDF） https://www.data.jma.go.jp/fcd/yoho/kensho/tenki.pdf
- 気象庁｜XML 技術資料 https://xml.kishou.go.jp/tec_material.html、解説資料整理表 https://xml.kishou.go.jp/jmaxml_20261118_manual_list.pdf
- 気象庁｜気象データ高度利用ポータル https://www.data.jma.go.jp/developer/index.html、利用上の留意事項 https://www.data.jma.go.jp/developer/ryuui.pdf
- 気象庁｜過去の気象データ・ダウンロード（ヘルプ）https://www.data.jma.go.jp/risk/obsdl/top/help2.html・help3.html・help4.html（本体 index.php は JS で中身が読めなかった）
- 気象庁｜過去の気象データ検索 時別値（高知 1965-01-01・1991-01-01）、10分値（2005-01-01、期間外の表示）
- 気象庁｜配信資料に関する技術情報 第678号 https://www.data.jma.go.jp/suishin/jyouhou/pdf/678.pdf
- Open-Meteo｜robots.txt、Weather Forecast API https://open-meteo.com/en/docs、Air Quality API https://open-meteo.com/en/docs/air-quality-api、Historical Weather API https://open-meteo.com/en/docs/historical-weather-api、Terms https://open-meteo.com/en/terms、Pricing https://open-meteo.com/en/pricing
- 第三者：dmdata.jp の「府県天気予報（Ｒ１）XML の解説」の写し https://dmdata.jp/docs/jma/manual/0301-0301.pdf、weather.time-j.net のアメダス10分値アーカイブ https://weather.time-j.net/data/amedas/

出典：気象庁ホームページ（上のページを読んで、内容をまとめた。まとめはこの文書の責任）。
