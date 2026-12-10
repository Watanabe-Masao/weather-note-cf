// 開いたときにだけ描く大きい画面は、開くときに読む（#569 の保留、調査 R9・11/30）。最初の読み込み（1つの塊で約 1.5MB）を減らす。
// 1回目：満月の物語・設定・管理者の画面・β の根拠の画面（合わせて約 344kB、gzip 約 101kB）。
// Service Worker が assets を先に入れるので、2回目からは端末から読む。読んでいる間は何も出さない（シートの開く動きの間に終わる）。
import { lazy, Suspense, useState, type ComponentType } from "react";

export const MoonStory = lazy(() => import("./MoonStory").then((m) => ({ default: m.MoonStory })));
export const Settings = lazy(() => import("./Settings").then((m) => ({ default: m.Settings })));
export const AdminPage = lazy(() => import("../account/AdminPage").then((m) => ({ default: m.AdminPage })));
export const BasisSheet = lazy(() => import("../beta/BasisSheet").then((m) => ({ default: m.BasisSheet })));

// 2回目（改善レビュー 12/10 R-03）：開いたときだけ使うシート。1 つずつ最初の読み込みから外して大きさを測った（PR の説明）。
// 読み込みを待つ間は何も出さない。呼ぶ側に Suspense を置かなくてよいよう、ここで包む。
// 最初の画面を描いたあと、手が空いたときに先に読んでおく（preloadSheets）。読み終えたものは、押したその場で描く
// （lazy のままだと、読み終えていても 1 回は待ちが入り、開くのが一拍遅れるため）。まだ読めていなければ、読むのを待って描く。
const loaders: (() => Promise<unknown>)[] = [];
function suspended<P extends object>(load: () => Promise<ComponentType<P>>) {
  let ready: ComponentType<P> | null = null;
  const loadOnce = () => load().then((c) => (ready = c));
  loaders.push(loadOnce);
  const C = lazy(() => loadOnce().then((c) => ({ default: c })));
  return function Suspended(props: P) {
    // 開いた時点で決めて、開いている間は変えない（途中で読み終えても、描き直して状態を失わないように）。
    const [Ready] = useState(() => ready);
    if (Ready) return <Ready {...props} />;
    return (
      <Suspense fallback={null}>
        <C {...props} />
      </Suspense>
    );
  };
}
export const YearReview = suspended(() => import("./YearReview").then((m) => m.YearReview));
export const MonthReview = suspended(() => import("./MonthReview").then((m) => m.MonthReview));
export const CalendarModal = suspended(() => import("./CalendarModal").then((m) => m.CalendarModal));
export const ConditionSheet = suspended(() => import("./ConditionSheet").then((m) => m.ConditionSheet));
export const FeelSheet = suspended(() => import("./FeelSheet").then((m) => m.FeelSheet));
export const DaySummaryCard = suspended(() => import("./DaySummaryCard").then((m) => m.DaySummaryCard));
export const TyphoonSheet = suspended(() => import("./TyphoonSheet").then((m) => m.TyphoonSheet));
export const ReportSheet = suspended(() => import("../beta/ReportSheet").then((m) => m.ReportSheet));

/** 開いたときだけ使うシートを、手が空いたときに先に読む（最初の読み込みには入れない）。失敗しても、開くときにもう一度読む。 */
export function preloadSheets() {
  const run = () => loaders.forEach((load) => load().catch(() => {}));
  if ("requestIdleCallback" in window) window.requestIdleCallback(run, { timeout: 3000 });
  else setTimeout(run); // requestIdleCallback の無いブラウザ（Safari）：描いたあとすぐ
}
