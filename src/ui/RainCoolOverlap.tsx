// 降水と気温低下の重なり（WPE M3a、12/7 渡辺さん。12/8 言葉と意味の外部レビューで言葉を直した）：まとめの「統計」の面、気温の立ち位置の下。
// 過去の日だけ。言葉は rainCool.ts、計算は WPE の公開の入口（shared/wpe/public.ts）。
// 詳しい結果（畳んだ中）：条件に該当したすべての区間（気温の両端・重なった降水・降水条件を満たした時間）、判定できなかった理由の全部、
// この判定について（暫定判定の意味・条件ごとの検証状態・観測の意味の限り）、取得元と使用データの最終取得時刻（LW-06・07・08・09・10）。
// 元の観測値から画面の言葉までたどれること（M3a の完了の条件 2）。
// 12/8 渡辺さん実機：判定条件は 5 行にまとめ、判定方法は「第1版」と言う（資産の記号は data-asset に残す）。
import { useEffect, useState } from "react";
import { addDays } from "../../shared/dates";
import { Priority } from "../data/plan";
import type { WeatherStore } from "../data/store";
import { formatValue } from "../design/format";
import { Fold } from "./kit";
import { groupsOf, hourLabel, rainCoolView, rainHours, spanLabel, TAG, TITLE } from "./rainCool";

/** 判定方法の版を、利用者の言葉に（「recipe.rainCool@1」→「第1版」。12/8 渡辺さん実機：内部の記号は画面に出さない。記号は data-asset に残してたどれるようにする）。 */
const versionOf = (asset: string) => {
  const v = asset.split("@")[1];
  return v ? `第${v}版` : "—";
};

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
  const reps = new Set(view.kind === "result" ? groupsOf(view.result.matches).map((g) => g.rep) : []);
  const at = (iso: string) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)} ${iso.slice(11)}`;
  return (
    <section className="dg-graph rain-cool" aria-label={TITLE}>
      <div className="dg-graph-head">
        <b>{TITLE}</b>
        <span className="rain-cool-tag">{TAG}</span>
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
          {view.notes.map((l) => (
            <p key={l} className="rain-cool-note">
              {l}
            </p>
          ))}
          {view.unknown.map((l) => (
            <p key={l} className="rain-cool-unknown">
              {l}
            </p>
          ))}
          <Fold open={open} onToggle={() => setOpen(!open)} openLabel="詳しい結果と判定条件" closeLabel="詳しい結果と判定条件を閉じる">
            <div className="rain-cool-basis">
              {view.result.matches.length > 0 && <h4>条件に該当したすべての区間</h4>}
              {view.result.matches.map((m) => {
                const ends = view.result.evidence.filter((e) => e.key === "temp" && (e.t === m.drop.start || e.t === m.drop.end));
                const c = m.common ?? { start: m.rain.start, end: m.rain.end };
                const over = rainHours(c.start, c.end, view.result.evidence, date);
                const all = rainHours(m.rain.start, m.rain.end, view.result.evidence, date);
                return (
                  <dl key={`${m.drop.start}-${m.rain.start}`}>
                    <dt>
                      {spanLabel(m.drop.start, m.drop.end, date)}
                      <span className="rain-cool-nw">{`　−${formatValue(-(m.drop.d ?? 0), "℃", true)}℃`}</span>
                      {reps.has(m) && <span className="rain-cool-rep">本文に出した区間</span>}
                    </dt>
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
                      重なった降水：
                      {over.map((x, i) => (
                        <span key={x.t}>
                          {i ? "・" : ""}
                          <span className="rain-cool-nw">{`${x.span} ${formatValue(x.v, "mm", true)} mm`}</span>
                        </span>
                      ))}
                    </dd>
                    {all.length > over.length && (
                      <dd>
                        降水条件を満たした時間：{spanLabel(m.rain.start, m.rain.end, date)}（
                        {all.map((x, i) => (
                          <span key={x.t}>
                            {i ? "・" : ""}
                            <span className="rain-cool-nw">{`${x.span} ${formatValue(x.v, "mm", true)} mm`}</span>
                          </span>
                        ))}
                        ）
                      </dd>
                    )}
                  </dl>
                );
              })}
              {view.unknownAll.length > 0 && (
                <>
                  <h4>判定できなかった理由</h4>
                  <ul className="rain-cool-rules">
                    {view.unknownAll.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </>
              )}
              <h4>この判定について（{TAG}）</h4>
              <p className="rain-cool-about">観測値は実際の記録です。特徴を見つける判定方法は検証中です（「暫定」は判定方法の検証状態で、観測値の信頼性ではありません）。</p>
              <ul className="rain-cool-rules" data-asset={view.answer.asset}>
                <li>
                  気温低下の条件（研究済み）：{view.result.params.win}時間で {formatValue(view.result.params.maxFall, "℃", true)}℃ 以上低下。高知の気象庁の時別観測で、この条件の抽出を検証しました（原因は確かめていません）。
                </li>
                <li>降水の条件（暫定）：1時間の降水量 {formatValue(view.result.params.rainAt, "mm", true)} mm 以上。</li>
                <li>重なりの条件（暫定）：気温の観測間隔と、降水の1時間の積算区間が重なること。下がった瞬間と降った瞬間が一致したかは分かりません。</li>
                <li>気温は日没後など、雨がなくても下がります。区間を1時間ずつずらして見るので、同じ低下が複数の区間に入ることがあります。気温の変化が終わった日に数えます（日付をまたぐときは前日の値も使います）。</li>
                <li>
                  値：気象庁 過去の気象データ（時別値）。{view.fetchedAt ? `使用データの最終取得時刻：${at(view.fetchedAt)}。` : ""}判定方法：{versionOf(view.answer.asset)}
                </li>
              </ul>
            </div>
          </Fold>
        </>
      )}
    </section>
  );
}
