// 雨の見込み（確認用）のデータ：こまの一覧（/api/rain-now）と、タイル（/api/rain-tile/…）を読む。
// タイルは一度読んだらこの画面を開いている間は持つ（同じ名前の中身は変わらない）。読めなかったタイルは
// 「取れなかった」として持ち、雨なしとは分ける（R5-1）。地点の値は、段階8 のタイルの地点の画素の色から段を読む
// （画像から読めるのは段まで。shared/rainNow.ts の RAIN_LEVELS）。

import { useEffect, useRef, useState } from "react";
import { levelOfPixel, msOf, pixelOf, type RainFrame, type RainNowResponse, rainPlace, RAIN_LEVELS } from "../../../shared/rainNow";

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

/** 地点の段：-1＝雨なし、0〜7＝段、"unread"＝色が読めない、"missing"＝取れなかった。 */
export type Level = number | "unread" | "missing";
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
export const frameKey = (f: RainFrame) => `${f.product}/${f.basetime}/${f.member}/${f.validtime}`;

/**
 * まとめの雨の行の横のチップの短い言葉（#551、11/29 渡辺さん OK の案）：雨雲レーダー（実況・この先1時間・今後の雨 15 時間）で、
 * いちばん早い雨の時刻だけ。行は 1 時間ごとの予報だけで言い、レーダーはここに分ける（出どころを 1 行に混ぜない）。
 *   - こまの段がまだ読めていなければ「読み込み中」。雨なしとは言わない
 *   - どのこまも読めなければ「取れず」。一部だけ読めずに雨が無ければ「雨なし（一部取れず）」
 *   - 一覧が古い（実況が 60 分より前）ときは「一覧が古い」
 *   - 雨の時刻が今日（日本時間）でなければ「あす」を付ける（23時台に「0:00ごろ」と言うとき）
 * 今後の雨（1 時間の量）の時刻は、その 1 時間の始まり（「1時台」）。
 */
export const RADAR_STALE_MIN = 60;
/**
 * 届いたこまのうち、いちばん先の時刻（今からの分）。予測の届く範囲を言うためで、気象の値の集計ではない
 * （calc-sites の数える形にしないのは、雨の量などの値でなく、こまの時刻の並びだから）。こまが無ければ 0。
 */
export function reachMinutes(frames: RainFrame[]): number {
  return frames.map((f) => f.m).sort((a, b) => a - b).at(-1) ?? 0;
}

/**
 * 出どころの違う予報は、同じ時間について言わない（12/17 渡辺さん、段3 中の①：1 日の画面で「降りはじめ 10:20ごろ」の隣に
 * 「この先14時間 雨の予測なし」と並び、10〜11 時について 2 つの予報が逆のことを言っていた）。
 * 5 分ごとの予報（降水ナウキャスト）が届いた終わり（今からの分）。5 分ごとのこまは、その時刻の強さ。無ければ 0（今）。
 */
export function nowcastEnd(frames: RainFrame[]): number {
  return reachMinutes(frames.filter((f) => f.kind !== "hourly" && f.m >= 0));
}
/**
 * 今後の雨（1 時間の量のこま。こまは m−60〜m の 1 時間）のうち、5 分ごとの予報の終わりから先の時間だけ。始まりは固定でなく、
 * 届いた 5 分ごとの予報の終わりから取る（1 時間のこまが終わりをまたぐなら、そのこまは使わず次のこまから）。
 */
export function hoursAfterNowcast(frames: RainFrame[], hours: RainFrame[]): RainFrame[] {
  const end = nowcastEnd(frames);
  return hours.filter((h) => h.m > 0 && h.m - 60 >= end);
}
/** 今からの分の時刻を「11時」「11:30」の形で（文の中の始まりの時刻）。 */
export const hourWord = (now: string, m: number) => {
  const c = clockOf(now, m);
  return c.endsWith(":00") ? `${c.slice(0, -3)}時` : c;
};

export function radarBrief(now: string | null, frames: RainFrame[], hours: RainFrame[], levels: Map<string, Level>, nowMs = Date.now()): string {
  if (!now) return "取れず";
  if ((nowMs - msOf(now)) / 60_000 > RADAR_STALE_MIN) return "一覧が古い";
  // 今後の雨は 5 分ごとの予報の終わりから先だけ（同じ時間を 2 つの予報で言わない。12/17）。
  const ahead = [...frames.filter((f) => f.kind !== "hourly" && f.m >= 0), ...hoursAfterNowcast(frames, hours)];
  if (!ahead.length) return "取れず";
  const ls = ahead.map((f) => ({ f, l: levels.get(frameKey(f)) }));
  if (ls.some((x) => x.l === undefined)) return "読み込み中";
  const ok = ls.filter((x): x is { f: RainFrame; l: number } => typeof x.l === "number");
  if (!ok.length) return "取れず";
  const cur = ok.find((x) => x.f.kind !== "hourly" && x.f.m === 0);
  if (cur && cur.l >= 0) return "いま雨";
  const rain = ok.filter((x) => x.l >= 0).map((x) => ({ x, start: x.f.kind === "hourly" ? x.f.m - 60 : x.f.m })).sort((a, b) => a.start - b.start)[0];
  const day = (ms: number) => jst(ms).toISOString().slice(0, 10);
  // 雨が無いときは、予測のある所までと言う（届いたこまの終わりまで。その先を雨なしとしない。12/16 外部の点検 B08）。
  if (!rain) {
    const end = msOf(now) + reachMinutes(ok.map((x) => x.f)) * 60_000;
    const e = jst(end);
    const until = `${day(end) !== day(msOf(now)) ? "あす " : ""}${e.getUTCHours()}:${String(e.getUTCMinutes()).padStart(2, "0")}まで`;
    return ok.length < ls.length ? `${until}雨なし（一部取れず）` : `${until}雨なし`;
  }
  const at = msOf(now) + rain.start * 60_000;
  const next = day(at) !== day(msOf(now)) ? "あす " : "";
  const d = jst(at);
  return rain.x.f.kind === "hourly" ? `${next}${d.getUTCHours()}時台に雨` : `${next}${clockOf(now, rain.start)}ごろ雨`;
}

// ---- 言葉と時刻 ------------------------------------------------------------------------------------
const jst = (ms: number) => new Date(ms + 9 * 3_600_000);
/** 「今」（UTC の名前）から m 分の時刻を「15:05」に。 */
export const clockOf = (now: string, m: number) => {
  const d = jst(msOf(now) + m * 60_000);
  return `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};
export const clockOfName = (t: string) => {
  const d = jst(msOf(t));
  return `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};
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
export const levelLabel = (l: number) => (l < 0 ? "なし" : RAIN_LEVELS[l].label);
/** 強さの段の呼び方（気象庁の「雨の強さと降り方」：10〜20 やや強い、20〜30 強い、30〜50 激しい、50〜80 非常に激しい、80以上 猛烈な）。 */
export const strengthOf = (l: number) =>
  l >= 7 ? "猛烈な雨" : l >= 6 ? "非常に激しい雨" : l >= 5 ? "激しい雨" : l >= 4 ? "強い雨" : l >= 3 ? "やや強い雨" : l >= 1 ? "雨" : "弱い雨";

/** 再生の速さ（1こまを出す時間、ミリ秒）：5分＝0.3秒、1時間＝1.2秒。1時間ごとは時間が3倍速く進む。 */
export const STEP_MS = { five: 300, hour: 1200 };
export const SPEED_UP = 60 / STEP_MS.hour / (5 / STEP_MS.five);
/** 古いとする長さ（分）：仮。気象庁の一覧の出方を本物で見て決める。 */
export const STALE_AFTER = { nowcast: 15, hourly: 90 };
