// まとめの文の言い回し：モデルの見比べ（管理者だけ、2026-11-29）。いま見ているまとめの文を、候補のモデルすべてに通して並べる。
// どのモデルを使うかを決めるための画面（採用は渡辺さんの OK のあと、worker/src/summaryText.ts の SUMMARY_MODEL）。
// 文ごとに、検査を通ったか（通らなければ理由）を出す。使った量（ニューロン）と返事までの時間も。保存はしない。
import { useState } from "react";
import type { WireInput } from "../../shared/insights/wire";
import { useAccount } from "../account/account";
import { compareSummary, type CompareRes } from "../data/summaryAi";
import { Chip } from "./kit";
import { ModalSheet } from "./ModalSheet";

const WHY: Record<string, string> = {
  empty: "空",
  long: "長すぎ",
  sentences: "文の数が違う",
  numbers: "数字が違う",
  direction: "向きが違う",
  who: "比べる相手が違う",
  terms: "意味を決める言葉（前後・平均・最高…）が違う",
  topic: "無い話題を足した",
  tense: "予報と実績の言い方が違う",
  advice: "助言・感想を足した",
  judgement: "「異常・記録的」など判定の言葉を足した",
  latin: "英字がまじった",
};
const REASON: Record<string, string> = { empty: "比べる文がありません。", off: "このサーバーでは Workers AI をまだ使えません。", cap: "今日の上限に達しました。あす（日本時間の 9時）からまた比べられます。" };

export function SummaryCompare({ wire }: { wire: WireInput | null }) {
  const admin = useAccount().me?.role === "admin";
  const [open, setOpen] = useState(false);
  const [res, setRes] = useState<CompareRes | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!admin || !wire) return null;
  const run = () => {
    setOpen(true);
    setBusy(true);
    setRes(null);
    setError(null);
    compareSummary(wire)
      .then(setRes, (e: Error) => setError(e.message))
      .finally(() => setBusy(false));
  };
  return (
    <>
      <Chip size="sm" onClick={run}>
        言い回しを比べる（管理者）
      </Chip>
      {open && (
        <ModalSheet title="言い回しの見比べ" onClose={() => setOpen(false)}>
          <div className="sum-cmp">
            <p className="set-lead">いま見ているまとめの文を、候補のモデルに言い換えさせた結果です。検査を通らなかった文は、画面ではルールの文のまま出ます。</p>
            {busy && <p className="fh-note">モデルに順番に聞いています…（1〜2分かかることがあります）</p>}
            {error && <p className="fh-note">{error}</p>}
            {res?.reason && <p className="fh-note">{REASON[res.reason]}</p>}
            {res && res.results.length > 0 && (
              <>
                {res.results.map((r) => {
                  const passed = r.lines.filter((x) => x != null).length;
                  return (
                    <section key={r.model} className="sum-cmp-model" aria-label={r.model}>
                      <h4>{r.model.replace(/^@cf\//, "")}</h4>
                      <p className="sum-cmp-meta">
                        {r.error ? `呼べませんでした：${r.error}` : `検査を通った文 ${passed}/${res.rules.length}・${r.neurons.toFixed(1)} ニューロン（入力 ${r.inTokens}・出力 ${r.outTokens} トークン）・${(r.ms / 1000).toFixed(1)}秒`}
                      </p>
                      {!r.error && (
                        <ol className="sum-cmp-lines">
                          {res.rules.map((rule, i) => (
                            <li key={i} className={r.lines[i] == null ? "ng" : r.lines[i] === rule ? "same" : "ok"}>
                              <span className="sum-cmp-ai">{r.lines[i] ?? "（検査を通らず、ルールの文のまま）"}</span>
                              <small>元：{rule}</small>
                            </li>
                          ))}
                        </ol>
                      )}
                      {!r.error && (
                        <details className="sum-cmp-raw">
                          <summary>{passed < res.rules.length ? "通らなかった理由と、モデルの返事" : "モデルの返事"}</summary>
                          {passed < res.rules.length && <p>{[...new Set(r.failed)].map((f) => WHY[f] ?? f).join("、") || "番号つきの形で返ってこなかった"}</p>}
                          {r.shape && <p>返事の形：{r.shape}{r.thinking ? `／考える過程 ${r.thinking}文字` : ""}</p>}
                          {r.note && <p>考える過程を短くする指定は受け付けられず、外して呼び直しました：{r.note}</p>}
                          <pre>{r.raw || "（本文なし）"}</pre>
                        </details>
                      )}
                    </section>
                  );
                })}
                {res.used != null && (
                  <p className="sum-cmp-meta">
                    今日の使用：{res.used.toFixed(0)} / {res.cap} ニューロン（アプリの自前の上限。無料の枠は 10,000）
                  </p>
                )}
              </>
            )}
          </div>
        </ModalSheet>
      )}
    </>
  );
}
