// まとめの文（気づき）：いちばん大事な1つを先頭に、残りを小さな見出しで区切って並べる（README 7.5）。
// 文の数は切らない。拾い読みできるように区切る（2026-11-29 渡辺さん：情報を的確に届ける）。
// 言い回し（AI、β）：`ai` に検査を通った言い回しがあれば、その文で出す。印「AI」を添え、押すと元のルールの文に戻せる
// （中身＝数字・向き・比べる相手はルールの文が決めていて、AI は変えられない。src/data/summaryAi.ts）。
import { type ReactNode, useState } from "react";
import { type Picked, sectionLabel } from "../../shared/insights";
import { Button } from "./kit";

export function InsightList({
  picked,
  today,
  className = "",
  label,
  ai = null,
  footer,
  leadOnly = false,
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
  /** 「元の文を見る」の状態を呼ぶ側が持つとき（項目の欄の文も一緒に切り替える）。 */
  rule?: boolean;
  onRule?: (rule: boolean) => void;
}) {
  const [ruleIn, setRuleIn] = useState(false);
  const rule = ruleOut ?? ruleIn;
  const setRule = onRule ?? setRuleIn;
  if (!picked.lead && picked.sections.length === 0) return null;
  const all = [...(picked.lead ? [picked.lead] : []), ...picked.sections.flatMap((s) => s.items)];
  const reworded = !!ai && all.some((i) => ai.has(i.text));
  const say = (text: string) => (reworded && !rule ? (ai!.get(text) ?? text) : text);
  return (
    <div className={`insight ${className}`} aria-label={label}>
      {picked.lead && <p className="insight-lead">{leadOnly && picked.lead.head ? picked.lead.head : say(picked.lead.text)}</p>}
      {!leadOnly && picked.sections.length > 0 && (
        <dl className="insight-sections">
          {picked.sections.map((s) => (
            <div key={s.section} className="insight-section">
              <dt>{sectionLabel(s.section, today)}</dt>
              <dd>
                {s.items.map((i) => (
                  <span key={i.kind}>{say(i.text)}</span>
                ))}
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
