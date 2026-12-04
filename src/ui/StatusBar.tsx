// One line under the item chips that says when the data is not as it should be (rule: 状態の見せ方):
// offline (what is shown is what was saved), something failed (with one 再試行 for all of it), or the
// selected day is taking long. Nothing at all when everything is fine.

import { jstStamp } from "../design/format";
import { useEffect, useState } from "react";
import type { WeatherStore } from "../data/store";
import { FailureSheet } from "./FailureSheet";
import { Button } from "./kit";

/** How long the selected day may load before the bar says it is slow. */
const SLOW_MS = 4000;

export function StatusBar({ store, station, days }: { store: WeatherStore | null; station: string; days: (string | null)[] }) {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const on = () => {
      setOnline(true);
      store?.retryAll(); // back online: try what failed again, at once
    };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, [store]);

  // Slow: the selected days are still loading after a few seconds.
  const loading = days.some((d) => d && store?.getDay(station, d).state === "empty");
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!loading) return setSlow(false);
    const t = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(t);
  }, [loading, days.join()]);

  const failed = store?.failedDays() ?? 0;
  // オフラインで重ねている気象庁の予報が、いつ取ったものか（12/4 渡辺さん：数字が変わった理由をつかみやすく）。
  const officialAt = store?.officialFetchedAt(station) ?? null;
  // The message opens what failed: which day, which values, why, when, and for what.
  const [details, setDetails] = useState(false);
  // The sheet stays open while what failed comes in (it then says nothing is missing).
  const sheet = details && <FailureSheet store={store} onClose={() => setDetails(false)} />;
  return (
    <>
      {bar()}
      {sheet}
    </>
  );

  function bar() {
  // 新しい版（12/4 ②・S4-V1）：開き直すまで、この画面は保存に書かない（古い版のタブが開いていて保存を使えないときも）。
  // 文言は「新しい版が届きました。開き直すと切り替わります。」（12/4 21:48 渡辺さん：保存を休むことは書かない）。
  const halted = store?.writesStopped ?? (store?.storageMode === "blocked" ? "ほかの画面で古い版のアプリが開いています" : null);
  if (halted)
    return (
      <div className="status-bar version" role="status">
        <i aria-hidden />
        <span>{halted}。開き直すと切り替わります。</span>
        <Button size="sm" onClick={() => location.reload()}>
          開き直す
        </Button>
      </div>
    );
  if (!online)
    return (
      <div className="status-bar offline" role="status">
        <i aria-hidden />
        <span>
          オフラインです。保存してあるデータを表示しています。
          {officialAt != null && <> 気象庁の予報は {jstStamp(officialAt)} に取得したものです。</>}
        </span>
      </div>
    );
  if (failed)
    return (
      <>
        <div className="status-bar error" role="alert">
          <i aria-hidden />
          <button className="status-detail" onClick={() => setDetails(true)} aria-haspopup="dialog">
            {failed}日分のデータを取得できませんでした。<u>詳しく</u>
          </button>
          <Button size="sm" onClick={() => store?.retryAll()}>
            再試行
          </Button>
        </div>
      </>
    );
  if (slow)
    return (
      <div className="status-bar slow" role="status">
        <span className="state-spinner" aria-hidden />
        <span>データの取得に時間がかかっています…</span>
      </div>
    );
  return null;
}
}


