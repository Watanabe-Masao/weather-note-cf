// 1日の気温グラフの下の「2時間で 3.5℃ 以上の低下」（WPE M3b 3 段目、12/8 設計審査）：短い一文・凡例・ⓘ の説明・詳しい結果。
// グラフの帯は HourCompare の HourChart が描く（bands）。言葉は tempFall.ts、計算は WPE の公開の入口（tempFallOfDay）。
// グラフが主役：この欄は小さく、詳しい結果は畳む。
import { useEffect, useMemo, useState } from "react";
import { addDays } from "../../shared/dates";
import { Priority } from "../data/plan";
import type { WeatherStore } from "../data/store";
import { Fold, InfoButton } from "./kit";
import { type TempFallView, tempFallView } from "./tempFall";

/** その日の気温の下がり（確定した過去の日だけ）。前の日の時別の値も読み込む（2時間の変化を求めるため）。 */
export function useTempFall(store: WeatherStore | null | undefined, station: string, date: string, today: string, on: boolean): TempFallView {
  const want = on && date < today;
  useEffect(() => {
    if (!want) return;
    store?.wantHours(station, [addDays(date, -1), date], Priority.Visible, "tempFall");
    return () => store?.wantHours(station, [], Priority.Visible, "tempFall");
  }, [store, station, date, want]);
  // グラフをなぞるたびに HourCompare は描き直すので、時別の値が変わったときだけ求め直す（getHours は毎回新しい入れ物を返すが、中身の rows は同じもの）
  const day = want && store ? store.getHours(station, date) : null;
  const prev = want && store ? store.getHours(station, addDays(date, -1)) : null;
  return useMemo<TempFallView>(
    () => (day && prev ? tempFallView(station, date, today, (d) => (d === date ? day : prev)) : { kind: "hidden" }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [station, date, today, day?.state, day?.rows, day?.kind, day?.fetchedAt, prev?.state, prev?.rows, prev?.kind, prev?.fetchedAt],
  );
}

export function TempFallNote({ view, date }: { view: TempFallView; date: string }) {
  const [info, setInfo] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => (setInfo(false), setOpen(false)), [date]);
  if (view.kind === "hidden") return null;
  const at = (iso: string) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)} ${iso.slice(11)}`;
  return (
    <section className="temp-fall" aria-label={view.title}>
      <p className="temp-fall-line">
        <span className="temp-fall-key" aria-hidden="true">
          {view.falls.length > 0 && <i className="fall" />}
          {view.unknown.length > 0 && <i className="unknown" />}
        </span>
        <span className="temp-fall-text">
          <b>{view.title}</b>
          {`：${view.line}`}
          <InfoButton open={info} onToggle={() => setInfo(!info)} what="この表示の説明" />
        </span>
      </p>
      {info && <p className="temp-fall-about">{view.about}</p>}
      {(view.falls.length > 0 || view.unknown.length > 0) && (
        <Fold open={open} onToggle={() => setOpen(!open)} openLabel="該当した区間と判定条件" closeLabel="該当した区間と判定条件を閉じる">
          <div className="temp-fall-basis">
            {view.falls.length > 0 && (
              <>
                <h4>条件に該当した区間（グラフの上の青い印）</h4>
                <ul>
                  {view.falls.map((f) => (
                    <li key={f.span}>
                      <span className="temp-fall-nw">{`${f.span}　${f.d}`}</span>
                      {f.ends && <span className="temp-fall-nw">{`（${f.ends}）`}</span>}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {view.unknown.length > 0 && (
              <>
                <h4>判定できない区間（グラフの上の点線の印）</h4>
                <ul>
                  {view.unknown.map((u) => (
                    <li key={u.span}>
                      {u.span}：{u.why.join("") || "観測値の一部を判定に使えませんでした。"}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className="temp-fall-rules">
              {view.rule}気温は観測時刻どうしの差で、印は区間をつないで描いています。日付をまたぐ区間は、その日の分だけ印にしています。値：気象庁 過去の気象データ（時別値）。
              {view.fetchedAt ? `使用データの最終取得時刻：${at(view.fetchedAt)}。` : ""}
              {/* 判定方法の版（完了審査 5 章：資産名と版は結果にある。内部の記号は M3a と同じく画面に出さず data-asset に） */}
              <span data-asset={view.answer.asset}>{`判定方法：第${view.answer.asset.split("@")[1] ?? "?"}版`}</span>
            </p>
          </div>
        </Fold>
      )}
    </section>
  );
}
