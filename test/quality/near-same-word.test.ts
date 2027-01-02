// 「ほぼ同じ」「ほぼ予報どおり」の線は 1 か所（2026-12-20 渡辺さん「同じの線を 1 か所に」、型×要素の表の順の 2 番目）。
// 正本：shared/wpe/ledger.ts の WORD_BOUNDS.nearSame（2 つの日の気温の差の大きさがこれ未満なら「ほぼ同じ」。意味ごとに run・word・week・hit の 4 つの名前）。
// 見張り（画面と言葉のファイル src・shared）：
//   1. コメントの外に「ほぼ同じ」「ほぼ予報どおり」を書くファイルは、WORD_BOUNDS.nearSame を読むか、その線で言葉を作る所
//      （shared/insights/day.ts・issue.ts の言葉の関数、words.ts の nearSame、流れの状態の材料 FlowSay・MaxEvening）から受け取る。自前の線で「ほぼ同じ」と言うと落ちる。
//   2. 別の意味の「ほぼ同じ」と、まだ直していない所は EXCEPT に why と一緒に載せる。今も書いていること（使わなくなったら外す）。
//   3. 線の数は 1 か所だけ：shared/insights/params.ts に「ほぼ同じ」の線（flow.same・aheadSame・issue.hit）が戻っていない。
// 見ないもの：線を読んだうえで別の比べに使うこと（人が読んで止める）、docs と試験。
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { P } from "../../shared/insights/params";
import { WORD_BOUNDS } from "../../shared/wpe/ledger";

const ROOT = join(__dirname, "..", "..");

function files(dir: string): string[] {
  const out: string[] = [];
  for (const n of readdirSync(join(ROOT, dir))) {
    const p = join(dir, n);
    if (statSync(join(ROOT, p)).isDirectory()) out.push(...files(p));
    else if (/\.(ts|tsx)$/.test(n) && !/\.test\./.test(n)) out.push(p);
  }
  return out;
}

/** コメントを除いた文字（usual-word.test.ts の codeOf と同じ。文字列の中の // は残す）。 */
const codeOf = (src: string) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((l) => l.replace(/(^|[^:"'`])\/\/.*$/, "$1"))
    .join("\n");
const WORD = /ほぼ同じ|ほぼ予報どおり/;
const EXCEPT: Record<string, string> = {
  "shared/words/feelFlow.ts": "体感の一日の流れ。体感（UTCI）の差が、どの時間帯も 2 未満（shared/claims/feelFlow.ts、線は FEEL_REASON_LINES.same）。気温の差の言葉ではない",
  "shared/words/feelReason.ts": "体感が変わったわけ。平均気温の「ほぼ同じ」は状態（shared/claims/feelReason.ts）が WORD_BOUNDS.nearSame.run で決めて渡す。体感のほうは UTCI の差が 2 未満で、気温の差の言葉ではない",
  "src/ui/MoonSheet.tsx": "月の暦の値が場所でほぼ変わらないという説明。気温の差の言葉ではない",
  "src/flows/screenFlows.ts": "β の好みの指数の、前の自分との差（PAST_DIFF_MIN）。気温の差の言葉ではない",
  "src/reading/monosashi.ts": "共通ページの本文「ほぼ同じ名前が書かれて」と図の分け方の説明（下書き）。気温の差の言葉ではない",
  "src/koyomi/KoyomiRing.tsx": "暦のページの昼の長さの、前の日との差が 0 秒のとき（計算の値そのもの）。気温の差の言葉ではない",
  "src/koyomi/koyomiAsk.ts": "立春の今日の問い「立春とほぼ同じ長さの昼」（昼の長さの差が 1 分より小さい日、試験 koyomi-ask8）。気温の差の言葉ではない",
  "src/koyomi/sekkiNotes.ts": "節気の扉の一言、春分・秋分の「昼と夜の長さが、ほぼ同じ」（天文の言い方）。気温の差の言葉ではない",
};
const readsLine = (src: string) =>
  src.includes("WORD_BOUNDS.nearSame") ||
  /from\s+["'][./]*(?:\.\.\/)*(?:shared\/)?insights\/(?:day|issue)["']/.test(src) ||
  // 線で決める関数 nearSame（shared/insights/words.ts）を読む。
  /import\s*\{[^}]*\bnearSame\b[^}]*\}\s*from\s+["'](?:\.\/|[./]*insights\/)words["']/.test(src) ||
  // 流れの状態の材料 FlowSay（shared/claims/dayFlow.ts が線で関係 flat を決める）を受け取る言葉（shared/words/maxRun.ts）。
  /import\s+type\s*\{[^}]*\bFlowSay\b[^}]*\}\s*from\s+["'][./]*claims\/dayFlow["']/.test(src) ||
  // 18 時からの最高気温の状態 MaxEvening（shared/claims/maxEvening.ts が、続きと同じ線 flowDirOf で same を決める）を受け取る言葉（shared/words/maxEvening.ts）。
  /import\s+type\s*\{[^}]*\bMaxEvening\b[^}]*\}\s*from\s+["'][./]*claims\/maxEvening["']/.test(src) ||
  // 前後の日との差の状態 NearGap（ほぼ同じと添えるかは shared/insights/nearGap.ts・month.ts が線で決める）を受け取る言葉（shared/words/nearGap.ts・dayInsight.ts）。
  /import\s+type\s*\{[^}]*\bNearGap\b[^}]*\}\s*from\s+["'][./]*claims\/dayInsight["']/.test(src);

describe("「ほぼ同じ」の線は 1 か所", () => {
  const all = [...files("src"), ...files("shared")];
  const writers = all.filter((f) => WORD.test(codeOf(readFileSync(join(ROOT, f), "utf8"))));

  it("「ほぼ同じ」を書くファイルは、線（WORD_BOUNDS.nearSame）を読むか、その線の言葉の関数から受け取る", () => {
    const bad = writers.filter((f) => !EXCEPT[f] && !readsLine(readFileSync(join(ROOT, f), "utf8")));
    expect(bad).toEqual([]);
  });

  it("EXCEPT の項目は、今も「ほぼ同じ」を書いている（黙って残さない）", () => {
    for (const f of Object.keys(EXCEPT)) expect(writers, f).toContain(f);
  });

  it("意味ごとの名前（12/24 渡辺さん）：続きの線・言葉の線・7 日平均・予報どおりは、それぞれ自分の名前を読む（名前の無い 1 本に戻さない）", () => {
    const read = (f: string) => readFileSync(join(ROOT, f), "utf8");
    const USES: Record<string, "run" | "word" | "week" | "hit"> = {
      "shared/claims/dayFlow.ts": "run",
      "shared/insights/day.ts": "word",
      "shared/insights/words.ts": "word",
      "shared/insights/month.ts": "week",
      "shared/insights/issue.ts": "hit",
    };
    for (const [f, name] of Object.entries(USES)) {
      const src = read(f);
      expect(src, f).toContain(`WORD_BOUNDS.nearSame.${name}`);
      // ほかの意味の名前を読まない（比べるページの線を直して続きの数えが変わる、を防ぐ）
      for (const other of ["run", "word", "week", "hit"].filter((x) => x !== name)) expect(src.includes(`WORD_BOUNDS.nearSame.${other}`), `${f} が ${other} を読む`).toBe(false);
    }
  });

  it("線は 1 つ：数は WORD_BOUNDS.nearSame だけで、気づきの表に別の「ほぼ同じ」の数が無い", () => {
    // 置き場は 1 か所で、意味ごとに 4 つの名前（12/24 渡辺さん）。数はどれも 1
    expect(WORD_BOUNDS.nearSame).toEqual({ run: 1, word: 1, week: 1, hit: 1 });
    expect(P.flow).not.toHaveProperty("same");
    expect(P.month).not.toHaveProperty("aheadSame");
    expect(P.issue).not.toHaveProperty("hit");
  });
});
