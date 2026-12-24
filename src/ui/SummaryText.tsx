// 1 日のまとめの 1 行の文を描く。空気の行だけは、見通しの文の後に PM2.5・黄砂の文（src/airSummary.ts）を「。」でつなぐ。
import type { SummaryLine } from "../daySummaryLines";
import { SaidText } from "./SaidText";

export const SummaryText = ({ line: { said, air } }: { line: SummaryLine }) => (
  <>
    {said && <SaidText said={said} />}
    {said && air && "。"}
    {air}
  </>
);
