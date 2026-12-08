// 降水と気温の下がりが重なった時間（WPE M3a、12/7 渡辺さん）：まとめの「統計」の面、気温の立ち位置の下。
// 過去の日だけ。言葉は rainCool.ts、計算は WPE の公開の入口（shared/wpe/public.ts）。
// 根拠（畳んだ中）：重なった組ごとの 1時間ごとの降水量と、気温の両端の観測値、決まり（仮の決まりはそう書く）、取得元と取得の時刻。
// 元の観測値から画面の言葉までたどれること（M3a の完了の条件 2）。
import { useEffect, useState } from "react";
import { addDays } from "../../shared/dates";
import { Priority } from "../data/plan";
import type { WeatherStore } from "../data/store";
import { formatValue } from "../design/format";
import { Fold } from "./kit";
import { hourLabel, rainCoolView, spanLabel, TITLE } from "./rainCool";

export function RainCoolOverlap({ store, station, date, today }: { store: WeatherStore | null; station: string; date: string; today: string }) {
  const [open, setOpen] = useState(false);
  const past = date < today;
  // 前の日も要る（2時間の下がりを求めるのに、前の日の 23・24時を借りる）。
  useEffect(() => {
    if (!past) return;
    store?.wantHours(station, [addDays(date, -1), date], Priority.Visible, "rainCool");
    return () => store?.wantHours(station, [], Priority.Visible, "rainCool");
  }, [store, station, date, past]);
  useEffect(() => setOpen(false), [date]);
  if (!store) return null;
  const view = rainCoolView(station, date, today, (d) => store.getHours(station, d));
  if (view.kind === "hidden") return null;
  return (
    <section className="dg-graph rain-cool" aria-label={TITLE}>
      <div className="dg-graph-head">
        <b>{TITLE}</b>
        <span className="rain-cool-tag">仮の決まり</span>
      </div>
      {view.kind === "note" ? (
        <p className="rain-cool-note">{view.text}</p>
      ) : (
        <>
          {view.lines.map((l) => (
            <p key={l} className="rain-cool-line">
              {l}
            </p>
          ))}
          {view.unknown.map((l) => (
            <p key={l} className="rain-cool-unknown">
              {l}
            </p>
          ))}
          {view.result.state !== "no" && <p className="rain-cool-note">原因（雨が冷やしたか・前線か）は判定していません。</p>}
          <Fold open={open} onToggle={() => setOpen(!open)} openLabel="根拠と決まりを見る" closeLabel="根拠と決まりを閉じる">
            <div className="rain-cool-basis">
              {view.result.matches.map((m) => {
                const rains = view.result.evidence.filter((e) => e.key === "rain" && e.t > m.rain.start && e.t <= m.rain.end);
                const ends = view.result.evidence.filter((e) => e.key === "temp" && (e.t === m.drop.start || e.t === m.drop.end));
                return (
                  <dl key={`${m.drop.start}-${m.rain.start}`}>
                    <dt>{spanLabel(m.drop.start, m.drop.end, date)}</dt>
                    <dd>
                      気温：
                      {ends.map((e, i) => (
                        <span key={e.t}>
                          {i ? " → " : ""}
                          <span className="rain-cool-nw">{`${hourLabel(e.t, date)} ${formatValue(e.v, "℃", true)}℃`}</span>
                        </span>
                      ))}
                    </dd>
                    <dd>
                      降水の続いた時間の降水量（1時間ごと）：
                      {rains.map((e, i) => (
                        <span key={e.t}>
                          {i ? "・" : ""}
                          <span className="rain-cool-nw">{`${hourLabel(e.t, date)} ${formatValue(e.v, "mm", true)} mm`}</span>
                        </span>
                      ))}
                    </dd>
                  </dl>
                );
              })}
              <ul className="rain-cool-rules">
                <li>
                  気温の下がり：{view.result.params.win}時間で {formatValue(view.result.params.maxFall, "℃", true)}℃ 以上（研究で確かめた型。高知の気象庁の時別観測）
                </li>
                <li>降水：1時間 {formatValue(view.result.params.rainAt, "mm", true)} mm 以上（仮の決まり）</li>
                <li>重なり：時間が実際に重なったときだけ（前後のずれは許さない。仮の決まり）</li>
                <li>この判定は、時間が重なったことだけを言います。原因（雨が冷やしたか・前線か）は判定していません。</li>
                <li>
                  値：気象庁 過去の気象データ（時別値）{view.fetchedAt ? `、${view.fetchedAt.slice(5, 10).replace("-", "/")} ${view.fetchedAt.slice(11)} に取得` : ""}。判定の名前 {view.answer.asset}（{view.answer.verification === "provisional" ? "暫定" : view.answer.verification}）
                </li>
              </ul>
            </div>
          </Fold>
        </>
      )}
    </section>
  );
}
