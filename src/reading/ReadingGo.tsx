// ほかの読みものへの 1 行（下書き。開発の画面だけ）。話の終わりから共通ページへ、夏至と秋分の途中から季節の空へ（1/2 渡辺さん、札で「暦のページと話の終わりの両方」）。
// 公開中の冬至のシートからは lazyScreens の MonosashiGo で遅れて読む（絵と題を本番の build に残さない。scripts/reading-drafts.mjs が見張る）。
import { type ComponentType, useState } from "react";
import { MonosashiSheet, SoraSheet } from "../ui/lazyScreens";
import pole from "./art/monosashi-hashira.webp";
import cumulus from "./art/sora-cumulus.webp";
import { MONOSASHI_MINUTES, MONOSASHI_TITLE, SORA_MINUTES, SORA_TITLE } from "./catalog";
import { ReadEntry } from "./ReadEntry";

function Go({ lead, title, minutes, art, end = false, Sheet }: { lead: string; title: string; minutes: number; art: string; end?: boolean; Sheet: ComponentType<{ onClose: () => void }> | null }) {
  const [open, setOpen] = useState(false);
  if (!Sheet) return null;
  return (
    <div className={end ? "rd-read rd-read-end" : "rd-read"}>
      <ReadEntry kicker={lead} title={title} minutes={minutes} art={art} onClick={() => setOpen(true)} />
      {open && <Sheet onClose={() => setOpen(false)} />}
    </div>
  );
}

/** 8 話の終わりから、8 話をつなぐ共通ページへ。 */
export const MonosashiGo = () => <Go lead={"八つの話をつなぐページ"} title={MONOSASHI_TITLE} minutes={MONOSASHI_MINUTES} art={pole} end Sheet={MonosashiSheet} />;

/** 夏至と秋分から、季節の空へ。lead は原稿の〔行き先〕の言葉。 */
export const SoraGo = ({ lead }: { lead: string }) => <Go lead={lead} title={SORA_TITLE} minutes={SORA_MINUTES} art={cumulus} Sheet={SoraSheet} />;
