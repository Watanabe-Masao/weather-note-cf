// 起動の時間の記録（src/startupTiming.ts）を、管理者の「全部コピー」に付ける文にする。測る側は最初に読む JS に入るので、文は管理者の置き場に分けてある。
import { BUDGET } from "../../shared/budgets";
import { readStartup, type StartupRecord } from "../startupTiming";

/** 自前の上限（shared/budgets.ts、A03）を越えた回に添える。端末から読んだ回（通信なし）だけで見る（通信した回は回線で変わるため）。 */
const over = (r: StartupRecord) => {
  const cap = r.mode === "compare" ? BUDGET.startupCompareMs : r.mode === "day" ? BUDGET.startupDayMs : null;
  return cap != null && r.view != null && r.jsKb === 0 && r.view > cap ? `（上限 ${(cap / 1000).toFixed(1)}秒を越えた）` : "";
};

/** 「全部コピー」に付ける行。 */
export function startupText(list: StartupRecord[] = readStartup()): string {
  if (!list.length) return "この端末の起動の時間：まだ記録がありません（開き直すと記録されます）";
  const ms = (v: number | null) => (v == null ? "—" : `${(v / 1000).toFixed(2)}秒`);
  return [
    "この端末の起動の時間（新しい順、端末にだけ5回分）",
    ...list.map(
      (r) =>
        `- ${r.at.slice(5, 16).replace("T", " ")}（UTC）${r.mode ? `・${r.mode === "day" ? "1日" : "比較"}` : ""}：最初の描画 ${ms(r.fcp)}・数字が出るまで ${ms(r.view)}${over(r)}・JS ${r.jsCount}本 ${r.jsKb == null ? "—" : r.jsKb === 0 ? "通信なし（端末から）" : `${r.jsKb}kB 通信`}${r.sw ? "" : "・Service Worker なし（初めて／更新直後）"}${r.storeMs != null ? `・ストアの準備 ${r.storeMs}ms` : ""}${r.pruneMs != null ? `・後の片付け ${r.pruneMs}ms` : ""}${r.targetMs != null ? `・見ている日の数字 ${ms(r.targetMs)}` : ""}${r.compareMs != null ? `・比べる日の数字 ${ms(r.compareMs)}` : ""}${r.prefetchMs != null ? `・ほかの比べ方の先読み ${ms(r.prefetchMs)}から（${r.prefetchDays ?? 0}日）` : ""}`,
    ),
  ].join("\n");
}
