// 開いたときにだけ描く大きい画面は、開くときに読む（#569 の保留、調査 R9・11/30）。最初の読み込み（1つの塊で約 1.5MB）を減らす。
// 1回目：満月の物語・設定・管理者の画面・β の根拠の画面（合わせて約 344kB、gzip 約 101kB）。
// Service Worker が assets を先に入れるので、2回目からは端末から読む。読んでいる間は何も出さない（シートの開く動きの間に終わる）。
import { lazy, useEffect, useState, type ComponentType } from "react";
import { ModalSheet } from "./ModalSheet";
import { Button } from "./kit";

export const MoonStory = lazy(() => import("./MoonStory").then((m) => ({ default: m.MoonStory })));
export const Settings = lazy(() => import("./Settings").then((m) => ({ default: m.Settings })));
export const AdminPage = lazy(() => import("../account/AdminPage").then((m) => ({ default: m.AdminPage })));
export const BasisSheet = lazy(() => import("../beta/BasisSheet").then((m) => ({ default: m.BasisSheet })));

// 2回目（改善レビュー 12/10 R-03）：開いたときだけ使うシート。1 つずつ最初の読み込みから外して大きさを測った（#930 の説明）。
// 最初の画面を描いたあと、手が空いたときに先に読んでおく（preloadSheets）。読み終えたものは、押したその場で描く。
// まだ読めていないときは、そのシートの場所に「読み込んでいます」、読めなかったときは「読み込めませんでした」と
// 「読み込み直す」を出す（外部の確かめ 12/10：前は読み込みに失敗するとアプリ全体がエラーになった）。閉じるボタンはいつも押せる。
// 一度失敗した読み込みはブラウザが覚えていて、同じ画面のままもう一度読んでもすぐ失敗する（CI の Chromium で確かめた）ので、
// 直すときは画面ごと読み込み直す。通知から開いた記録は URL に時刻が残っているので、読み込み直すと同じ記録が開く。
const loaders: (() => Promise<unknown>)[] = [];
/** 画面の中の欄を読んでいる間・読めなかったときの言葉。 */
export function InlineWaiting({ failed }: { failed: boolean }) {
  return failed ? (
    <div className="ds-note" role="alert">
      <p>読み込めませんでした。電波のよい所で、画面を読み込み直してください。</p>
      <Button onClick={() => location.reload()}>読み込み直す</Button>
    </div>
  ) : (
    <p className="ds-note" role="status">
      読み込んでいます…
    </p>
  );
}
function suspended<P extends object>(title: string, load: () => Promise<ComponentType<P>>, inline = false) {
  let ready: ComponentType<P> | null = null;
  let pending: Promise<ComponentType<P>> | null = null;
  const waiters = new Set<() => void>();
  // 読み込み中は 1 回だけ読む。失敗したら覚えておかない（次に開いたときにもう一度試す）。
  const loadOnce = () =>
    (pending ??= load().then(
      (c) => {
        ready = c;
        waiters.forEach((w) => w());
        waiters.clear();
        return c;
      },
      (e: unknown) => {
        pending = null;
        throw e;
      },
    ));
  loaders.push(loadOnce);
  function Suspended(props: P) {
    // 開いた時点で読めていればその場で描く。開いている間に読み終えたら、そこで本物に替える。
    const [C, setC] = useState<ComponentType<P> | null>(() => ready);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
      if (C || failed) return;
      let live = true;
      loadOnce().then(
        (c) => live && setC(() => c),
        () => live && setFailed(true),
      );
      return () => {
        live = false;
      };
    }, [C, failed]);
    if (C) return <C {...props} />;
    // 画面の中の欄（inline）：シートは出さず、その欄の場所に同じ言葉を出す。
    if (inline)
      return <InlineWaiting failed={failed} />;
    const onClose = (props as { onClose?: () => void }).onClose ?? (() => {});
    return (
      <ModalSheet title={title} size="fit" onClose={onClose} className="sheet-loading">
        {failed ? (
          <div className="sheet-loading-body" role="alert">
            <p>読み込めませんでした。電波のよい所で、画面を読み込み直してください。</p>
            <Button onClick={() => location.reload()}>読み込み直す</Button>
          </div>
        ) : (
          <p className="sheet-loading-body" role="status">
            読み込んでいます…
          </p>
        )}
      </ModalSheet>
    );
  }
  /**
   * 読み終えたら呼ぶ。読み終えていれば、すぐ呼ぶ。戻り値で取り消す。
   * 通知から開いた記録が、開けるまで通知の時刻を手放さないために（App）。
   */
  const whenReady = (cb: () => void) => {
    if (ready) {
      cb();
      return () => {};
    }
    waiters.add(cb);
    return () => void waiters.delete(cb);
  };
  return Object.assign(Suspended, { whenReady });
}
export const YearReview = suspended("年のふり返り", () => import("./YearReview").then((m) => m.YearReview));
export const MonthReview = suspended("月のふり返り", () => import("./MonthReview").then((m) => m.MonthReview));
export const CalendarModal = suspended("日付を選ぶ", () => import("./CalendarModal").then((m) => m.CalendarModal));
export const ConditionSheet = suspended("比べる日の条件", () => import("./ConditionSheet").then((m) => m.ConditionSheet));
export const FeelSheet = suspended("肌感マップ", () => import("./FeelSheet").then((m) => m.FeelSheet));
export const DaySummaryCard = suspended("その日の要約", () => import("./DaySummaryCard").then((m) => m.DaySummaryCard));
export const TyphoonSheet = suspended("台風", () => import("./TyphoonSheet").then((m) => m.TyphoonSheet));
// 3回目（12/14、段2 の最初に読む JS の予算）：空のイベントの説明（満月・食など）。見出しの印は最初から描くが、説明は押したときだけ。
export const EventSheet = suspended("空のイベント", () => import("./EventSheet").then((m) => m.EventSheet));
export const ReportSheet = suspended("今を記録 β", () => import("../beta/ReportSheet").then((m) => m.ReportSheet));
// 画面の中の欄（12/11）：気温の立ち位置の［この季節］（季節の歩み・年の並び）。押したときに読む。
// 4回目（12/18、今日の答えの点を足した分。渡辺さん「上げずに減らす方法を探す」）：空気の内訳（ヒートマップ）。押したときだけ。
// 太陽のシート（12/19：日ごとの概要の札を骨組みにそろえた分、最初に読む JS を空ける。開いたときだけ使う）。
export const SunSheet = suspended("太陽と月", () => import("./SunSheet").then((m) => m.SunSheet));
// 雨の見込みの板（12/25：今日の雨の棒を足した分、最初に読む JS を空ける。地図・再生・グラフは開いたときだけ使う）。
export const RainNowBoard = suspended("雨の見込み", () => import("./rainNow/RainNowBoard").then((m) => m.RainNowBoard));
// きのうの振り返りの記事の面（日ごとの「発表と実績」の札と、「まとめ」の面の行から開く）。
export const LookbackSheet = suspended("この日の振り返り", () => import("./lookback/LookbackSheet").then((m) => m.LookbackSheet));
// 「データについて」の一覧（12/26、設定と振り返りの記事の末尾から）。開いたときだけ読む。
export const DataSheet = suspended("データについて", () => import("./dataAbout/DataSheet").then((m) => m.DataSheet));
export const AirBreakdownSheet = suspended("空気の質の内訳", () => import("./AirBreakdownSheet").then((m) => m.AirBreakdownSheet));
// 実測が長く止まっているときの注意書き（12/25）。止まっているときだけ使う。
export const SoramameStopNote = suspended("実測の止まり", () => import("./SoramameStopNote").then((m) => m.SoramameStopNote), true);
// 空の読みもの（12/21）：冬至の札の入口から開く読み物。公開済み（src/reading/catalog.ts の TOJI_PUBLISHED）。開いたときだけ読む。
// 次の話を下書きで足すときは、ここを import.meta.env.DEV ? … : null の字に戻す（別のファイルの定数だと build が記事の塊を作る）。
export const ReadingSheet = suspended("空の読みもの", () => import("../reading/ReadingSheet").then((m) => m.ReadingSheet));
// 第 2 話「立春」：下書き。公開するときに DEV の条件を外す（src/reading/catalog.ts の RISSHUN_PUBLISHED と一緒に）。
export const RisshunSheet = import.meta.env.DEV ? suspended("空の読みもの", () => import("../reading/RisshunSheet").then((m) => m.RisshunSheet)) : null;
// 第 3 話「春分」：下書き（SHUNBUN_PUBLISHED）。
export const ShunbunSheet = import.meta.env.DEV ? suspended("空の読みもの", () => import("../reading/ShunbunSheet").then((m) => m.ShunbunSheet)) : null;
// 第 4 話「立夏」：下書き（RIKKA_PUBLISHED）。
export const RikkaSheet = import.meta.env.DEV ? suspended("空の読みもの", () => import("../reading/RikkaSheet").then((m) => m.RikkaSheet)) : null;
// 第 5 話「夏至」：下書き（GESHI_PUBLISHED）。
export const GeshiSheet = import.meta.env.DEV ? suspended("空の読みもの", () => import("../reading/GeshiSheet").then((m) => m.GeshiSheet)) : null;
// 第 6 話「立秋」：下書き（RISSHU_PUBLISHED）。
export const RisshuSheet = import.meta.env.DEV ? suspended("空の読みもの", () => import("../reading/RisshuSheet").then((m) => m.RisshuSheet)) : null;
// 第 7 話「秋分」：下書き（SHUBUN_PUBLISHED）。
export const ShubunSheet = import.meta.env.DEV ? suspended("空の読みもの", () => import("../reading/ShubunSheet").then((m) => m.ShubunSheet)) : null;
// 第 8 話「立冬」：下書き（RITTOU_PUBLISHED）。
export const RittouSheet = import.meta.env.DEV ? suspended("空の読みもの", () => import("../reading/RittouSheet").then((m) => m.RittouSheet)) : null;
/** 季節の空（下書き）。 */
export const SoraSheet = import.meta.env.DEV ? suspended("空の読みもの", () => import("../reading/SoraSheet").then((m) => m.SoraSheet)) : null;
export const MonosashiSheet = import.meta.env.DEV ? suspended("空の読みもの", () => import("../reading/MonosashiSheet").then((m) => m.MonosashiSheet)) : null;
// 暦の豆知識「春分の日と秋分の日は、どう決まる？」：下書き（EQUINOX_DAYS_PUBLISHED）。
export const EquinoxDaysSheet = import.meta.env.DEV ? suspended("暦の豆知識", () => import("../reading/EquinoxDaysSheet").then((m) => m.EquinoxDaysSheet)) : null;
// 暦の「もっと知る」に並べる読みもの：下書きの入口。8 話の題と絵も入っているので、DEV の条件を外すのは全部を公開するとき（先に一部だけ公開するなら、未公開の話の題と絵を分ける）。
export const ReadingShelf = import.meta.env.DEV ? suspended("空の読みもの", () => import("../koyomi/ReadingShelf").then((m) => m.ReadingShelf), true) : null;
// 話の終わりから共通ページへの 1 行：下書き（MONOSASHI_PUBLISHED）。
export const MonosashiGo = import.meta.env.DEV ? suspended("空の読みもの", () => import("../reading/ReadingGo").then((m) => m.MonosashiGo), true) : null;
// 暦のカレンダー（12/21 渡辺さん、見出しの下の暦の 1 行から）。開いたときだけ読む。
export const KoyomiSheet = suspended("暦", () => import("../koyomi/KoyomiSheet").then((m) => m.KoyomiSheet));
export const SeasonWalk = suspended("この季節の歩み", () => import("./SeasonWalk").then((m) => m.SeasonWalk), true);
// 日ごとの「統計」の面（12/25）：押して開く面なので、最初に読む JS から外す。
export const StatsFace = suspended("統計", () => import("./StatsFace").then((m) => m.StatsFace), true);

// 5回目（12/25、構造の見直し）：「比べる」「日ごと」の画面の部品。アプリは「今日」のページから開くので、1 つの塊にして描いたあとに先に読む。
// 部品ごとに分けると、開いたときに 1 つずつ出て画面が動くので、全部がそろってから描く。
type BoardParts = typeof import("./boardParts");
let board: BoardParts | null = null;
let boardPending: Promise<BoardParts> | null = null;
const loadBoard = () =>
  (boardPending ??= import("./boardParts").then(
    (m) => (board = m),
    (e: unknown) => {
      boardPending = null;
      throw e;
    },
  ));

// 最初の画面を描き始める前に頼んでおく（読むのは描くのと並んで進む）。失敗しても、開くときにもう一度読む。
loadBoard().catch(() => {});

/** 「比べる」「日ごと」の部品。`want`（その画面を開いている）の間に読み終えたら、そこで渡す。 */
export function useBoardParts(want: boolean): { parts: BoardParts | null; failed: boolean } {
  const [, redraw] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!want) return; // 描いてからここまでの間に読み終えていることもあるので、board があっても確かめ直す
    let live = true;
    setFailed(false);
    loadBoard().then(
      () => live && redraw(true),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [want]);
  return { parts: board, failed };
}

/**
 * 最初の画面を描いたら、まず「比べる」「日ごと」の部品をすぐ読む（いちばん押されやすく、読めるまで画面が出ない）。
 * 開いたときだけ使うシートは、そのあと手が空いたときに読む（通信を取り合わない）。失敗しても、開くときにもう一度読む。
 */
export function preloadSheets() {
  const sheets = () => loaders.forEach((load) => load().catch(() => {}));
  const whenIdle = () => {
    if ("requestIdleCallback" in window) window.requestIdleCallback(sheets, { timeout: 3000 });
    else setTimeout(sheets); // requestIdleCallback の無いブラウザ（Safari）
  };
  loadBoard().then(whenIdle, whenIdle);
}
