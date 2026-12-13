// まとめの文（気づき）：いちばん大事な1つを先頭に、残りを小さな見出しで区切って並べる（README 7.5）。
// 文の数は画面の広さでは切らない。拾い読みできるように区切る（2026-11-29 渡辺さん：情報を的確に届ける）。「新たな視点」だけ 1 画面 2 件まで（12/13 J2、段2〜3 で入れる）。
// 言い回し（AI、β）：`ai` に検査を通った言い回しがあれば、その文で出す。印「AI」を添え、押すと元のルールの文に戻せる
// （中身＝数字・向き・比べる相手はルールの文が決めていて、AI は変えられない。src/data/summaryAi.ts）。
import { type ReactNode, useState } from "react";
import { type Picked, sectionLabel } from "../../shared/insights";
import { Button } from "./kit";

/** 数字（と単位・符号）を太く：拾い読みで数字に目が行くように（1日のまとめの欄と同じ）。 */
const emph = (v: string) => v.split(/([+−]?\d+(?:\.\d+)?(?:〜\d+(?:\.\d+)?)?(?:℃|mm|時間|回|日)|雨なし)/).map((p, n) => (n % 2 ? <b key={n}>{p}</b> : p));

export function InsightList({
  picked,
  today,
  className = "",
  label,
  ai = null,
  footer,
  leadOnly = false,
  compact = false,
  rule: ruleOut,
  onRule,
}: {
  picked: Picked;
  today: boolean;
  className?: string;
  label: string;
  ai?: Map<string, string> | null;
  footer?: ReactNode;
  /** 先頭の1文だけを出す（残りの文は、呼ぶ側が項目の欄に出す：1日のまとめの概要、11/30）。 */
  leadOnly?: boolean;
  /** 先頭の1文の下を、文ではなく短い形（何が／どうか）で並べる（比較日のまとめ・発表と実績、11/30）。短い形の無い候補は文のまま。 */
  compact?: boolean;
  /** 「元の文を見る」の状態を呼ぶ側が持つとき（項目の欄の文も一緒に切り替える）。 */
  rule?: boolean;
  onRule?: (rule: boolean) => void;
}) {
  const [ruleIn, setRuleIn] = useState(false);
  const rule = ruleOut ?? ruleIn;
  const setRule = onRule ?? setRuleIn;
  if (!picked.lead && picked.sections.length === 0) return null;
  // 言い回し（AI）が掛かるのは、文で出している所だけ（短い形で出す候補には掛からない）。
  const all = [...(picked.lead ? [picked.lead] : []), ...(leadOnly ? [] : picked.sections.flatMap((s) => s.items).filter((i) => !(compact && i.rows)))];
  const reworded = !!ai && all.some((i) => ai.has(i.text));
  const say = (text: string) => (reworded && !rule ? (ai!.get(text) ?? text) : text);
  return (
    <div className={`insight ${className}`} aria-label={label}>
      {picked.lead && <p className="insight-lead">{(leadOnly || compact) && picked.lead.head ? picked.lead.head : say(picked.lead.text)}</p>}
      {/* 見出しの形に添えた条件（R-08）：短い形の値の行が無いときは、見出しのすぐ下に小さく。 */}
      {picked.lead?.note && (leadOnly || compact) && picked.lead.head && !(compact && picked.lead.rows) && <p className="insight-lead-note">{picked.lead.note}</p>}
      {/* 短い形のとき：先頭の1文（判断）のすぐ下に、その元の値（発表の値・実績の値）。 */}
      {compact && picked.lead?.head && picked.lead.rows && (
        <div className="insight-lead-rows">
          {picked.lead.rows.map((r) => (
            <span key={r.k} className="insight-kv">
              <span className="insight-k">{r.k}</span>
              <span className="insight-v">{emph(r.v)}</span>
            </span>
          ))}
        </div>
      )}
      {!leadOnly && picked.sections.length > 0 && (
        <dl className="insight-sections">
          {picked.sections.map((s) => (
            <div key={s.section} className="insight-section">
              <dt>{sectionLabel(s.section, today)}</dt>
              <dd>
                {s.items.map((i) =>
                  compact && i.rows ? (
                    i.rows.map((r) => (
                      <span key={`${i.kind}-${r.k}`} className="insight-kv">
                        <span className="insight-k">{r.k}</span>
                        <span className="insight-v">
                          {emph(r.v)}
                          {r.d && <small>{r.d}</small>}
                          {r.fc && <small>見込み</small>}
                        </span>
                      </span>
                    ))
                  ) : (
                    <span key={i.kind}>{say(i.text)}</span>
                  ),
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {reworded && (
        <p className="insight-ai">
          <span className="beta-tag">AI</span>
          <span>{rule ? "元の文（決まりで作った文）です。" : "言い回しを AI が整えています。数字と中身は元の文のままです。"}</span>
          <Button kind="quiet" className="insight-ai-btn" onClick={() => setRule(!rule)} aria-pressed={rule}>
            {rule ? "AI の言い回しに戻す" : "元の文を見る"}
          </Button>
        </p>
      )}
      {footer}
    </div>
  );
}
