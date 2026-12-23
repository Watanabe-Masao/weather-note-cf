// わざと壊す一覧（test/wpe/breaks.json）を分けて回し、結果をまとめる所。scripts/wpe-breaks.mjs と .github/workflows/wpe-breaks.yml が使う。
// 分けた一部が途中で止まっても「全部通った」と言わないよう、結果の無い id は「確かめられなかった」として不合格に数える。

/** 試験の出力から、落ちた試験の名前を読む。CI の上では文字に色の印（ESC [ … m）が付き、行の頭の × が隠れるので、先に外す。 */
export function failedNames(out) {
  return [...out.replace(/\u001b\[[0-9;]*m/g, "").matchAll(/^\s*(?:×|✗|FAIL)\s+(.+)$/gm)].map((m) => m[1].trim());
}

/** 「2/4」の 2 番目の組。順に配るので、時間のかかる試験が 1 つの組に固まりにくい。 */
export function shard(list, spec) {
  const m = /^(\d+)\/(\d+)$/.exec(spec ?? "");
  const [i, n] = m ? [Number(m[1]), Number(m[2])] : [0, 0];
  if (i < 1 || i > n) throw new Error(`--shard は 1/4 の形で書く（受け取ったもの：${spec}）`);
  return list.filter((_, k) => k % n === i - 1);
}

/** 一覧の全部の id について、合格か、不合格・確かめられなかったかを決める。rows は各組の結果をつないだもの。 */
export function judge(list, rows) {
  const by = new Map(rows.map((r) => [r.id, r]));
  const failed = [];
  for (const b of list) {
    const r = by.get(b.id);
    if (!r) failed.push({ id: b.id, kind: b.kind, file: b.file, note: "結果が無い（回す途中で止まった）。確かめられなかった" });
    else if (r.ok !== true) failed.push({ id: b.id, kind: b.kind, file: b.file, note: r.note });
  }
  return { total: list.length, failed };
}

/** issue と実行のまとめに書く文。 */
export function report({ total, failed }, { sha, url }) {
  const head = `わざと壊す試し：${total} 件中 ${total - failed.length} 件で、壊すと落ち、戻すと通った（${sha}、[実行の記録](${url})）。`;
  if (!failed.length) return `${head}\n`;
  const cell = (s) => String(s).replaceAll("|", "\\|").replace(/\s+/g, " ");
  return [
    head,
    "",
    "下の決まりは、いま破っても試験で気づけないおそれがある。アプリの動きが壊れたという知らせではない。",
    "手元で `npm run wpe-breaks -- <id>` を回し、守りが移ったなら壊す所を直し、試験が無いなら足す（`docs/runbook.md` の 1 章）。",
    "",
    "| id | 破り方 | 壊した所 | 記録 |",
    "|---|---|---|---|",
    ...failed.map((f) => `| ${cell(f.id)} | ${cell(f.kind)} | \`${cell(f.file)}\` | ${cell(f.note)} |`),
    "",
  ].join("\n");
}
