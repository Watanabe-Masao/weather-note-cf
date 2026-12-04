// The app's single store instance, and a React hook to read it.

import { onNewVersion } from "../pwa";
import { useSyncExternalStore } from "react";
import { openStorage } from "./db";
import { fetchJson } from "./fetchJson";
import { WeatherStore } from "./store";
import { noteStartup } from "../startupTiming";


let version = 0;
let instance: WeatherStore | null = null;
let starting: Promise<WeatherStore> | null = null;

/** Open storage, create the store and keep the date in step with the device.
 * 失敗したら覚えておかない（次に呼ばれたときにやり直す。11/29 レビュー：失敗した起動を持ち続け、開き直すまで直らなかった）。 */
export function startStore(): Promise<WeatherStore> {
  starting ??= (async () => {
    // 新しい版が保存を使い始めたら（DB の版を上げた）、こちらは接続を閉じて道を譲り、保存に書くのを止める（S4-V1）。
    let made: WeatherStore | null = null;
    const storage = await openStorage(undefined, { onClosed: () => made?.stopWriting("新しい版のアプリが保存を使い始めました") });
    const local = (() => {
      try {
        return globalThis.localStorage ?? null;
      } catch {
        return null;
      }
    })();
    const store = new WeatherStore({
      storage,
      fetchJson: (path) => fetchJson(path),
      localStore: local,
      persist: navigator.storage?.persist ? () => navigator.storage.persist() : undefined,
      onTiming: noteStartup,
    });
    made = store;
    // 新しい版が届いて受け持った（Service Worker）。開き直すまで、古いコードは保存に書かない（12/4 ②）。
    onNewVersion(() => store.stopWriting("新しい版が届きました"));
    await store.start();
    store.subscribe(() => version++);
    // A new day starts a new session; otherwise only today's observations are asked again, and
    // only while the app is on screen (refreshLive asks nothing until they are 10 minutes old).
    const tick = async () => {
      if (!(await store.checkDate()) && !document.hidden) store.refreshLive();
    };
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) void tick();
    });
    setInterval(() => void tick(), 60_000);
    instance = store;
    version++;
    return store;
  })();
  const attempt = starting;
  attempt.catch(() => {
    if (starting === attempt) starting = null;
  });
  return attempt;
}

/** 起動に失敗したときに、間をあけてやり直す（1・3・10・30 秒、そのあとは 30 秒ごと）。 */
const RETRY_MS = [1_000, 3_000, 10_000, 30_000];

const subscribe = (fn: () => void) => {
  let unsubscribe = () => {};
  let cancelled = false; // React may unsubscribe before storage has opened (e.g. Strict Mode)
  let timer: ReturnType<typeof setTimeout> | null = null;
  const tryStart = (n: number) => {
    startStore().then(
      (s) => {
        if (cancelled) return;
        unsubscribe = s.subscribe(fn);
        fn();
      },
      () => {
        if (cancelled) return;
        timer = setTimeout(() => tryStart(n + 1), RETRY_MS[Math.min(n, RETRY_MS.length - 1)]);
      },
    );
  };
  tryStart(0);
  return () => {
    cancelled = true;
    if (timer) clearTimeout(timer);
    unsubscribe();
  };
};

/** Re-render whenever the store reports a change; returns the store (null until it is ready). */
export function useWeatherStore(): WeatherStore | null {
  useSyncExternalStore(subscribe, () => version);
  return instance;
}
