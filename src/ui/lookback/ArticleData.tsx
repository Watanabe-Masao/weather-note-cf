// 記事の末尾の「この記事で見たデータ」（畳んでおく）：見た物・使っていない物・取れない物とそのわけ（2026-12-26 渡辺さん
// 「見れない、見ていないのか、データを取得していないだけなのか…明示すべき」）。行は ../dataAbout/lines.ts が一覧から作る。
import { useState } from "react";
import type { LookbackData } from "../../../shared/lookback";
import { briefs, noneGroups, seenLines } from "../dataAbout/lines";
import { DataSheet } from "../dataAbout/DataSheet";
import { DATA_WORDS as W } from "../dataAbout/words";
import { Button } from "../kit";

const List = ({ items }: { items: string[] }) => (
  <ul>
    {items.map((t) => (
      <li key={t}>{t}</li>
    ))}
  </ul>
);

export function ArticleData({ data }: { data: LookbackData }) {
  const [open, setOpen] = useState(false);
  const unused = briefs(data.unused);
  const failed = briefs(data.failed);
  const none = noneGroups(data.none);
  return (
    <details className="lb-data">
      <summary>
        <span>{W.article}</span>
        <small>{W.counts(briefs(data.used).length, briefs(data.none).length)}</small>
      </summary>
      <h4>{W.seen}</h4>
      <List items={seenLines(data.used)} />
      {unused.length > 0 && (
        <>
          <h4>{W.unused}</h4>
          <p>{unused.join("、")}。</p>
          <p>{W.unusedWhy}</p>
        </>
      )}
      {failed.length > 0 && (
        <>
          <h4>{W.failed}</h4>
          <List items={failed} />
        </>
      )}
      {none.length > 0 && <h4>{W.none}</h4>}
      {none.map((g) => (
        <div key={g.why}>
          <h5>{g.why}</h5>
          <List items={g.items} />
        </div>
      ))}
      <Button kind="quiet" size="sm" onClick={() => setOpen(true)}>
        {W.toList}
      </Button>
      {open && <DataSheet onClose={() => setOpen(false)} />}
    </details>
  );
}
