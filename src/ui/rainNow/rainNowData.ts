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
 *   - どのこまも読めなければ「取れず」。一部だけ読めずに雨が無ければ「雨なし（◯:◯◯ まで。一部取れず）」
 *   - 一覧が古い（実況が 60 分より前）ときは「一覧が古い」
 *   - 雨の時刻が今日（日本時間）でなければ「あす」を付ける（23時台に「0:00ごろ」と言うとき）。今日かどうかは見ている時計で決める
 *     （一覧の時刻でない。23:55 の一覧を 0:05 に見て、その日の予報を「あす」と言わない。12/18 雨のレビュー RN-06）
 *   - 雨なしは、今から穴なく続けて読めた所まで（12/18 雨のレビュー RN-02）。一覧の穴（5 分ごとの予報の抜け、1 時間のこまの間）や
 *     読めなかったこまの先は、その先が雨なしでも雨なしの範囲に入れない。言い方は「雨なし（予測は ◯:◯◯ まで）」（12/18 rd-25）。穴なら「一部予報なし」、読めなければ「一部取れず」を添える
 * 今後の雨（1 時間の量）の時刻は、その 1 時間の始まり（「1時台」）。始まりが正時でなければ「1:05〜2:05」と 1 時間を言う
 * （「1時台」と言うと、2 時台に降る分を 1 時台と言う。RN-06）。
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
/** 5 分ごとの予報のこまの間（分）。この間で並ばない所は、一覧の穴（その時刻の予報が無い）。 */
export const NOWCAST_STEP_MIN = 5;
/**
 * 1 時間のこま（m−60〜m の 1 時間、今からの分）を、続いている所ごとにまとめる（12/18 雨のレビュー RN-01）。隣どうし（終わり＝次の始まり）
 * だけつなぎ、すき間は埋めない。こまの数を続いた時間の長さにしないため。
 */
export function hourRuns(hours: RainFrame[]): { from: number; to: number }[] {
  const runs: { from: number; to: number }[] = [];
  for (const m of [...new Set(hours.map((h) => h.m))].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last && m - 60 <= last.to) last.to = Math.max(last.to, m);
    else runs.push({ from: m - 60, to: m });
  }
  return runs;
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
  // 「あす」は見ている時計の日と比べる（一覧の時刻と比べない。RN-06）。
  const tomorrow = (ms: number) => (day(ms) !== day(nowMs) ? "あす " : "");
  // 雨が無いときは、今から穴なく続けて雨なしと読めた所までと言う（届いたこまの終わりまでとしない。途中の穴や読めないこまの先を
  // 雨なしとしない。12/16 外部の点検 B08、12/18 雨のレビュー RN-02）。
  if (!rain) {
    const dry = new Set(ok.map((x) => frameKey(x.f)));
    const known = (f: RainFrame | undefined) => f != null && dry.has(frameKey(f));
    let t = 0;
    let why: "穴" | "取れず" | "分からない" | null = null;
    for (;;) {
      const nc = ahead.find((f) => f.kind !== "hourly" && f.m === t + NOWCAST_STEP_MIN);
      const hr = ahead.find((f) => f.kind === "hourly" && f.m - 60 === t);
      const step = known(nc) ? nc : known(hr) ? hr : undefined;
      if (step) {
        t = step.m;
        continue;
      }
      // 5 分ごとの予報の終わりと次の 1 時間のこまの間は、終わりをまたぐ 1 時間のこま（今後の雨の言葉には使わないこま）が雨なしなら、
      // その 1 時間も雨なしの根拠なので埋める（12/18 渡辺さん、雨のレビューの PR-A）。雨なら埋めない（その先は分からない）。
      const bridge = !nc && !hr ? hours.find((f) => f.m > t && f.m - 60 < t) : undefined;
      const bl = bridge ? levels.get(frameKey(bridge)) : null;
      if (bl === undefined) return "読み込み中";
      if (bridge && bl === -1) {
        t = bridge.m;
        continue;
      }
      if (t < reachMinutes(ahead)) why = nc || hr ? "取れず" : !bridge ? "穴" : typeof bl === "number" ? "分からない" : "取れず";
      break;
    }
    if (t <= 0) return "取れず";
    const end = msOf(now) + t * 60_000;
    const e = jst(end);
    // 結論（雨なし）を先に、どこまでかを後ろの括弧に（rd-25、12/18 渡辺さん「勧めで」：「あす 5:00まで雨なし」は 5 時から降るように読めた）。
    const until = `${tomorrow(end)}${e.getUTCHours()}:${String(e.getUTCMinutes()).padStart(2, "0")} まで`;
    const rest = why === "分からない" ? "その先は分からない" : why === "穴" ? "その先は一部予報なし" : why === "取れず" || ok.length < ls.length ? "一部取れず" : null;
    return rest ? `雨なし（${until}。${rest}）` : `雨なし（予測は ${until}）`;
  }
  const at = msOf(now) + rain.start * 60_000;
  const next = tomorrow(at);
  const d = jst(at);
  if (rain.x.f.kind !== "hourly") return `${next}${clockOf(now, rain.start)}ごろ雨`;
  return d.getUTCMinutes() === 0 ? `${next}${d.getUTCHours()}時台に雨` : `${next}${clockOf(now, rain.start)}〜${clockOf(now, rain.x.f.m)}に雨`;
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
