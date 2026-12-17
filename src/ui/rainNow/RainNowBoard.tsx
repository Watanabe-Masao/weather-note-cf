// 雨の見込み（確認用）(research/rain-now, 2026-11-18 渡辺さん「A で進める」)：見本（research/rain-now/sample）の形を、
// 気象庁の本物のタイルで動かす。置き場所を決める前に、どのくらいの物が作れるかを確かめるための板で、管理者の
// 「研究用（テスト）」からだけ開く。アプリのほかの表示は変えない。
// - 地図：地点のまわりのタイル（段階 8〜10）。3時間前〜1時間先は5分ごとの強さ、その先15時間先までは1時間の量。
// - グラフ：地点の画素の色から読んだ段。上は強さ（5分ごと）、下は1時間の量（これまで解析雨量、これから今後の雨）。
// - 取れなかったこま・古いデータ・一覧が読めなかったことを、雨なしと分けて見せる。下に「取れ方」を出す（確認用）。
// - 現在地は押したときだけ端末に聞き、「＋」の印だけ出す（値は出さない。位置はサーバーに送らない）。
// 出典：気象庁ホームページ「雨雲の動き」「今後の雨」を加工して作成。
import { useEffect, useMemo, useState } from "react";
import { type ListState, msOf, type RainFrame, RAIN_LEVELS, levelHex, rainPlace, type RainZoom } from "../../../shared/rainNow";
import { STATION_PLACES } from "../../../shared/stationPlaces";
import { Button, Glyph, IconButton, Segmented, Slider } from "../kit";
import { ModalSheet } from "../ModalSheet";
import { type Coast, prefetchFrame, RainNowMap } from "./RainNowMap";
import { RainNowGraph, type Span, SPANS } from "./RainNowGraph";
import { clockOf, clockOfName, frameKey, frameLabel, hourRuns, hourWord, hoursAfterNowcast, type Level, levelLabel, nowcastEnd, NOWCAST_STEP_MIN, reachMinutes, relLabel, SPEED_UP, STALE_AFTER, STEP_MS, strengthOf, useLevels, useRainNow } from "./rainNowData";
import "./rainNow.css";

let coastLoading: Promise<Coast | null> | null = null;
const loadCoast = () =>
  (coastLoading ??= fetch("/data/coast-japan.json")
    .then((r) => (r.ok ? (r.json() as Promise<Coast>) : null))
    .catch(() => null));

export function RainNowBoard({ station, onClose }: { station: string; onClose: () => void }) {
  const place = rainPlace(station);
  const name = STATION_PLACES[station]?.name ?? station;
  const [loaded, reload] = useRainNow(station);
  return (
    <ModalSheet title="雨の見込み" onClose={onClose} className="rn-board">
      <div className="rn-page">
        {!place ? (
          <p className="rn-note">この地点の雨雲の場所はまだ決めていません（地点の表 shared/stationPlaces.ts）。</p>
        ) : loaded.s === "loading" ? (
          <p className="rn-note">気象庁の一覧を読んでいます…</p>
        ) : loaded.s === "failed" ? (
          <div className="rn-stale" role="status">
            <b>一覧が取れませんでした</b>
            <span>{loaded.message}。雨がないという意味ではありません。</span>
            <Button size="sm" onClick={reload}>
              読み直す
            </Button>
          </div>
        ) : !loaded.data.now ? (
          <div className="rn-stale" role="status">
            <b>雨雲の動き（実況）の一覧が取れませんでした</b>
            <span>{loaded.data.lists.obs.error ?? "一覧が空でした"}。雨がないという意味ではありません。</span>
            <Button size="sm" onClick={reload}>
              読み直す
            </Button>
          </div>
        ) : (
          <Board key={loaded.data.fetchedAt} data={loaded.data} place={{ ...place, name }} station={station} reload={reload} />
        )}
      </div>
    </ModalSheet>
  );
}

function Board({
  data,
  place,
  station,
  reload,
}: {
  data: NonNullable<Extract<ReturnType<typeof useRainNow>[0], { s: "ok" }>["data"]>;
  place: { name: string; lat: number; lon: number };
  station: string;
  reload: () => void;
}) {
  const now = data.now!;
  const frames = data.frames;
  const [m, setM] = useState(0);
  const [play, setPlay] = useState(false);
  const [zoom, setZoom] = useState<RainZoom>(8);
  const [span, setSpan] = useState<Span>("6");
  const [coast, setCoast] = useState<Coast | null>(null);
  const [here, setHere] = useState<{ lat: number; lon: number } | null>(null);
  const [hereNote, setHereNote] = useState<string | null>(null);
  useEffect(() => void loadCoast().then(setCoast), []);
  const all = useMemo(() => [...frames.filter((f) => f.kind !== "hourly"), ...data.hours], [frames, data.hours]);
  const levels = useLevels(station, all);
  const frame = frames.find((f) => f.m === m) ?? frames.find((f) => f.m === 0) ?? frames[0];
  const i = frames.indexOf(frame);
  const LAST = frames.at(-1)!.m;

  // 再生：今から先へ進み、いちばん先で今に戻って止まる。刻みに合わせて出す時間を変え、刻みが変わる所で一度止めて知らせる。
  const [note, setNote] = useState<string | null>(null);
  const startPlay = () => {
    if (play) return setPlay(false);
    if (m === LAST) setM(0);
    setPlay(true);
  };
  useEffect(() => {
    if (!play) return setNote(null);
    if (m === LAST) {
      setNote(`ここまで（${relLabel(frame)}）`);
      const t = window.setTimeout(() => (setPlay(false), setM(0)), 1400);
      return () => window.clearTimeout(t);
    }
    const next = frames[i + 1];
    const crossing = frame.kind !== "hourly" && next.kind === "hourly";
    setNote(crossing ? "ここから1時間ごと（今後の雨）" : frame.kind === "hourly" ? `1時間ごと・${SPEED_UP}倍速` : null);
    // 先の3こまを読んでおく
    for (const f of frames.slice(i + 1, i + 4)) prefetchFrame(place, f, zoom);
    const t = window.setTimeout(() => setM(next.m), crossing ? 1400 : frame.kind === "hourly" ? STEP_MS.hour : STEP_MS.five);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the frame follows m
  }, [play, m]);
  const go = (x: number) => {
    setPlay(false);
    setM(x);
    if (x > SPANS[span].to) setSpan(x > SPANS["12"].to ? "24" : "12");
  };
  const askHere = () => {
    if (!navigator.geolocation) return setHereNote("この端末では現在地を出せません");
    setHereNote("現在地を聞いています…");
    navigator.geolocation.getCurrentPosition(
      (p) => (setHere({ lat: p.coords.latitude, lon: p.coords.longitude }), setHereNote(null)),
      () => setHereNote("現在地は出せませんでした（許可されていないか、取れませんでした）"),
      { maximumAge: 300_000, timeout: 10_000 },
    );
  };

  // データの新しさ
  const clock = Date.now();
  const ageOf = (t: string | null) => (t ? Math.round((clock - msOf(t)) / 60_000) : null);
  const nowAge = ageOf(now);
  const hourly = data.lists.rasrf.latest;
  const hourlyAge = ageOf(hourly);
  const stale: string[] = [];
  if (nowAge != null && nowAge >= STALE_AFTER.nowcast) stale.push(`雨雲の動きは${clockOfName(now)}のまま（${nowAge}分前）`);
  if (hourly && hourlyAge != null && hourlyAge >= STALE_AFTER.hourly) stale.push(`今後の雨は${clockOfName(hourly)}発表のまま（${hourlyAge}分前）`);
  const listFailed = (["nowcast", "rasrf"] as const).filter((k) => !data.lists[k].ok || data.lists[k].count === 0);

  const fiveCount = frames.filter((f) => f.kind !== "hourly").length;
  const hourCount = frames.length - fiveCount;
  const isAmount = frame.kind === "hourly";
  return (
    <>
      {(stale.length > 0 || listFailed.length > 0) && (
        <p className="rn-stale" role="status">
          <b>新しいデータが取れていません</b>
          {stale.map((s) => (
            <span key={s}>{s}。</span>
          ))}
          {listFailed.map((k) => (
            <span key={k}>
              {k === "nowcast" ? "雨雲の動き（予測）" : "今後の雨"}の一覧が取れませんでした{data.lists[k].error ? `（${data.lists[k].error}）` : ""}。
            </span>
          ))}
        </p>
      )}
      <div className="rn-say">
        {aheadItems(now, frames, data.hours, levels).map((it) => (
          <div key={it.label} className="rn-say-item">
            <small>{it.label}</small>
            <b>{it.value}</b>
            {it.sub && <span>{it.sub}</span>}
          </div>
        ))}
      </div>
      <RainNowMap now={now} frame={frame} zoom={zoom} onZoom={setZoom} note={play ? note : null} place={place} here={here} coast={coast} />
      <Slider
        className="rn-scrub"
        min={0}
        max={frames.length - 1}
        step={1}
        ticks={[frames.findIndex((f) => f.m === 0)].filter((k) => k >= 0)}
        thumbs={[
          {
            value: i,
            label: "地図の時刻",
            valueText: `${frameLabel(now, frame)} ${relLabel(frame)}${isAmount ? " 1時間の量の予測" : frame.m > 0 ? " 予測" : " 実況"}`,
            onChange: (k) => go(frames[k].m),
          },
        ]}
      />
      <div className="rn-scale">
        <span style={{ flex: Math.max(1, fiveCount - 1) }}>
          <i>{relLabel(frames[0])}</i>
          <i>今</i>
          <i>{relLabel(frames[fiveCount - 1])}</i>
        </span>
        {hourCount > 0 && (
          <span style={{ flex: hourCount }} className="hourly">
            <i>{relLabel({ m: frames.at(-1)!.m, kind: frames[0].kind })}</i>
          </span>
        )}
      </div>
      <div className="rn-ctl">
        <IconButton label="ひとつ前" onClick={() => go(frames[Math.max(0, i - 1)].m)}>
          <Glyph name="prev" />
        </IconButton>
        <Button className="rn-wide" aria-pressed={play} onClick={startPlay}>
          {play ? "停止" : "再生"}
        </Button>
        <IconButton label="ひとつ先" onClick={() => go(frames[Math.min(frames.length - 1, i + 1)].m)}>
          <Glyph name="next" />
        </IconButton>
        <Button className="rn-wide" onClick={() => go(0)}>
          今に戻る
        </Button>
      </div>
      <div className="rn-legend" aria-label={`凡例：${isAmount ? "1時間の量（mm）" : "雨の強さ（mm/h）"}`}>
        <b className={`rn-legend-title${isAmount ? " amount" : ""}`} aria-live="polite">
          {isAmount ? "1時間の量（mm）" : "雨の強さ（mm/h）"}
        </b>
        {RAIN_LEVELS.map((l, k) => (
          <span key={l.label}>
            <i style={{ background: levelHex(k) }} />
            {k === 0 ? "<1" : l.from}
          </span>
        ))}
        <Button size="sm" className="rn-here" onClick={askHere}>
          <Glyph name="plus" /> 現在地{here ? "（出しています）" : "を出す"}
        </Button>
        {hereNote && <span className="rn-here-note">{hereNote}</span>}
      </div>
      <div className="rn-span">
        <Segmented
          label="グラフの幅"
          value={span}
          onChange={setSpan}
          options={[
            { id: "6", label: "6時間" },
            { id: "12", label: "12時間" },
            { id: "24", label: "24時間" },
          ]}
        />
      </div>
      <RainNowGraph now={now} m={frame.m} span={span} onPick={go} frames={frames} hours={data.hours} levels={levels} />
      <p className="rn-issued">
        <span>雨雲の動き {clockOfName(now)}</span>
        {data.lists.nowcast.latest && <span>予測 {clockOfName(data.lists.nowcast.latest)}発表</span>}
        {hourly && <span>今後の雨 {clockOfName(hourly)}発表</span>}
      </p>
      <p className="rn-note">地点の値は画像の色から読んだ段です（10〜20mm/h のように幅で）。グラフの縦は段の目盛りで、等間隔ではありません。</p>
      <details className="rn-diag">
        <summary>取れ方（確認用）</summary>
        <Diag data={data} levels={levels} expected={all} reload={reload} />
      </details>
      <p className="rn-credit">出典：気象庁ホームページ「雨雲の動き」「今後の雨」を加工して作成。海岸線：Natural Earth。</p>
    </>
  );
}

function Diag({ data, levels, expected, reload }: { data: { lists: Record<"obs" | "nowcast" | "rasrf", ListState>; fetchedAt: string }; levels: Map<string, Level>; expected: RainFrame[]; reload: () => void }) {
  const names = { obs: "雨雲の動き（実況）", nowcast: "雨雲の動き（予測）", rasrf: "今後の雨" } as const;
  const got = expected.map((f) => levels.get(frameKey(f)));
  const count = (p: (l: Level | undefined) => boolean) => got.filter(p).length;
  return (
    <div className="rn-diag-body">
      <table>
        <tbody>
          {(Object.keys(names) as (keyof typeof names)[]).map((k) => {
            const l = data.lists[k];
            return (
              <tr key={k}>
                <th scope="row">{names[k]}</th>
                <td>{l.ok ? `${l.count}こま` : `取れなかった（${l.error ?? "不明"}）`}</td>
                <td>{l.latest ? `${clockOfName(l.latest)}発表` : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {data.lists.rasrf.bases && data.lists.rasrf.bases.length > 0 && (
        <p>
          今後の雨の発表ごと（新しい順）：
          {data.lists.rasrf.bases.map((b) => `${clockOfName(b.basetime)}発表 ${b.count}行（${clockOfName(b.first)}〜${clockOfName(b.last)}）`).join("、")}
        </p>
      )}
      <p>
        地点の値：{expected.length}こまのうち 読めた {count((l) => typeof l === "number")}・取れなかった {count((l) => l === "missing")}・色が読めない {count((l) => l === "unread")}・読み込み中{" "}
        {count((l) => l === undefined)}
      </p>
      <p>
        一覧を読んだ時刻：{new Date(data.fetchedAt).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo" })}{" "}
        <Button size="sm" onClick={reload}>
          読み直す
        </Button>
      </p>
    </div>
  );
}

/** 言葉の 1 枚。long は今後の雨（この先N時間）の 1 枚（見出しは届いた長さで替わるので、言葉でなくこれで見分ける。12/16）。 */
/**
 * こま 1 枚の言葉。span はその言葉が言う時間（今からの分、from〜to）。5 分ごとの予報と今後の雨で、同じ時間を言わないことを
 * 試験で確かめるため（12/17 渡辺さん、段3 中の①）。
 */
export type Ahead = { label: string; value: string; sub?: string; long?: true; span?: { from: number; to: number } };

/**
 * 1 日の画面のカードに出す 2 枚：今に近い 1 枚と、今後の雨（この先N時間）の 1 枚。今後の雨は見出しの言葉でなく long の印で選ぶ
 * （見出しは届いた長さで「この先7時間」などに替わる。12/16 e2e RN0、#1123）。板と同じ並び。こまの詳しい言葉は地図の板で。
 */
export function cardPair(items: Ahead[]): Ahead[] {
  return [items.find((x) => !x.long), items.find((x) => x.long)].filter((x): x is Ahead => x != null);
}

/** この先の言葉：今／降りはじめ・いちばん強い・やむ／その後・この先15時間。段で言う（値そのものは画像から読めない）。 */
export function aheadItems(now: string, frames: RainFrame[], hours: RainFrame[], levels: Map<string, Level>, nowMs = Date.now()): Ahead[] {
  // 「◯分後」は今の時計から数える（一覧の時刻からではない。時間が過ぎても「5分後」と言い続けない。過ぎたら言わない。12/16 外部の点検 B10）。
  const passed = Math.max(0, Math.floor((nowMs - msOf(now)) / 60_000));
  const after = (m: number) => (m - passed > 0 ? `${m - passed}分後` : undefined);
  const lv = (f: RainFrame | undefined) => (f ? levels.get(frameKey(f)) : undefined);
  const cur = frames.find((f) => f.m === 0);
  const ahead = frames.filter((f) => f.kind === "nowcast");
  const ls = ahead.map((f) => ({ f, l: lv(f) }));
  const out: Ahead[] = [];
  // 5 分ごとの予報の見出しは届いた長さで（30 分で終わるなら「この先30分」。1 時間と決めない。12/18 雨のレビュー RN-03）。
  const end = nowcastEnd(frames);
  const near = end > 0 && end < 60 ? `この先${end}分` : "この先1時間";
  // 一覧の穴（5 分ごとに並ばない時刻）は、読めなかったこまと同じく「取れなかった」に数える（無い所を雨なしと言わない。RN-02）。
  let holes = 0;
  for (let m = NOWCAST_STEP_MIN; m <= end; m += NOWCAST_STEP_MIN) if (!ahead.some((f) => f.m === m)) holes++;
  if (lv(cur) === undefined || ls.some((x) => x.l === undefined)) return [{ label: "この先1時間", value: "読み込み中…" }];
  const curL = lv(cur);
  const lost = ls.filter((x) => typeof x.l !== "number").length + holes;
  if (!ahead.length) out.push({ label: "この先1時間", value: "取れなかった", sub: "予測の一覧がありません" });
  else {
    const rain = ls.filter((x): x is { f: RainFrame; l: number } => typeof x.l === "number" && x.l >= 0);
    if (typeof curL === "number" && curL >= 0) out.push({ label: "今", value: strengthOf(curL), sub: `${levelLabel(curL)}mm/h` });
    else if (typeof curL !== "number") out.push({ label: "今", value: "取れなかった" });
    else if (rain[0]) out.push({ label: "降りはじめ", value: `${clockOf(now, rain[0].f.m)}ごろ`, sub: after(rain[0].f.m) });
    else out.push({ label: near, value: lost ? "雨の予測なし（一部取れず）" : "雨の予測なし" });
    if (rain.length) {
      const peak = rain.reduce((a, b) => (b.l > a.l ? b : a));
      out.push({ label: "いちばん強い", value: `${clockOf(now, peak.f.m)}ごろ`, sub: `${levelLabel(peak.l)}mm/h・${strengthOf(peak.l)}` });
      // 最初の雨から 5 分ごとに続けて読めた所をたどる。次が雨なしなら「やむ」、次が無い・読めないなら、そこまでの雨で、その先は
      // 分からない（「降り続く」と言い切らない。12/16 外部の点検 B09・B11。穴や読めないこまを飛ばして、やむ・最後まで雨と言わない。RN-02）。
      const at = (m: number) => ls.find((x) => x.f.m === m);
      let last = rain[0].f.m;
      for (let n = at(last + NOWCAST_STEP_MIN); typeof n?.l === "number" && n.l >= 0; n = at(last + NOWCAST_STEP_MIN)) last = n.f.m;
      const stop = at(last + NOWCAST_STEP_MIN);
      out.push(stop?.l === -1 ? { label: "やむ", value: `${clockOf(now, stop.f.m)}ごろ`, sub: after(stop.f.m) } : { label: "その後", value: `${clockOf(now, last)}まで雨の予測`, sub: "その先は分からない" });
    }
    if (lost) out.push({ label: near, value: `${lost}こま取れなかった` });
  }
  // 5 分ごとの予報の言葉が言う時間（今〜届いた終わり）。
  for (const x of out) x.span = { from: 0, to: end };
  // 今後の雨：雨の時間の数と、いちばん多い1時間（段で）。5 分ごとの予報の終わりから先の時間だけ（出どころの違う予報は、同じ時間に
  // ついて言わない。12/17 渡辺さん）。始まりは届いた 5 分ごとの予報の終わりから取る（固定しない）。
  const listed = hours.some((f) => f.m > 0);
  const next = hoursAfterNowcast(frames, hours).map((f) => ({ f, l: lv(f) }));
  if (!next.length) out.push({ label: "この先15時間", value: "取れなかった", sub: listed ? "5 分ごとの予報より先の今後の雨がありません" : "今後の雨の一覧がありません", long: true });
  else if (next.some((x) => x.l === undefined)) out.push({ label: "この先15時間", value: "読み込み中…", long: true });
  else {
    const ok = next.filter((x): x is { f: RainFrame; l: number } => typeof x.l === "number");
    const missed = next.length - ok.length;
    const rainy = ok.filter((x) => x.l >= 0);
    const most = rainy.reduce<{ f: RainFrame; l: number } | null>((a, b) => (a == null || b.l > a.l ? b : a), null);
    // 見出しは届いた予測の長さで言う（一覧が途中までなら「◯時から7時間」。15 時間と決めて、無い所まで雨なしと言わない。12/16 外部の点検 B08）。
    // 始まりは 5 分ごとの予報の終わり以降の最初のこまの始まり（「11時から13時間」、12/17）。5 分ごとの予報が無ければ今から（「この先◯時間」）。
    const from = next.map((x) => x.f.m - 60).sort((a, b) => a - b)[0];
    const to = reachMinutes(next.map((x) => x.f));
    // 時間の長さは、使った 1 時間のこまの数（割り算で出さない：こまの間は 1 時間とは限らず、発表の違うこまが混ざって
    // 「12.1666…時間」になった。12/17 実機 15:01）。
    const hoursLong = next.length;
    // こまの間に穴があれば「◯から N 時間」と続けて言わない（穴をまたいで 1:05〜2:05 と 2:15〜4:15 を「1:05から3時間」と言った。
    // 12/18 雨のレビュー RN-01）。そのときは始まりと終わりの時刻を言い、穴を添える。span は始まり〜終わり（穴を含む外枠）。
    const runs = hourRuns(next.map((x) => x.f));
    const gaps = runs.slice(1).map((r, k) => ({ from: runs[k].to, to: r.from }));
    const gapSub = gaps.length ? `${clockOf(now, gaps[0].from)}〜${clockOf(now, gaps[0].to)}は予報なし${gaps.length > 1 ? "（ほかにも）" : ""}` : undefined;
    const label = gaps.length ? `${clockOf(now, from)}〜${clockOf(now, to)}の予報` : from > 0 ? `${hourWord(now, from)}から${hoursLong}時間` : `この先${hoursLong}時間`;
    const span = { from, to };
    const subOf = (...xs: (string | undefined)[]) => xs.filter(Boolean).join("・") || undefined;
    out.push(
      rainy.length
        ? { label, long: true, span, value: `雨は${rainy.length}時間${missed ? "以上" : ""}`, sub: subOf(missed ? `${missed}時間分は取れなかった` : `多いのは${clockOf(now, most!.f.m - 60)}〜 ${levelLabel(most!.l)}mm`, gapSub) }
        : { label, long: true, span, value: missed ? "雨の予測なし（一部取れず）" : gaps.length ? "雨の予測なし（一部予報なし）" : "雨の予測なし", sub: subOf(missed ? `${missed}時間分は取れなかった` : undefined, gapSub) },
    );
  }
  return out;
}
