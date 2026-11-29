// まとめの文（気づき）：いちばん大事な1つを先頭に、残りを小さな見出しで区切って並べる（README 7.5）。
// 文の数は切らない。拾い読みできるように区切る（2026-11-29 渡辺さん：情報を的確に届ける）。
import { type Picked, sectionLabel } from "../../shared/insights";

export function InsightList({ picked, today, className = "", label }: { picked: Picked; today: boolean; className?: string; label: string }) {
  if (!picked.lead && picked.sections.length === 0) return null;
  return (
    <div className={`insight ${className}`} aria-label={label}>
      {picked.lead && <p className="insight-lead">{picked.lead.text}</p>}
      {picked.sections.length > 0 && (
        <dl className="insight-sections">
          {picked.sections.map((s) => (
            <div key={s.section} className="insight-section">
              <dt>{sectionLabel(s.section, today)}</dt>
              <dd>
                {s.items.map((i) => (
                  <span key={i.kind}>{i.text}</span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
