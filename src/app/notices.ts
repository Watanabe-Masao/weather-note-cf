// 通知から開いたときの行き先：記録の画面（?report=1）と台風の目安（?typhoon=番号）。閉じていたときは URL、開いていたときは message で届く。
import { useEffect, useState } from "react";
import type { useAccount } from "../account/account";
import { ReportSheet } from "../ui/lazyScreens";

/** 通知から開いたときの ?report=1&n=… を URL から消す（記録が開けた・閉じた・ログインへ回したとき）。 */
export function dropReportQuery() {
  if (new URLSearchParams(location.search).get("report") === "1") history.replaceState(null, "", location.pathname);
}

/** 記録の画面：見出しのボタン（いつでも）か、通知から開く。ログアウト中に通知から来たら、設定（ログイン）を開く。 */
export function useReport(account: ReturnType<typeof useAccount>, openSettings: () => void) {
  // 記録: from the header at any time, or from a notification (?report=1&n=<when it was due>).
  const [reportFrom, setReportFrom] = useState<{ notifiedAt?: number } | null>(null);
  const [reportSaved, setReportSaved] = useState(false);
  // Opened from a notification: as a URL (the app was closed) or as a message (it was open).
  const [asked, setAsked] = useState<{ notifiedAt?: number } | null>(() => {
    const q = new URLSearchParams(location.search);
    if (q.get("report") !== "1") return null;
    const n = Number(q.get("n"));
    // 通知の時刻つきの URL は、記録の画面が開けたとき・閉じたときに消す（下の effect）。読み込みに失敗して
    // 再読み込みしても、通知の時刻つきの記録に戻れるように（外部の確かめ 12/10）。
    return { notifiedAt: Number.isFinite(n) && n > 0 ? n : undefined };
  });
  useEffect(() => {
    const onMessage = (e: MessageEvent<{ type?: string; n?: number }>) => e.data?.type === "report" && setAsked({ notifiedAt: e.data.n || undefined });
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => navigator.serviceWorker?.removeEventListener("message", onMessage);
  }, []);
  // Waits until the login is known: logged in, the record opens; logged out, the settings (to log in).
  useEffect(() => {
    if (!asked || account.status !== "ready") return;
    if (account.me) setReportFrom(asked);
    else {
      openSettings();
      dropReportQuery();
    }
    setAsked(null);
  }, [asked, account.status, account.me]);
  // 記録の画面が読めたら、通知の URL を消す（a reload does not open it again）。読めなかったら残す。
  useEffect(() => {
    if (!reportFrom) return;
    return ReportSheet.whenReady(dropReportQuery);
  }, [reportFrom]);
  useEffect(() => {
    if (!reportSaved) return;
    const t = setTimeout(() => setReportSaved(false), 2500);
    return () => clearTimeout(t);
  }, [reportSaved]);
  return { reportFrom, setReportFrom, reportSaved, setReportSaved };
}

/** 台風の目安の画面を、どの台風で開くか（通知から）。 */
export function useTyphoonAsked() {
  // 台風の目安 (#220): opened from its notification (?typhoon=<number>, or a message while open).
  const [typhoonAsked, setTyphoonAsked] = useState<number | null>(() => {
    const n = Number(new URLSearchParams(location.search).get("typhoon"));
    if (!n) return null;
    history.replaceState(null, "", location.pathname);
    return n;
  });
  useEffect(() => {
    const onMessage = (e: MessageEvent<{ type?: string; number?: number }>) => e.data?.type === "typhoon" && e.data.number && setTyphoonAsked(e.data.number);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => navigator.serviceWorker?.removeEventListener("message", onMessage);
  }, []);
  return [typhoonAsked, setTyphoonAsked] as const;
}
