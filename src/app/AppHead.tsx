// いちばん上の見出し：題字・ページの切り替え（今日・比べる・日ごと）・記録・設定。
import type { WeatherStore } from "../data/store";
import { Brand } from "../ui/Brand";
import { GearIcon } from "../ui/icons";
import { Button, CheckGlyph, IconButton, Segmented } from "../ui/kit";

export type AppPage = "today" | "compare" | "single";

export function AppHead({ store, page, onPage, report, onSettings }: {
  store: WeatherStore | null;
  page: AppPage;
  onPage: (p: AppPage) => void;
  /** 記録のボタン（ログイン中だけ。null は出さない）。 */
  report: { saved: boolean; onOpen: () => void } | null;
  onSettings: () => void;
}) {
  return (
    <header className="app-head">
      <Brand store={store} />
      <div className="app-head-actions">
        {/* 比較｜1日 (#247): whether the comparison day is shown; the rest of the screen stays. */}
        <Segmented
          label="見かた"
          value={page}
          options={[
            { id: "today", label: "今日" },
            // 名前は中身のとおり（12/18 初見の予行：「1日」で何日分もの表が出て迷った。渡辺さん「今日・比べる・日ごと」）。
            { id: "compare", label: "比べる" },
            { id: "single", label: "日ごと" },
          ]}
          onChange={onPage}
        />
        {report && (
          <Button size="sm" className="head-report" onClick={report.onOpen} aria-label={report.saved ? "記録しました。もう一度記録する" : "今の観察を記録する"}>
            {/* 記録したあとも字は「記録」のまま、✓ だけ足す（12/25 渡辺さん：「記録しました」に広がると題字が縮んだ） */}
            {report.saved && <CheckGlyph />}
            記録
          </Button>
        )}
        <IconButton label="設定" onClick={onSettings}>
          <GearIcon />
        </IconButton>
      </div>
    </header>
  );
}
