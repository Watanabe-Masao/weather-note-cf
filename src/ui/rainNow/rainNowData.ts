// 雨の見込み（確認用）のデータ：こまの一覧（/api/rain-now）と、タイル（/api/rain-tile/…）を読む。
// タイルは一度読んだらこの画面を開いている間は持つ（同じ名前の中身は変わらない）。読めなかったタイルは
// 「取れなかった」として持ち、雨なしとは分ける（R5-1）。地点の値は、段階8 のタイルの地点の画素の色から段を読む
// （画像から読めるのは段まで。shared/rainNow.ts の RAIN_LEVELS）。

import { useEffect, useRef, useState } from "react";
import { clockOf, frameKey, type Level, levelOfPixel, pixelOf, type RainFrame, type RainNowResponse, rainPlace } from "../../../shared/rainNow";

export type Tile = { s: "ok"; img: ImageBitmap } | { s: "missing"; code: number };
const tiles = new Map<string, Promise<Tile>>();

export const tilePath = (f: RainFrame, z: number, x: number, y: number) =>
  `/api/rain-tile/${f.product}/${f.basetime}/${f.member}/${f.validtime}/${z}/${x}/${y}.png`;

export function loadTile(path: string): Promise<Tile> {
  let p = tiles.get(path);
  if (!p) {
    p = fetch(path)
      .then(async (r): Promise<Tile> => (r.ok ? { s: "ok", img: await createImageBitmap(await r.blob()) } : { s: "missing", code: r.status }))
      .catch((): Tile => ({ s: "missing", code: 0 }));
    tiles.set(path, p);
    // 読めなかったものは、次に開いたとき読み直せるように持たない
    p.then((t) => t.s === "missing" && tiles.delete(path));
  }
  return p;
}

const scratch = typeof document !== "undefined" ? document.createElement("canvas") : null;
async function levelAt(f: RainFrame, lat: number, lon: number): Promise<Level> {
  const p = pixelOf(lat, lon, 8);
  const t = await loadTile(tilePath(f, 8, p.x, p.y));
  if (t.s !== "ok" || !scratch) return "missing";
  scratch.width = 256;
  scratch.height = 256;
  const ctx = scratch.getContext("2d", { willReadFrequently: true });
  if (!ctx) return "unread";
  ctx.clearRect(0, 0, 256, 256);
  ctx.drawImage(t.img, 0, 0);
  const d = ctx.getImageData(p.px, p.py, 1, 1).data;
  return levelOfPixel(d[0], d[1], d[2], d[3]) ?? "unread";
}

export type Loaded = { s: "loading" } | { s: "ok"; data: RainNowResponse } | { s: "failed"; message: string };
/**
 * こまの一覧は、まとめのチップ・カード・地図の板で同じものを使う（#551、11/29）。1 分のあいだは読んだものを使い回し、
 * 同じ時に開いた部品が別々に読みに行かない。読み直し（refresh）は使い回さない。読めなかったものは持たない。
 */
const LIST_REUSE_MS = 60_000;
const lists = new Map<string, { at: number; p: Promise<RainNowResponse> }>();
function loadList(station: string, fresh: boolean): Promise<RainNowResponse> {
  const hit = lists.get(station);
  if (!fresh && hit && Date.now() - hit.at < LIST_REUSE_MS) return hit.p;
  const p = fetch(`/api/rain-now?station=${station}`).then(async (r) => (r.ok ? ((await r.json()) as RainNowResponse) : Promise.reject(new Error(`HTTP ${r.status}`))));
  lists.set(station, { at: Date.now(), p });
  p.catch(() => lists.get(station)?.p === p && lists.delete(station));
  return p;
}
/** 画面に出ている間に読み直す間隔（気象庁の雨雲の動きは 5 分ごと。12/16 外部の点検 B10・順 2：前は開いたとき 1 回だけで、古い発表の言葉が残った）。 */
export const RAIN_RELOAD_MS = 5 * 60_000;
export function useRainNow(station: string): [Loaded, () => void] {
  const [v, setV] = useState<Loaded>({ s: "loading" });
  const [n, setN] = useState(0);
  // 画面に出ている間は 5 分ごと、画面に戻ったときにも読み直す（戻ったときは、前に読んでから 1 分より経っていれば）。
  useEffect(() => {
    let at = Date.now();
    const again = () => {
      at = Date.now();
      setN((x) => x + 1);
    };
    const id = setInterval(() => document.visibilityState === "visible" && again(), RAIN_RELOAD_MS);
    const onShow = () => document.visibilityState === "visible" && Date.now() - at > LIST_REUSE_MS && again();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [station]);
  const shown = useRef<string | null>(null);
  useEffect(() => {
    let live = true;
    // 読み直しの間は前の一覧を出したまま（空にしない。届いたら全部の部品が同時に替わる）。最初の読み込みと地点が変わったときだけ「読み込み中」
    // （別の地点の一覧を出したままにしない）。
    if (shown.current !== station) setV({ s: "loading" });
    shown.current = station;
    loadList(station, n > 0)
      .then((data) => live && setV({ s: "ok", data }))
      .catch((e) => live && setV({ s: "failed", message: String(e instanceof Error ? e.message : e) }));
    return () => {
      live = false;
    };
  }, [station, n]);
  return [v, () => setN((x) => x + 1)];
}

/** 地点の段を、こまと1時間の量のぜんぶについて読む（同時に6枚まで）。読めた順に返す。 */
export function useLevels(station: string, frames: RainFrame[]): Map<string, Level> {
  const [levels, setLevels] = useState<Map<string, Level>>(new Map());
  const key = frames.map(frameKey).join(",");
  useEffect(() => {
    const place = rainPlace(station);
    if (!place) return;
    let live = true;
    setLevels(new Map());
    const queue = [...frames];
    const work = async () => {
      for (let f = queue.shift(); f; f = queue.shift()) {
        const l = await levelAt(f, place.lat, place.lon);
        if (!live) return;
        const k = frameKey(f);
        setLevels((prev) => new Map(prev).set(k, l));
      }
    };
    for (let i = 0; i < 6; i++) void work();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` names the frames
  }, [station, key]);
  return levels;
}

// ---- 言葉と時刻 ------------------------------------------------------------------------------------
export const clockOfName = (t: string) => clockOf(t, 0);
export const frameLabel = (now: string, f: Pick<RainFrame, "m" | "kind">) =>
  f.kind === "hourly" ? `${clockOf(now, f.m - 60)}〜${clockOf(now, f.m)}` : clockOf(now, f.m);
const span = (min: number) => {
  const h = Math.floor(min / 60);
  const r = min % 60;
  return h && r ? `${h}時間${r}分` : h ? `${h}時間` : `${r}分`;
};
/** 今からの隔たり（「40分前」「1時間後」「2〜3時間後」「30分〜1時間30分後」）。 */
export function relLabel(f: Pick<RainFrame, "m" | "kind">): string {
  if (f.kind === "hourly") {
    const a = f.m - 60;
    if (a < 0) return `${span(-a)}前〜${span(f.m)}後`;
    return a % 60 === 0 ? `${a / 60}〜${f.m / 60}時間後` : `${a === 0 ? "今" : span(a)}〜${span(f.m)}後`;
  }
  return f.m === 0 ? "今" : f.m < 0 ? `${span(-f.m)}前` : `${span(f.m)}後`;
}

/** 再生の速さ（1こまを出す時間、ミリ秒）：5分＝0.3秒、1時間＝1.2秒。1時間ごとは時間が3倍速く進む。 */
export const STEP_MS = { five: 300, hour: 1200 };
export const SPEED_UP = 60 / STEP_MS.hour / (5 / STEP_MS.five);
/** 古いとする長さ（分）：仮。気象庁の一覧の出方を本物で見て決める。 */
export const STALE_AFTER = { nowcast: 15, hourly: 90 };
