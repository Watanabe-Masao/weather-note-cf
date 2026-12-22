// ページの終わりの裏付け：資料と注記（12/22 渡辺さん「暦の小さな話と資料、注記が同じ重さ」）。
// 読みものの「暦の小さな話」とは分け、たたんで静かに置く。挿絵の「AI 生成」の表示は、たたんでいても見える所に残す。
import type { ReactNode } from "react";
import { ChevronIcon } from "../ui/icons";

export function Colophon({ sources, notes, credit }: { sources: readonly string[]; notes: readonly ReactNode[]; credit?: string }) {
  return (
    <footer className="koyomi-colophon">
      {credit && <p className="koyomi-colophon-credit">挿絵：{credit}</p>}
      <details>
        <summary>
          {sources.length > 0 ? `資料 ${sources.length} 件と注記` : "注記"}
          <ChevronIcon dir="right" />
        </summary>
        {sources.length > 0 && (
          <ol>
            {sources.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        )}
        {notes.map((n, i) => (
          <p key={i}>{n}</p>
        ))}
      </details>
    </footer>
  );
}
