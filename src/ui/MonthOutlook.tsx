// 向こう1か月の見通し（2026-11-30、月の概要のまとめ）：気象庁の地方１か月予報（週1回）を、そのまま短く。
//
// 月の概要は終わった日々のふりかえりで、先の話が無かった（渡辺さん「来月の見通しとかなんかそういうデータ」）。
// 出すのは気象庁の値と文だけ：確率は「平年より 低い（少ない）／平年並／高い（多い）」の3つの階級で、いちばん大きい階級を太字に。
// 地方（四国地方）全体の見通しで、地点（高知）の予報ではないことを必ず書く。まだ無い・読めないときは何も出さない。
import { classWords, type ClimateProb, leanOf } from "../../shared/monthForecast";
import { useMonthForecast } from "../data/monthForecast";
import { SectionHead } from "./kit";

const md = (iso: string | null) => (iso ? `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}` : "");
const NAME: Record<string, string> = { 気温: "気温", 降水量: "雨の量", 日照時間: "日照時間", 降雪量: "雪の量" };

/**
 * 3 つの階級の言葉と確率の組（低い・平年並・高い の順）。いちばん大きい階級に top（40% 以上のとき）。
 * 階級と確率の組を取り違えないよう、関数にして固定の入力で確かめる（12/13 試験の在り方の外の審査 T1-04。移すだけ）。
 */
export function classesOf(p: Pick<ClimateProb, "kind" | "below" | "normal" | "above">): { word: string; pct: number; top: boolean }[] {
  const w = classWords(p.kind);
  const v = [p.below, p.normal, p.above];
  const top = Math.max(...v);
  return v.map((x, i) => ({ word: w[i], pct: x, top: x === top && top >= 40 }));
}

function Classes({ p }: { p: Pick<ClimateProb, "kind" | "below" | "normal" | "above"> }) {
  return (
    <span className="mo-classes">
      {classesOf(p).map((c) => (
        <span key={c.word} className={c.top ? "top" : undefined}>
          {c.word} {c.pct}%
        </span>
      ))}
    </span>
  );
}

export function MonthOutlook({ station }: { station: string }) {
  const r = useMonthForecast(station);
  if (!r?.forecast) return null;
  const f = r.forecast;
  const area = r.area ?? "";
  const whole = f.whole.filter((p) => p.area === area);
  const weeks = f.weeks.filter((p) => p.area === area && p.kind === "気温");
  if (!whole.length) return null;
  return (
    <section className="month-outlook" aria-label="向こう1か月の見通し">
      <SectionHead title="向こう1か月の見通し" />
      <p className="mo-when">
        {area}・{md(f.from)}から1か月（気象庁の1か月予報、{md(f.reportAt)}発表）
      </p>
      {f.headline && <p className="mo-head">{f.headline}</p>}
      <dl className="mo-rows">
        {whole.map((p) => (
          <div key={p.kind} className="mo-row">
            <dt>{NAME[p.kind] ?? p.kind}</dt>
            <dd>
              <b>{leanOf(p)}</b>
              <Classes p={p} />
            </dd>
          </div>
        ))}
      </dl>
      {weeks.length > 0 && (
        <>
          <p className="mo-sub">気温の週ごと</p>
          <dl className="mo-rows">
            {weeks.map((p) => (
              <div key={p.week} className="mo-row">
                <dt>
                  {p.week.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace("～", "〜")}
                  <small>{md(p.from)}〜</small>
                </dt>
                <dd>
                  <b>{leanOf(p)}</b>
                  <Classes p={p} />
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {f.general && <p className="mo-text">{f.general}</p>}
      <p className="chart-key-note">
        確率は、平年と比べた3つの階級（気象庁）。{area}全体の見通しで、地点の予報ではありません。3つとも 40% 未満のときは「はっきりしない」と書いています。
      </p>
    </section>
  );
}
