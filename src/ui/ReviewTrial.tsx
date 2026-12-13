// 月のふりかえり：AI の試作（管理者だけ、2026-11-30）。月の概要の数字から、候補のモデルに2〜3文のふりかえりを書かせて並べる。
// 良い文になるかを渡辺さんが実データで見るための画面（表に出すかは、見てから決める。保存はしない）。
// 送るのは数字だけ（shared/reviewText.ts の ReviewWire）。事実の文はサーバーが決まりで作り、AI の文は検査する。
import { useState } from "react";
import type { ReviewReason, ReviewWire } from "../../shared/reviewText";
import { api, useAccount } from "../account/account";
import { Chip } from "./kit";
import { ModalSheet } from "./ModalSheet";

interface Res {
  v: 1;
  facts: string[];
  results: { model: string; text: string; failed: ReviewReason[]; inTokens: number; outTokens: number; neurons: number; ms: number; note?: string; error?: string }[];
  reason?: "empty" | "off" | "cap";
  used?: number;
  cap?: number;
}

const WHY: Record<ReviewReason, string> = {
  empty: "空",
  long: "長すぎ",
  sentences: "文が多すぎ",
  numbers: "事実に無い数字がある",
  binding: "数を事実と違う項目に結んだ（最高と最低・雨と日照の入れ替え）",
  versus: "「前年同曜日より／平年より」の相手・数字・向きが事実と違う",
  advice: "助言・感想を足した",
  judgement: "「異常・記録的」など判定の言葉を足した",
  future: "先のことを書いた",
  latin: "英字がまじった",
  lower: "下限（少なくとも）の数を合計と言い換えた・組で比べた断りが無い",
};
const REASON: Record<string, string> = { empty: "ふりかえる材料が足りません。", off: "このサーバーでは Workers AI をまだ使えません。", cap: "今日の上限に達しました。あす（UTC の日付が変わってから）もう一度試してください。" };

export function ReviewTrial({ wire }: { wire: ReviewWire | null }) {
  const admin = useAccount().me?.role === "admin";
  const [open, setOpen] = useState(false);
  const [res, setRes] = useState<Res | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!admin || !wire) return null;
  const run = () => {
    setOpen(true);
    setBusy(true);
    setRes(null);
    setError(null);
    api<Res>("/api/admin/review-compare", wire)
      .then(setRes, (e: Error) => setError(e.message))
      .finally(() => setBusy(false));
  };
  return (
    <>
      <Chip size="sm" onClick={run}>
        ふりかえりを AI で試す（管理者）
      </Chip>
      {open && (
        <ModalSheet title="月のふりかえり（AI の試作）" onClose={() => setOpen(false)}>
          <div className="sum-cmp">
            <p className="set-lead">この月の数字から作った「事実」だけを渡して、候補のモデルに2〜3文のふりかえりを書かせた結果です。検査を通らなかった文は、表には出しません（いまは試作で、どの文もここにしか出ません）。</p>
            {busy && <p className="fh-note">モデルに順番に聞いています…（1〜2分かかることがあります）</p>}
            {error && <p className="fh-note">{error}</p>}
            {res?.reason && <p className="fh-note">{REASON[res.reason]}</p>}
            {res?.results.map((r) => (
              <section key={r.model} className="sum-cmp-model" aria-label={r.model}>
                <h4>{r.model.replace(/^@cf\//, "")}</h4>
                <p className="sum-cmp-meta">
                  {r.error ? `呼べませんでした：${r.error}` : `${r.failed.length ? "検査を通らず" : "検査を通った"}・${r.neurons.toFixed(1)} ニューロン（入力 ${r.inTokens}・出力 ${r.outTokens} トークン）・${(r.ms / 1000).toFixed(1)}秒`}
                </p>
                {!r.error && (
                  <ol className="sum-cmp-lines">
                    <li className={r.failed.length ? "ng" : "ok"}>
                      <span className="sum-cmp-ai">{r.text || "（本文なし）"}</span>
                      {r.failed.length > 0 && <small>通らなかった理由：{r.failed.map((f) => WHY[f] ?? f).join("、")}</small>}
                    </li>
                  </ol>
                )}
              </section>
            ))}
            {res && res.facts.length > 0 && (
              <details className="sum-cmp-raw" open={!res.results.length}>
                <summary>モデルに渡した事実（決まりで作った文）</summary>
                <ul className="review-facts">
                  {res.facts.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </details>
            )}
            {res?.used != null && (
              <p className="sum-cmp-meta">
                今日の使用：{res.used.toFixed(0)} / {res.cap} ニューロン（アプリの自前の上限。無料の枠は 10,000）
              </p>
            )}
          </div>
        </ModalSheet>
      )}
    </>
  );
}
