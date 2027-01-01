// いちばん上の見出し：題字・ページの切り替え（今日・単日・比べる・並べる、1/1 渡辺さんの順）・「…」（記録と設定、1/1 渡辺さん B 案）。
import type { WeatherStore } from "../data/store";
import { Brand } from "../ui/Brand";
import { GearIcon } from "../ui/icons";
import { IconButton, Segmented } from "../ui/kit";

import { HeadMenu } from "./HeadMenu";

export type AppPage = "today" | "single" | "compare" | "lineup";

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
            // 名前は中身のとおり。「単日」は「日ごと」（12/18 渡辺さん）から 1/1 に替えた。
            { id: "single", label: "単日" },
            { id: "compare", label: "比べる" },
            { id: "lineup", label: "並べる" },
          ]}
          onChange={onPage}
        />
        {report ? (
          <HeadMenu report={report} onSettings={onSettings} />
        ) : (
          // ログインしていなければ、まとめる物が設定 1 つなので、今までどおり歯車で直に開く。
          <IconButton label="設定" onClick={onSettings}>
            <GearIcon />
          </IconButton>
        )}
      </div>
    </header>
  );
}
