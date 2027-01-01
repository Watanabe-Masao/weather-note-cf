// The comparison the screen shows: target day, comparison day, and how they move together.
//
// Linked: the comparison day follows the target day by the chosen rule (or a fixed custom offset).
// Independent: each side moves on its own. Switching back to linked keeps the current pair by
// turning the gap into a custom offset (spec decision).

import stationList from "../shared/stations.json";
import { useCallback, useEffect, useMemo, useState } from "react";
import { addDays, FIRST_DAY, isDay, jstToday } from "../shared/dates";
import { sameWeekdayBack } from "../shared/prevYear";
import { clampDay, COMPARE_MODES, compareGap, type CompareMode, matchDate, offsetOf, presetOf, switchMode } from "./compare";
import { lastDay } from "./data/plan";
import { dropLook, LINE_OFF, type LineState, lineupOf, lookAt, withLineMode } from "./lineup";
import { knownMetric, type MetricId } from "./metricNames";

/**
 * 個別: the days move on their own, so the rule shown is whatever the pair now is — its preset's
 * name when it matches one, else カスタム (with that interval), never a preset the pair has left.
 */
function named(v: ViewState): ViewState {
  const preset = presetOf(v.target, v.compare);
  return { ...v, mode: preset ?? "custom", offset: preset ? v.offset : offsetOf(v.target, v.compare) };
}

/**
 * 連動と個別の切り替え（比べの台帳 C17、12/13 段2 に足した 7 つの 6：外部の w05）。連動にするときは画面の組み合わせを保つ
 * （今の 2 日の間隔を、プリセットの名前かカスタムの間隔として持つ）。個別にするときは、今の決まりで比べる日を決める。
 * 前は useView の中だけにあって単体の試験が無く、壊しても e2e が通った。決め方は今までと同じ（関数に出しただけ）。
 */
export function withLinked(v: ViewState, linked: boolean): ViewState {
  if (linked === v.linked) return v;
  // Linking keeps the pair on screen; it stays under its preset's name when it is one (前日 stays 前日).
  if (linked) return { ...v, linked, mode: presetOf(v.target, v.compare) ?? "custom", offset: offsetOf(v.target, v.compare) };
  return { ...v, linked, compare: matchDate(v.target, v.mode, v.offset) ?? sameWeekdayBack(v.target) };
}

/**
 * 開いたまま日付が変わったとき（12/14 渡辺さん b、Project「開いたまま日付が変わったときの決まり（案）」）：
 * 最後に選んでいた対象日が前の今日なら、新しい今日へ移す。連動なら比べる日も今の比べ方で一緒に動く（比べる日は mode・offset から決まる）。
 * 個別なら比べる日は動かさない。比べ方の名前と間隔は、手で対象日を動かしたときと同じく named() で今の 2 日から決め直す
 * （README 6 章「個別で動かして決まりから外れたら『カスタム』」。12/14 段2 の完了審査 A の SA-C-01：前は名前が「1日前」のまま残った）。
 * 今日でない日を選んでいたら、何も動かさない（開いたあとに過去の日へ動かした人を今日へ戻さない）。
 * 見ていた画面（グラフの項目・地点・1 日モード）は変えない。
 */
export function rollover(v: ViewState, oldToday: string, newToday: string): ViewState {
  if (oldToday === newToday || v.target !== oldToday) return v;
  const moved = { ...v, target: newToday };
  return v.linked ? moved : named(moved);
}

/** 今日のページで比較日（または決まった比べ方）を選んだあとの状態。今日を基に、連動で。 */
export function todayPick(v: ViewState, today: string, pick: { date: string } | { mode: CompareMode }): ViewState {
  if ("mode" in pick) return { ...v, linked: true, mode: pick.mode, compare: matchDate(today, pick.mode, v.offset) ?? v.compare };
  const preset = presetOf(today, pick.date);
  return { ...v, linked: true, mode: preset ?? "custom", offset: offsetOf(today, pick.date), compare: pick.date };
}

export interface ViewState {
  station: string;
  target: string;
  /** Only used when not linked. */
  compare: string;
  linked: boolean;
  mode: CompareMode;
  offset: number;
  metric: MetricId;
  /** Feel in the sun (radiation counted) or in the shade. */
  sun: boolean;
  /**
   * 1日モード (#247): the comparison day is not shown — the target's week stays, and the selected day
   * is told in detail under it. Only this switches; the comparison rule is kept for going back.
   */
  single: boolean;
  /** 並べるのページ（1/1 渡辺さん、src/lineup.ts）：下の表を、選んだ比べ方の並び（毎年・毎週など）で出す。 */
  line: LineState;
}

/** 並べるのページへ移る・離れる。並べるの選びは残る。 */
export function withLineup(v: ViewState, on: boolean): ViewState {
  return { ...v, line: { ...v.line, on } };
}

/** 画面に出す比較日。並べるの間は、下の表の真ん中の日。 */
export function shownCompare(v: ViewState, last: string): string | null {
  if (v.single) return null;
  if (v.line.on) return lineupOf(v, last).look;
  return v.linked ? matchDate(v.target, v.mode, v.offset) : v.compare;
}

const SAVED = "weather-note:view";
/**
 * 地点の一覧の版（shared/stations.json）。覚えた地点の番号と一緒に保存し、どの版の番号かを分ける。
 * 2：2026-12-21、全地点を気象庁の都府県の頁に合わせた（36 地点の番号）。番号が入れ替わった組
 * （名護 47918 ⇄ 石垣島など）があるので、番号だけでは前の版の番号か今の版の番号か分からない。
 * 版の無い保存は 1（それより前）とみなす。
 */
export const STATIONS_REV = 2;
/** 版 1 の番号 → 版 2 の番号（同じ名前の地点）。47896 は 2026-11-23 の室戸岬（FS-02）。 */
const RENAMED_STATIONS: Record<number, Record<string, string>> = {
  1: { "47896": "47899", "47406": "47404", "47425": "47426", "47597": "47598", "47598": "47570", "47646": "47629", "47620": "47637", "47654": "47656", "47655": "47654", "47656": "47657", "47602": "47612", "47607": "47602", "47606": "47607", "47608": "47606", "47622": "47631", "47755": "47741", "47756": "47755", "47742": "47740", "47748": "47744", "47892": "47887", "47897": "47892", "47784": "47762", "47787": "47784", "47785": "47754", "47805": "47817", "47803": "47843", "47821": "47824", "47823": "47838", "47822": "47829", "47829": "47822", "47838": "47823", "47918": "47940", "47927": "47929", "47929": "47927", "47942": "47918", "47912": "47945", "47945": "47912" },
};
/** The days being looked at, for this session only: a reload (a new version, pwa.ts) keeps them. */
const SESSION = "weather-note:view-days";
const DEFAULTS: Omit<ViewState, "target" | "compare"> = {
  station: "47893",
  linked: true,
  mode: "sameDate",
  offset: -364,
  metric: "temp",
  sun: true,
  // 初めて開いたときは 1日モード（11/29 渡辺さん：初めての人には、文章でまとめる 1日のほうが入りやすい）。
  // 一度でも比較・1日を選んだ人は、その選んだほうで開く（覚えている値を使う）。
  single: true,
  line: LINE_OFF,
};

/**
 * 覚えていた地点の番号を、今の一覧の番号に（前の版の番号は同じ名前の地点の今の番号へ、一覧に無ければ高知）。
 * rev は保存したときの一覧の版（版の無い保存は 1）。
 */
export function knownStation(id: unknown, rev: unknown = STATIONS_REV): string {
  const from = typeof rev === "number" && rev >= 1 && rev <= STATIONS_REV ? rev : 1;
  let s = typeof id === "string" ? id : "";
  for (let r = from; r < STATIONS_REV; r++) s = RENAMED_STATIONS[r]?.[s] ?? s;
  return (stationList as { blockNo: string }[]).some((x) => x.blockNo === s) ? s : DEFAULTS.station;
}

/**
 * 日付を選んだ比べ方（カスタム）と個別は、その日かぎり（12/20 渡辺さん「その日かぎりにする」）。決まった比べ方（連動のプリセット）は
 * 日をまたいで覚える。前は選んだ日付も localStorage に残り、何日たっても今日のページが「379日前」の日と比べ続けた（Safari）。
 */
export const isRule = (v: Pick<ViewState, "linked" | "mode">): boolean => v.linked && v.mode !== "custom";

/** その日だけ覚える、日付を選んだ比べ方・個別の組み合わせ。 */
interface DayPick {
  day: string;
  linked: boolean;
  mode: CompareMode;
  offset: number;
  compare: string;
}

/** 並べるは、開いていたかと決まった比べ方だけを覚える（lineup）。真ん中の日や選んだ日は、開き直すと 1 個目から。 */
type Saved = Partial<Omit<ViewState, "target" | "compare" | "line">> & { pick?: DayPick; stationsRev?: unknown; lineup?: { on: boolean; mode: CompareMode } };

/**
 * 覚えていた値から、開いた日の比べ方を決める。その日に選んだ組み合わせ（pick）が今日のものならそれを、
 * そうでなければ覚えている決まった比べ方を使う。決まった比べ方でない値が残っていたら（前の版の保存）、既定に戻す。
 */
export function savedRule(saved: Saved, today: string): Pick<ViewState, "linked" | "mode" | "offset"> & { compare?: string } {
  const p = saved.pick;
  if (p && p.day === today && isDay(p.compare)) return { linked: p.linked, mode: p.mode, offset: p.offset, compare: p.compare };
  const rule = { linked: saved.linked ?? DEFAULTS.linked, mode: saved.mode ?? DEFAULTS.mode, offset: saved.offset ?? DEFAULTS.offset };
  return isRule(rule) ? rule : { linked: DEFAULTS.linked, mode: DEFAULTS.mode, offset: DEFAULTS.offset };
}

/** 保存する値：決まった比べ方はそのまま、日付を選んだ・個別のときは前の決まった比べ方を残して、今日の組み合わせを pick に。 */
export function toSaved(view: ViewState, today: string, before: Saved): Saved {
  const { station, linked, mode, offset, metric, sun, single } = view;
  const line = { on: view.line.on, mode: view.line.mode === "custom" ? (before.lineup?.mode ?? LINE_OFF.mode) : view.line.mode };
  // 一度も開いていなければ書かない。
  const lineup = line.on || before.lineup ? { lineup: line } : {};
  if (isRule(view)) return { ...lineup, station, stationsRev: STATIONS_REV, linked, mode, offset, metric, sun, single };
  const kept = savedRule({ ...before, pick: undefined }, today);
  return { ...lineup, station, stationsRev: STATIONS_REV, linked: kept.linked, mode: kept.mode, offset: kept.offset, metric, sun, single, pick: { day: today, linked, mode, offset, compare: view.compare } };
}

/** 覚えていた並べるの選び。知らない値は既定に。 */
function savedLine(x: unknown): Pick<LineState, "on" | "mode"> {
  const v = (x ?? {}) as { on?: unknown; mode?: unknown };
  const mode = COMPARE_MODES.find((m) => m.mode === v.mode && m.mode !== "custom")?.mode ?? LINE_OFF.mode;
  return { on: v.on === true, mode };
}

function load(today: string): ViewState {
  let saved: Saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(SAVED) ?? "{}");
  } catch {
    // Storage blocked or corrupt: start from defaults.
  }
  const { compare: picked, ...rule } = savedRule(saved, today);
  const { pick: _pick, lineup, ...rest } = saved;
  const base = { ...DEFAULTS, ...rest, ...rule, line: { ...LINE_OFF, ...savedLine(lineup) } };
  // 番号を直した地点（2026-11-23 FS-02 の室戸岬、2026-12-21 の全地点）。前の版の番号を覚えていたら
  // 同じ名前の地点の今の番号に。一覧に無い地点は既定（高知）に戻す。
  base.station = knownStation(base.station, saved.stationsRev ?? 1);
  base.metric = knownMetric(base.metric);
  base.single = typeof saved.single === "boolean" ? saved.single : DEFAULTS.single;
  try {
    const days = JSON.parse(sessionStorage.getItem(SESSION) ?? "null");
    // Only on the same day: the next morning starts from today again.
    if (days?.today === today && isDay(days.target) && isDay(days.compare)) return { ...base, target: days.target, compare: days.compare };
  } catch {
    // Not kept: start from today.
  }
  if (!base.linked && picked) return { ...base, target: today, compare: picked };
  return { ...base, target: today, compare: matchDate(today, base.mode, base.offset) ?? sameWeekdayBack(today) };
}

export function useViewState() {
  const [today, setToday] = useState(jstToday);
  const [view, setView] = useState<ViewState>(() => load(today));
  const [direction, setDirection] = useState<-1 | 0 | 1>(0);

  // 開いたまま日付が変わったら（1 分ごとと、画面に戻ったとき確かめる）、今日を新しくし、決まりどおり対象日を動かす（rollover）。
  useEffect(() => {
    const check = () => {
      const t = jstToday();
      if (t === today) return;
      setView((v) => rollover(v, today, t));
      setToday(t);
    };
    const id = window.setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [today]);

  useEffect(() => {
    try {
      let before: Saved = {};
      try {
        before = JSON.parse(localStorage.getItem(SAVED) ?? "{}");
      } catch {
        // Corrupt: keep nothing from it.
      }
      localStorage.setItem(SAVED, JSON.stringify(toSaved(view, today, before)));
      sessionStorage.setItem(SESSION, JSON.stringify({ today, target: view.target, compare: view.compare }));
    } catch {
      // Not saving preferences is harmless.
    }
  }, [view, today]);

  const last = lastDay(jstToday());
  // 対象日は比較のしかたから独立（2026-11-24 渡辺さん「対象日が意図せず動く」）：どの比較でも、1日モードでも、
  // 記録の始まりから予報の最後の日まで選べる。比較日が無い・まだ無いときは、比較側に理由（compareGap）。
  const bounds = { min: FIRST_DAY, max: last };
  const compareDate = shownCompare(view, last);
  const lineup = useMemo(() => (view.line.on && !view.single ? lineupOf(view, last) : null), [view, last]);
  // 並べるで相手が 1 日も無いときのわけは、毎日の並びの比較日（1 個目）のわけと同じ。
  const gap = view.single ? null : lineup && !lineup.look ? compareGap(matchDate(lineup.base, view.line.mode), view.line.mode, last) : compareGap(compareDate, view.mode, last);

  const moveTarget = useCallback(
    (next: string) => {
      setView((v) => {
        const t = clampDay(next, FIRST_DAY, lastDay(jstToday()));
        if (t !== v.target) setDirection(t < v.target ? -1 : 1);
        return v.linked ? { ...v, target: t } : named({ ...v, target: t });
      });
    },
    [],
  );

  /** Moving the comparison day: linked moves both by the same number of days. */
  const moveCompare = useCallback((next: string) => {
    setView((v) => {
      if (v.linked) {
        const current = matchDate(v.target, v.mode, v.offset) ?? v.target;
        const delta = offsetOf(current, next);
        const t = clampDay(addDays(v.target, delta), FIRST_DAY, lastDay(jstToday()));
        if (t !== v.target) setDirection(t < v.target ? -1 : 1);
        return { ...v, target: t };
      }
      const c = clampDay(next, FIRST_DAY, lastDay(jstToday()));
      if (c !== v.compare) setDirection(c < v.compare ? -1 : 1);
      return named({ ...v, compare: c });
    });
  }, []);

  const setLinked = useCallback((linked: boolean) => {
    setView((v) => withLinked(v, linked));
  }, []);

  /** Make `date` the comparison day (from the similar-day list). Linked: a custom offset keeps the pair. */
  const pickCompare = useCallback((date: string) => {
    setView((v) =>
      v.line.on ? lookAt(v, date, lastDay(jstToday())) : v.linked ? { ...v, mode: presetOf(v.target, date) ?? "custom", offset: offsetOf(v.target, date) } : named({ ...v, compare: date }),
    );
  }, []);

  /**
   * 今日のページの比較日を選ぶ（12/20 渡辺さん「ここをタップすると比較日が選べるように」）：比べるの画面の対象日ではなく、今日を基に
   * 決める（対象日が今日でない日でも、今日のページの相手がずれない）。決まった比べ方ならその名前、ほかは今日からの間隔（カスタム）。
   * どちらも連動にする（今日のページの相手は今日から決まる）。
   */
  const pickTodayCompare = useCallback((today: string, pick: { date: string } | { mode: CompareMode }) => {
    setView((v) => (todayPick(v, today, pick)));
  }, []);

  const setMode = useCallback((mode: CompareMode) => {
    // 対象日は動かさない（compare.ts の switchMode、決まり 17）。
    setView((v) => (v.line.on ? withLineMode(v, mode, lastDay(jstToday())) : switchMode(v, mode)));
  }, []);

  const set = useCallback(<K extends keyof ViewState>(key: K, value: ViewState[K]) => {
    setView((v) => ({ ...v, [key]: value }));
  }, []);

  const setLineup = useCallback((on: boolean) => setView((v) => withLineup(v, on)), []);
  /** 並べるの連動・個別：個別にすると、いまの並びのまま、対象日だけが動く。 */
  const setLineLinked = useCallback((linked: boolean) => setView((v) => ({ ...v, line: { ...v.line, linked, base: v.target } })), []);
  const dropLine = useCallback(() => setView((v) => dropLook(v, lastDay(jstToday()))), []);

  /** 比較｜1日 (#247). The selected day stays either way (2026-11-24). */
  const setSingle = useCallback((single: boolean) => {
    setView((v) => ({ ...v, single }));
  }, []);

  return { view, today, last, bounds, compareDate, gap, direction, moveTarget, moveCompare, setLinked, setMode, pickCompare, pickTodayCompare, set, setSingle, lineup, setLineup, setLineLinked, dropLine };
}
