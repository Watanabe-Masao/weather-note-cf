// 操作は kit の部品で作る (2026-11-18 渡辺さん「新しく作成したページはエンジンに則っていない」)：Button・IconButton・Chip・
// Segmented・Slider は押せる範囲・角・影・選んでいる見た目が決まりどおり。素の <button> は、カードそのものを押す所（行・マス・
// 値の札）のような部品にならないものだけで、ファイルごとの数を増やさない（減らしたら下の一覧も下げる）。新しいファイルは 0。
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "../../src");
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : f.endsWith(".tsx") ? [p] : [];
  });

/** Raw <button> elements allowed per file (2026-11-18). */
const ALLOWED: Record<string, number> = {
  "beta/ReportSheet.tsx": 1,
  // 空の写真「アプリで撮る」：カメラのシャッター（丸いボタンそのもの。11/29）。
  "account/SkyCamera.tsx": 1,
  "beta/AfterAnswer.tsx": 1,
  "ui/HourCompare.tsx": 1,
  "ui/hours/HourChart.tsx": 1,
  "ui/hours/HourLegend.tsx": 1,
  "ui/hours/LightStrip.tsx": 1,
  "ui/ConditionSheet.tsx": 4,
  "ui/CompareBoard.tsx": 1,
  "ui/TyphoonSheet.tsx": 4,
  "ui/ShortHistoryBoard.tsx": 2,
  "ui/forecastHistory/DayRows.tsx": 1,
  // 出した日ごとの表：数のますを押す（ますそのものを押して、発表元と印が無いわけの吹き出し。12/20）。
  "ui/forecastHistory/IssueTable.tsx": 1,
  // 週間天気予報の表：日の列を押す（列そのものを押す、カレンダーと同じ）。
  "ui/forecastHistory/IssueWeek.tsx": 1,
  // 七十二候の糸：糸の頭（丸い挿絵と 1 字そのものを押す。横になぞっても選ぶので、radio の役の素のボタン。12/22）。
  "koyomi/KouIndex.tsx": 1,
  "ui/SunTestBoard.tsx": 3,
  "ui/MonthReview.tsx": 2,
  "ui/month/MonthCalendar.tsx": 4,
  "ui/ModalSheet.tsx": 1,
  "ui/Settings.tsx": 9,
  "ui/DateNav.tsx": 3,
  // カレンダー：…、年の概要・月の概要の1行（文字のリンク、点線の下線。11/22）。
  "ui/CalendarModal.tsx": 5,
  "ui/DayDetail.tsx": 4,
  // 月のこよみ：カレンダーの日のマス（マスそのものを押す、カレンダーと同じ）。
  "ui/MoonSheet.tsx": 1,
  // 満月の呼び名：一覧の行（行そのものを押して開く、予報の一覧の行と同じ）。
  "ui/FullMoonSheet.tsx": 1,
  // 見出しのロゴ：空のイベントの日の帯の絵（ロゴそのものを押す）。
  "ui/Brand.tsx": 2,
  // 満月の物語：本棚の本の背（背そのものを押して取り出す）と、場面の下のドットの列（押した所に近いコマへ。11/20 20:17）。
  "ui/MoonStory.tsx": 2,
  // 空のイベントの説明：物語の入口の小さな本（本そのものを押して開く、本棚の背と同じ。11/21）。
  "ui/EventSheet.tsx": 1,
  "ui/DaySummaryCard.tsx": 1,
  "ui/CompareSummary.tsx": 3,
  "ui/StatusBar.tsx": 1,
  "ui/BandMap.tsx": 2,
  "App.tsx": 1,
  "app/SheetHead.tsx": 2,
  // 見出しの下の「高知の天気」と今の節気（文字の行そのものを押す、年の概要の 1 行と同じ。11/29・12/21）。
  "koyomi/HeadLine.tsx": 2,
  // 項目の帯：仲間の名前と項目のタブ（絵の下に名前の縦組み、role="tab"。Chip の横組み・aria-pressed とは別の部品。11/22）。
  // 1日の「まとめ」（帯の先頭、開いた形と閉じた形、2026-11-24）：仲間の札と同じ作り。
  "ui/ItemBar.tsx": 5, // 狭い幅で、開いた仲間の選んでいる項目1つ（#569、11/30）。ほかの項目のボタンと同じ形の tab
  // 年の概要：目立った日の日付（押すとその月の概要。表の頭の日付と同じ点線のリンク、11/22）。
  "ui/YearReview.tsx": 1,
  "account/AdminSheet.tsx": 12,
  "account/NotifySection.tsx": 9,
  "account/ResearchSheet.tsx": 2,
  "account/ReauthForm.tsx": 1,
  "account/AccountSection.tsx": 9
};

describe("操作は kit の部品", () => {
  it("no file has more raw <button> than its allowance (kit.tsx itself is the parts)", () => {
    const over = files(SRC)
      .map((p) => ({ f: p.slice(SRC.length + 1), n: (readFileSync(p, "utf8").match(/<button\b/g) ?? []).length }))
      .filter(({ f, n }) => f !== "ui/kit.tsx" && n !== (ALLOWED[f] ?? 0))
      .map(({ f, n }) => `${f}: ${n}（一覧 ${ALLOWED[f] ?? 0}）`);
    expect(over).toEqual([]);
  });
});
