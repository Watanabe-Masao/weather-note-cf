// 監視の判断 (2026-11-17): how /api/health (worker/src/health.ts) is judged — what is wrong (異常) and
// what is getting near a limit or kept for nothing (気づいたこと). One place for it, used by both:
//   - the Worker's hourly look in its 5-minute run (worker/src/healthWatch.ts), which tells the
//     administrators when a problem starts and when it is over;
//   - scripts/health-check.mjs (GitHub Actions, health.yml), which writes the report and the issue.
// Each finding has a key that stays the same while the same thing is wrong (its text has times and
// counts in it, which change every hour), so a problem can be told once when it starts and once when
// it is over.
//
// Also here: whether the record (shiromatz) has the month to take next (#250, #262), asked the same
// way by both.
//
// Plain TypeScript with only types to strip, so Node runs it as it is (the script imports this file
// by its name, .ts included). What it imports is named the same way, .ts included — Node does not
// guess the extension, and without it the GitHub Actions check stops before it asks anything
// (11/25, test/health-check-node.test.ts).

import { BUDGET } from "./budgets.ts";
import { SORAMAME_PM_LATE_H, airFeed } from "./airSchedule.ts";

export interface Finding {
  /** Stays the same while the same thing is wrong (e.g. "forecastStale", "cronFailed:notify"). */
  key: string;
  text: string;
}
export interface Judged {
  problems: Finding[];
  notes: Finding[];
  /** 数が読めず、判断できなかった知らせの key（`:` の前まで）。開いている知らせを「直りました」と閉じない（12/31）。 */
  held: string[];
}

/** Whether the record has the month to take next: true / false only when it answered; null, with the reason, when it could not be asked. */
export interface ImportReady {
  lastTaken: string | null;
  next: string | null;
  available: boolean | null;
  reason?: string;
}

interface Stage {
  stage: string;
  failed: number;
  max_ms: number;
}
interface UsagePart {
  error?: string;
}
/** The part of /api/health that is judged (worker/src/health.ts gives all of it). */
export interface HealthView {
  /** 読めなかった欄の置き場所（例 `waste.unparsed`、12/31）。その欄の null は 0 ではなく「分からない」。古い health には無い。 */
  unread?: string[];
  state: {
    forecastLastOk: string | null;
    typhoonLastOk: string | null;
    chartsLastOk?: string | null;
    radarLastOk?: string | null;
    longRangeLastOk?: string | null;
    amedasLastOk?: string | null;
    airLastOk?: string | null;
    airForecastLastOk?: string | null;
    /** モデルごとの気温の予報（worker/src/modelForecasts.ts）：4 つのうち、いちばん古い「最後に取れた時刻」。1つでも一度も取れていなければ null。 */
    modelForecastsLastOk?: string | null;
    /** 予報が外れた理由を調べる材料（worker/src/missMaterials.ts）：種類ごとの、最後にうまくいった時刻。 */
    missLastOk?: { model?: string | null; ensemble?: string | null; wind?: string | null; tanki?: string | null; shukan?: string | null };
    /** ひまわりの雲の画像（worker/src/satelliteArchive.ts）：種類ごとの、そろった最後の時刻のあとで、残すはずなのにまだ無い最初の時刻。遅れていなければ null。 */
    satelliteLateAt?: { ir?: string | null; color?: string | null };
    /** 同じく：1日たっても埋まらない途中の欠け（n 時刻、うち none は気象庁に画像が無い）と、いちばん古い時刻。無ければ欄ごと無い。 */
    satelliteHoles?: { n: number; none: number; from: string };
    soramameLastOk?: string | null;
    /** 週の点検が最後に終わった時刻（worker/src/weeklyAudit.ts）。表が無いときは無い。 */
    weeklyAuditAt?: string | null;
    /** 日ごとの観測の欠け（worker/src/dailyGaps.ts の dailyGapWatch）。どれも新しい月が先。古い health には無い。 */
    /** 毎時の見張り（worker/src/healthWatch.ts）が最後に終わった時刻。まだ一度も終わっていなければ null。古い health には無い。 */
    watchDoneAt?: string | null;
    dailyGaps?: {
      unreadable: { month: string; days: Record<string, number> | null }[];
      missing: { month: string; since: string }[];
      unexplained: { count: number; latest: string | null } | null;
    } | null;
    /** GitHub の控えにまだ置いていない日の数（worker/src/offsite.ts）。鍵が無いときは無い。 */
    offsitePending?: number;
    /** 控えに、R2 に無い・記録とちがうファイルがあった日（最近30日）。 */
    offsiteShort?: { day: string; error: string }[];
    warnings?: {
      lastOk: string | null;
      fetchFailuresLastDay: number | null;
      /** 高知地方気象台の洪水予報なのに末尾の番号が違って保存しなかった電文（dt-8・dt-9）。recent は 7 日以内に初めて見た数。古い health には無い。 */
      unkeptKochi?: { count: number | null; latest: string | null; recent?: number | null };
    };
    /** 欠けの発見（worker/src/completeness.ts）。pending は新しい順。 */
    completeness?: {
      forecast: Record<string, { pending: string[]; pendingCount: number; lostCount: number }>;
      lostLastDay: { source: string; n: number }[];
      /** 空気のデータ（worker/src/airAudit.ts、11/25）。pending は新しい順。 */
      air?: {
        cams: { pending: string[]; pendingCount: number };
        soramame: { pending: string[]; pendingCount: number; newest: string | null; /** PM2.5 の値のある最後の時。古い health には無い。 */ newestPm?: string | null };
        forecast: { expected: number; kept: number };
      } | null;
    } | null;
    openAlerts: { key: string; since: string }[] | null;
    accountErrorsLastDay: { place: string; n: number }[] | null;
    /** 失敗の種類ごとの数（文言は出さない。#292、2026-11-19）。無い health もある。 */
    accountErrorKindsLastDay?: { kind: string; n: number }[] | null;
    forecastImport?: { lastTaken: string | null; next: string | null } | null;
  };
  room: {
    d1Size: { percent: number; bytes?: number } | null;
    d1WritesMonth: { percent: number | null };
    r2: { percentOfFree: number | null; bytes?: number | null };
    cron: { runsLastDay: number | null; stages: Stage[] | null; missing?: number | null; gaps?: { from: string; to: string; n: number }[] | null };
    /** まとめの文の言い回し（AI、β）の今日の使い方（worker/src/summaryText.ts）。 */
    summaryAi?: { near: boolean; today: { neurons: number; cap: number } } | null;
  };
  waste: {
    unparsed: number | null;
    parseFailed: number | null;
    fetchFailuresLastDay: number | null;
  };
  usage?: {
    error?: string;
    workers?: UsagePart & { cpuP99PercentOfRun?: number; requestsPercent?: number; cpuPercentEstimate?: number; requests?: number; cpuP50Us?: number };
    d1?: UsagePart & { rowsWrittenPercent?: number };
    r2?: UsagePart & { bytesPercentOfFree?: number; classAPercentOfFree?: number };
  };
}

const H = 3_600_000;

/** 毎時の見張りが終わらないまま、知らせるまでの長さ（時間）。続けて2回終わらなかったとき。 */
const WATCH_STOPPED_H = 3;
/** 止まると取り戻せなくなる物（手引きの S1）の「最後に取れた時刻」。全部読めなければ、見張りは何も見えていない。 */
const S1_FIELDS = ["state.forecastLastOk", "state.typhoonLastOk", "state.radarLastOk", "state.warnings.lastOk"];

/** 日ごとの観測の月が取れないとき、知らせるまでの長さ（時間）。6時間ごとに試すので、8回ほど続けて失敗したとき。12/22 の本番で取れていない月は 0。 */
const DAILY_MISSING_H = 48;
const DAILY_FIELD: Record<string, string> = { temp: "平均気温", max: "最高気温", min: "最低気温", rain: "降水量", sun: "日照時間" };
/** 「2026-11」→「2026年11月」。 */
const monthName = (m: string) => `${m.slice(0, 4)}年${+m.slice(5)}月`;

/** 日本時間の「11/18 3:05」。 */
const jstClock = (iso: string) => {
  const d = new Date(Date.parse(iso) + 9 * H);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};
/** 定時処理の抜け（health.ts cronGaps）を言葉に：大きい順に3つまで。続いて抜けたか、ばらばらかが分かるように。 */
export function gapText(gaps: { from: string; to: string; n: number }[] | null | undefined): string {
  if (!gaps?.length) return "";
  const big = [...gaps].sort((a, b) => b.n - a.n).slice(0, 3);
  return `抜けた時間：${big.map((g) => (g.n === 1 ? `${jstClock(g.from)}` : `${jstClock(g.from)}〜${jstClock(g.to).split(" ")[1]}（${g.n}回）`)).join("・")}${gaps.length > 3 ? " ほか" : ""}。`;
}

/** 読めなかった欄を、まとまりの名前にする（先に合ったもの）。 */
const UNREAD_NAMES: [RegExp, string][] = [
  [/^room\.cron\./, "定時処理の回数"],
  [/^state\.forecastImport$/, "過去の記録の取り込み"],
  [/^state\.warnings\./, "警報・注意報の電文"],
  [/^state\.\w+LastOk$/, "最後に取れた時刻"],
  [/^state\.accountError/, "アカウントの処理の失敗"],
  [/^state\.satellite/, "ひまわりの雲の画像"],
  [/^state\.weeklyAuditAt$/, "週の点検"],
  [/^state\.dailyGaps$/, "日ごとの観測の欠け"],
  [/^state\.offsite$/, "GitHub の控え"],
  [/^state\.completeness$/, "欠けの発見"],
  [/^state\.(client|csp)/, "端末のエラー"],
  [/^state\.(openAlerts|watch)$/, "開いている警告・前の見張り"],
  [/^state\.kochiLatest$/, "予報の最新の発表"],
  [/^waste\./, "電文の数と大きさ"],
  [/^room\./, "余裕（保存の量・書き込み）"],
  [/^tables\./, "表の行数"],
];
export const unreadNames = (unread: string[]): string[] => [...new Set(unread.map((k) => UNREAD_NAMES.find(([re]) => re.test(k))?.[1] ?? k))];

/** Judges /api/health (null when it could not be read: only the record's note, if any). */
export function judgeHealth(h: HealthView | null, now: number, importReady: ImportReady | null = null): Judged {
  const problems: Finding[] = [];
  const notes: Finding[] = [];
  const held: string[] = [];
  const unread = new Set(h?.unread ?? []);
  /** その欄を読めたか。読めなければ、その欄で決める知らせ（keys）を「判断できない」に入れる。 */
  const canRead = (at: string, ...keys: string[]) => {
    if (!unread.has(at)) return true;
    held.push(...keys);
    return false;
  };
  const problem = (key: string, text: string) => problems.push({ key, text });
  const note = (key: string, text: string) => notes.push({ key, text });
  // 時刻として読めない値は「記録なし」と同じに扱う（NaN はどの線とも比べられず、正常に見えてしまう）。
  const ago = (iso: string | null | undefined) => {
    const t = iso ? Date.parse(iso) : NaN;
    return Number.isNaN(t) ? Infinity : (now - t) / H;
  };
  const hours = (x: number) => (x === Infinity ? "記録なし" : `${x.toFixed(1)}時間前`);

  if (h) {
    const s = h.state,
      room = h.room,
      waste = h.waste;
    // 読めなかった数（12/31 渡辺さん）：0 と見なさず、判断もしない。
    if (unread.size) note("unread", `読めなかった数が ${unread.size}か所あります（${unreadNames([...unread]).join("・")}）。0 や「なし」ではなく「分からない」なので、そこは判断していません。`);
    if (S1_FIELDS.every((f) => unread.has(f))) problem("watchBlind", "予報・台風・雨雲レーダー・警報を最後に取れた時刻が、1つも読めません。取得が動いているかは分かりません。");
    // 見張りの見張り（1/1 の独立レビュー）：毎時の見張りが終わっていなければ、その間の異常は管理者に知らせていない。
    if (canRead("state.watch", "watchStale") && s.watchDoneAt && ago(s.watchDoneAt) > WATCH_STOPPED_H)
      problem("watchStale", `毎時の見張りが最後に終わったのは ${hours(ago(s.watchDoneAt))}（1時間ごとのはず。その間の異常は通知していない）。`);
    // 状態
    if (canRead("state.forecastLastOk", "forecastStale") && ago(s.forecastLastOk) > 0.5) problem("forecastStale", `予報の電文を最後に取れたのは ${hours(ago(s.forecastLastOk))}（5分ごとのはず）。`);
    if (canRead("state.typhoonLastOk", "typhoonStale") && ago(s.typhoonLastOk) > 0.5) problem("typhoonStale", `台風の電文を最後に取れたのは ${hours(ago(s.typhoonLastOk))}。`);
    if (canRead("state.chartsLastOk", "chartsStale") && s.chartsLastOk !== undefined && ago(s.chartsLastOk) > 1) note("chartsStale", `天気図の保存が最後にうまくいったのは ${hours(ago(s.chartsLastOk))}。`);
    // 雨雲レーダー：気象庁の一覧は約3時間分。2時間止まると、取り直せない時刻が出はじめる。
    if (canRead("state.radarLastOk", "radarStale") && s.radarLastOk !== undefined) {
      if (ago(s.radarLastOk) > 2) problem("radarStale", `雨雲レーダーの保存が最後にうまくいったのは ${hours(ago(s.radarLastOk))}（約3時間を過ぎた分は取り直せない）。`);
      else if (ago(s.radarLastOk) > 1) note("radarStale", `雨雲レーダーの保存が最後にうまくいったのは ${hours(ago(s.radarLastOk))}。`);
    }
    // 長い先の予報：30分ごとに読む。配信の長い一覧は7日分なので、半日止まっても取り直せる（注意だけ）。
    if (canRead("state.amedasLastOk", "amedasStale") && s.amedasLastOk !== undefined) {
      // 気象庁は約10日置くので、すぐには失われない。半日で注意、2日で異常（取り直せる残りが減っていく）。
      if (ago(s.amedasLastOk) > 48) problem("amedasStale", `アメダスの観測の保存が最後にうまくいったのは ${hours(ago(s.amedasLastOk))}（約10日を過ぎた分は取り直せない）。`);
      else if (ago(s.amedasLastOk) > 12) note("amedasStale", `アメダスの観測の保存が最後にうまくいったのは ${hours(ago(s.amedasLastOk))}。`);
    }
    // 空気質は 2023-01 からいつでも取り直せるので、止まっても注意だけ（2日）。
    if (canRead("state.airLastOk", "airStale") && s.airLastOk !== undefined && ago(s.airLastOk) > 48) note("airStale", `空気質の保存が最後にうまくいったのは ${hours(ago(s.airLastOk))}（後から取り直せる）。`);
    // 空気質の予測（11/25、airForecast.ts）：1時間ごとに取る。画面の今日と先の日はこの値なので、3時間で注意、1日で異常
    // （予報の履歴は持たないので、止まった間の予測は取り直せない。画面は取得の時刻と「2時間以上たっています」を出す）。
    if (canRead("state.airForecastLastOk", "airForecastStale") && s.airForecastLastOk !== undefined) {
      if (ago(s.airForecastLastOk) > 24) problem("airForecastStale", `空気質の予測（CAMS）を最後に取れたのは ${hours(ago(s.airForecastLastOk))}（1時間ごとのはず、画面の今日と先の日が古いまま）。`);
      else if (ago(s.airForecastLastOk) > 3) note("airForecastStale", `空気質の予測（CAMS）を最後に取れたのは ${hours(ago(s.airForecastLastOk))}（1時間ごとのはず）。`);
    }
    // モデルごとの気温の予報：1日1回（18時から）。取れなかった日の分はその日の判定に使えず、後からも取り直さない。30時間で注意、2日で異常。
    if (canRead("state.modelForecastsLastOk", "modelForecastsStale") && s.modelForecastsLastOk !== undefined) {
      const said = `モデルごとの気温の予報（4つ全部）を最後に取れたのは ${hours(ago(s.modelForecastsLastOk))}（1日1回のはず、取れなかった日の分は取り直せない）。`;
      if (ago(s.modelForecastsLastOk) > 54) problem("modelForecastsStale", said);
      else if (ago(s.modelForecastsLastOk) > 30) note("modelForecastsStale", said);
    }
    // 予報が外れた理由を調べる材料：取りに行く間隔と、消えるまでの長さが種類ごとに違う（上空の風は約48時間、短期の資料は約12時間、週間は1日で次に替わる）。
    canRead("state.missLastOk", "missStale");
    for (const [kind, name, warn, bad] of [
      ["model", "モデルの中身", 30, 54],
      ["ensemble", "アンサンブル", 30, 54],
      ["wind", "高知の上空の風", 30, 47],
      ["tanki", "短期予報解説資料", 6, 12],
      ["shukan", "週間天気予報解説資料", 6, 24],
    ] as const) {
      const at = s.missLastOk?.[kind];
      if (at === undefined || ago(at) <= warn) continue;
      const said = `外れた理由を調べる材料「${name}」を最後に取れたのは ${hours(ago(at))}（過ぎた分は取り直せない）。`;
      if (ago(at) > bad) problem(`missStale:${kind}`, said);
      else note(`missStale:${kind}`, said);
    }
    // ひまわりの雲の画像：ふだんは撮影から10〜20分で残る。画像は気象庁に4日ほど残るので、3時間で注意、1日で異常（取り直せる残りが減っていく）。
    canRead("state.satelliteLateAt", "satelliteStale");
    for (const [product, name] of [
      ["ir", "赤外"],
      ["color", "色つき"],
    ] as const) {
      const at = s.satelliteLateAt?.[product];
      if (!at || ago(at) <= 3) continue;
      const said = `ひまわりの雲の画像（${name}）が、${hours(ago(at))}の撮影の分から残っていません（4日ほどを過ぎた分は取り直せない）。`;
      if (ago(at) > 24) problem(`satelliteStale:${product}`, said);
      else note(`satelliteStale:${product}`, said);
    }
    // 途中の時刻の欠け：1日で注意、3日で異常（あと1日ほどで取り直せなくなる）。気象庁に画像が無い（404）だけなら、直す物が無いので注意まで。
    canRead("state.satelliteHoles", "satelliteHole");
    const hole = s.satelliteHoles;
    if (hole) {
      const said = `ひまわりの雲の画像に、1日たっても埋まらない時刻が ${hole.n}（${hours(ago(hole.from))}の撮影の分から）${hole.none ? `、うち気象庁に画像が無いのは ${hole.none}` : ""}（4日ほどを過ぎた分は取り直せない）。`;
      if (ago(hole.from) > 72 && hole.none < hole.n) problem("satelliteHole", said);
      else note("satelliteHole", said);
    }
    // 大気汚染の実測は1年さかのぼって取れる：2日で注意、2週間で異常（取り直せる残りが減っていく）。
    if (canRead("state.soramameLastOk", "soramameStale") && s.soramameLastOk !== undefined) {
      if (ago(s.soramameLastOk) > 14 * 24) problem("soramameStale", `大気汚染の実測（そらまめくん）の保存が最後にうまくいったのは ${hours(ago(s.soramameLastOk))}（1年を過ぎた分は取り直せない）。`);
      else if (ago(s.soramameLastOk) > 48) note("soramameStale", `大気汚染の実測（そらまめくん）の保存が最後にうまくいったのは ${hours(ago(s.soramameLastOk))}。`);
    }
    // 週の点検（#370）：7日ごと。8日を過ぎたら注意（点検が止まっても、データそのものは失われない）。
    if (s.weeklyAuditAt !== undefined && ago(s.weeklyAuditAt) > 8 * 24) note("weeklyAuditStale", `週の点検が最後に終わったのは ${s.weeklyAuditAt ? `${(ago(s.weeklyAuditAt) / 24).toFixed(1)}日前` : "記録なし"}（7日ごとのはず）。`);
    // 日ごとの観測の欠け（12/22、提案書「日ごとの観測の欠けを確かめる見張り」段3）。読めない＝気象庁の表の見出しか書き方が
    // 変わった合図で、直すまで新しい月も読めないので異常。取れていない・原因が不明は、ほかの日の値に響かないので注意。
    canRead("state.dailyGaps", "dailyUnreadable");
    const dg = s.dailyGaps;
    if (dg) {
      const u = dg.unreadable[0];
      if (u) {
        const what = u.days ? Object.entries(u.days).map(([f, n]) => `${DAILY_FIELD[f] ?? f} ${n}日`).join("・") : "表ごと";
        problem("dailyUnreadable", `日ごとの観測で、気象庁の表を読めない月が ${dg.unreadable.length}か月（いちばん新しい ${monthName(u.month)}：${what}）。見出しか書き方が変わった見込み。`);
      }
      const gone = dg.missing.filter((x) => ago(x.since) > DAILY_MISSING_H);
      if (gone.length) note("dailyMissing", `日ごとの観測で、2日より長く取れていない月が ${gone.length}か月（いちばん新しい ${monthName(gone[0].month)}）。`);
      if (dg.unexplained?.count) note("dailyUnexplained", `日ごとの観測で、値が無い原因の分からない欠けが ${dg.unexplained.count}件${dg.unexplained.latest ? `（いちばん新しい ${dg.unexplained.latest.split("-").map(Number).join("/")}）` : ""}。`);
    }
    // 原本の控え（#370）：5分ごとに1日ずつ置くので、ふだんは0日。3日より多くたまったら注意（原本は R2 に残っている）。
    if (s.offsitePending !== undefined && s.offsitePending > 3) note("offsiteBehind", `GitHub の控えが ${s.offsitePending}日分たまっています（原本は R2 にあり、失われてはいない）。`);
    if (s.offsiteShort?.length) note("offsiteShort", `GitHub の控えに、そろわないファイルのある日が ${s.offsiteShort.length}日（${s.offsiteShort[0].day}：${s.offsiteShort[0].error}）。`);
    if (canRead("state.longRangeLastOk", "longRangeStale") && s.longRangeLastOk !== undefined && ago(s.longRangeLastOk) > 12) note("longRangeStale", `長い先の予報の電文の保存が最後にうまくいったのは ${hours(ago(s.longRangeLastOk))}。`);
    // 警報・注意報 (2026-11-18 渡辺さん OK)：配信の長い一覧は7日分。7日止まると取り戻せない（一覧から外れた電文は名前が
    // 分からず取りに行けない、#267）。1日で注意、3日で異常（まだ4日分は取り戻せるうちに気づく）。まだ一度も読んで
    // いない（記録が無い）ときは判断しない。
    const w = s.warnings;
    if (canRead("state.warnings.lastOk", "warningStale") && w && (w.lastOk || (w.fetchFailuresLastDay ?? 0) > 0)) {
      const a = ago(w.lastOk);
      if (a > 72) problem("warningStale", `警報・注意報の電文の保存が最後にうまくいったのは ${hours(a)}（7日を過ぎた分は取り戻せない）。`);
      else if (a > 24) note("warningStale", `警報・注意報の電文の保存が最後にうまくいったのは ${hours(a)}。`);
    }
    // 保存しなかった高知の洪水予報（dt-9、12/15 渡辺さん）：末尾の番号 390000 は推した番号（dt-5）。外れると黙って
    // 保存されない。長い一覧は 7 日なので、7 日以内に初めて見たものがあれば異常（まだ取り戻せるうちに直す）。
    // 7 日を過ぎたものだけになれば終わる（表は 400 日残るので count では判定しない）。recent が無い古い形は判定しない。
    const unkept = w?.unkeptKochi;
    if (canRead("state.warnings.unkeptKochi", "warningUnkept") && unkept && (unkept.recent ?? 0) > 0)
      problem("warningUnkept", `高知の洪水予報 ${unkept.recent}通を保存していません（いちばん新しい ${unkept.latest ?? "不明"}）。7日のうちに WARNING_OFFICES を直さないと取り戻せません。`);
    // 欠けの発見（#299）：最新が届いても、間の定時の発表が抜けていれば欠け。取り戻せるのは長い一覧の7日まで。
    // まだ取り戻せる欠けが5日を過ぎたら異常（残り2日）、3時間を過ぎたら注意（次の回で取り戻せていない）。
    // 取り戻せない欠けが24時間で新しく出たら注意（記録して説明する、R-11）。
    canRead("state.completeness", "forecastGap", "soramameLate", "soramamePmLate");
    const c = s.completeness;
    if (c) {
      const pend = Object.entries(c.forecast).flatMap(([k, a]) => a.pending.map((t) => ({ k, t })));
      const oldest = pend.reduce<{ k: string; t: string } | null>((a, b) => (a == null || b.t < a.t ? b : a), null);
      const NAME: Record<string, string> = { VPFD51: "府県天気予報", VPFW50: "府県週間天気予報" };
      const say = (p: { k: string; t: string }) => `${NAME[p.k] ?? p.k}の ${jstClock(p.t)} の発表`;
      if (oldest && ago(oldest.t) > 5 * 24) problem("forecastGap", `予報の電文の欠け：${say(oldest)}など ${pend.length}回が保存されていません（7日を過ぎると取り戻せない）。`);
      else if (oldest && ago(oldest.t) > 3) note("forecastGap", `予報の電文の欠け：${say(oldest)}など ${pend.length}回が保存されていません（まだ取り戻せる）。`);
      // 空気のデータ（11/25、提供スケジュールは shared/airSchedule.ts）：遅れ・欠け・予測のそろい。
      const a = c.air;
      if (a) {
        const sora = airFeed("soramame");
        if (a.soramame.newest) {
          const late = ago(a.soramame.newest);
          if (sora.stopH != null && late > sora.stopH) problem("soramameLate", `大気汚染の実測（そらまめくん）の最新は ${jstClock(a.soramame.newest)}（ふだん約1時間遅れ。${sora.stopH}時間を過ぎた）。`);
          else if (late > sora.lateH) note("soramameLate", `大気汚染の実測（そらまめくん）の最新は ${jstClock(a.soramame.newest)}（ふだん約1時間遅れ）。`);
        }
        // PM2.5 だけの止まり（12/25）：全体が異常のときは、上の1つで足りる（同じ止まりを2つに言わない）。
        const pm = a.soramame.newestPm;
        if (pm && a.soramame.newest && pm !== a.soramame.newest && !(sora.stopH != null && ago(a.soramame.newest) > sora.stopH)) {
          const say = `大気汚染の実測（そらまめくん）で、PM2.5 だけ ${jstClock(pm)} のあとの値がありません（ほかの項目は ${jstClock(a.soramame.newest)} まで）。`;
          if (sora.stopH != null && ago(pm) > sora.stopH) problem("soramamePmLate", say);
          else if (ago(pm) > SORAMAME_PM_LATE_H) note("soramamePmLate", say);
        }
        const gaps = [
          a.cams.pendingCount ? `CAMS の終わった日 ${a.cams.pendingCount}時間（${jstClock(a.cams.pending[0])} など。いつでも取り直せる）` : "",
          a.soramame.pendingCount ? `そらまめくん ${a.soramame.pendingCount}時間（${jstClock(a.soramame.pending[0])} など。1年までは取り直せる）` : "",
        ].filter(Boolean);
        if (gaps.length) note("airGap", `空気のデータの欠け：${gaps.join("・")}。`);
        if (a.forecast.expected && a.forecast.kept < a.forecast.expected * 0.75) note("airForecastShort", `空気質の予測が、今日から4日先までの ${a.forecast.expected}時間のうち ${a.forecast.kept}時間しかありません。`);
      }
      const lost = c.lostLastDay.reduce((n, l) => n + l.n, 0);
      if (lost) note("dataLost", `取り戻せない欠けが24時間で ${lost} 件（${c.lostLastDay.map((l) => `${l.source} ${l.n}`).join("・")}）。`);
    }
    canRead("state.openAlerts", "alert");
    for (const a of s.openAlerts ?? []) problem(`alert:${a.key}`, `アプリの警告が開いたまま：${a.key}（${a.since} から）。`);
    canRead("state.accountErrorsLastDay", "accountErrors");
    const accountErrors = s.accountErrorsLastDay ?? [];
    const errs = accountErrors.reduce((n, e) => n + e.n, 0);
    const kinds = s.accountErrorKindsLastDay?.length ? `。種類：${s.accountErrorKindsLastDay.map((k) => `${failureKindName(k.kind)} ${k.n}`).join("・")}` : "";
    if (errs >= 3) problem("accountErrors", `アカウントの処理の失敗が24時間で ${errs} 回（${accountErrors.map((e) => `${e.place} ${e.n}`).join("・")}）${kinds}。`);
    else if (errs) note("accountErrors", `アカウントの処理の失敗が24時間で ${errs} 回。`);
    canRead("room.cron.stages", "cronFailed", "cronSlow");
    const stages = room.cron.stages ?? [];
    for (const st of stages) if (st.failed >= 3) problem(`cronFailed:${st.stage}`, `定時処理「${st.stage}」が24時間で ${st.failed} 回失敗。`);
    if (room.cron.runsLastDay != null && room.cron.runsLastDay < 250) note("cronRuns", `定時処理の記録が、決まった24時間（288回）のうち ${room.cron.runsLastDay} 回。${gapText(room.cron.gaps)}`);
    // 余裕
    if (room.d1Size && room.d1Size.percent >= 50) note("d1Size", `データベースの大きさが上限の ${room.d1Size.percent}%。`);
    const writes = room.d1WritesMonth.percent;
    if (writes != null && writes >= 50) note("d1Writes", `データベースの書き込み（月の見込み）が込みの量の ${writes}%。`);
    if (room.r2.percentOfFree != null && room.r2.percentOfFree >= 70) note("r2", `R2 が無料枠の ${room.r2.percentOfFree}%。`);
    // 自前の上限（WPE 1-0・A03、shared/budgets.ts）：Cloudflare の上限よりずっと手前の、作りを見直す合図。
    const mb = (b: number) => `${Math.round(b / 1e6)}MB`;
    if (room.d1Size?.bytes != null && room.d1Size.bytes >= BUDGET.d1Bytes) note("budget:d1Size", `データベースの大きさ ${mb(room.d1Size.bytes)} が自前の上限 ${mb(BUDGET.d1Bytes)} を越えた（作りを見直す合図）。`);
    if (writes != null && writes >= BUDGET.d1WritesPercent) note("budget:d1Writes", `データベースの書き込み（月の見込み）${writes}% が自前の上限 ${BUDGET.d1WritesPercent}% を越えた（作りを見直す合図）。`);
    if (room.r2.bytes != null && room.r2.bytes >= BUDGET.r2Bytes) note("budget:r2", `R2 の保存 ${mb(room.r2.bytes)} が自前の上限 ${mb(BUDGET.r2Bytes)} を越えた（作りを見直す合図）。`);
    const uw = h.usage?.workers;
    if (typeof uw?.requests === "number" && uw.requests >= BUDGET.requestsMonth) note("budget:requests", `今月の呼び出し ${uw.requests} 回が自前の上限 ${BUDGET.requestsMonth} 回を越えた（作りを見直す合図）。`);
    if (typeof uw?.cpuP50Us === "number" && uw.cpuP50Us / 1000 >= BUDGET.cpuP50Ms) note("budget:cpu", `1回の計算時間の代表値（中央値）${Math.round(uw.cpuP50Us / 1000)}ms が自前の上限 ${BUDGET.cpuP50Ms}ms を越えた（作りを見直す合図）。`);
    // まとめの文の言い回し（AI、β）：1日の自前の上限の8割。達したら、その日はルールの文だけ（画面は止まらない）。
    if (room.summaryAi?.near) note("summaryAi", `まとめの文の言い回し（AI）が、今日の上限 ${room.summaryAi.today.cap} ニューロンのうち ${room.summaryAi.today.neurons} を使用。`);
    for (const st of stages) if (st.max_ms >= 60_000) note(`cronSlow:${st.stage}`, `定時処理「${st.stage}」が長い（最長 ${Math.round(st.max_ms / 1000)}秒、待ち時間を含む）。`);
    const cpu = h.usage?.workers?.cpuP99PercentOfRun;
    if (typeof cpu === "number" && cpu >= 30) note("cpuP99", `計算時間の長い回（99%）が1回の上限の ${cpu}%。`);
    // 実際の使用量（Cloudflare の集計）
    const u = h.usage ?? {};
    if (u.error) note("usage", `実際の使用量が読めません（${u.error}）。`);
    for (const [name, part] of Object.entries({ Workers: u.workers, D1: u.d1, R2: u.r2 }))
      if (part && part.error) note(`usage:${name}`, `実際の使用量（${name}）が読めません：${part.error}`);
    const high: [string, string, number | undefined][] = [
      ["requests", "リクエスト", u.workers?.requestsPercent],
      ["cpu", "計算時間（目安）", u.workers?.cpuPercentEstimate],
      ["d1RowsWritten", "データベースの書き込み", u.d1?.rowsWrittenPercent],
      ["r2Bytes", "R2 の保存", u.r2?.bytesPercentOfFree],
      ["r2ClassA", "R2 の書き込み", u.r2?.classAPercentOfFree],
    ];
    for (const [key, name, p] of high) if (typeof p === "number" && p >= 50) note(`month:${key}`, `今月の${name}が込みの量（無料枠）の ${p}%。`);
    // 無駄
    if (canRead("waste.unparsed", "unparsed") && (waste.unparsed ?? 0) > 50) problem("unparsed", `読めていない電文が ${waste.unparsed} 通たまっています。`);
    if ((waste.parseFailed ?? 0) > 0) note("parseFailed", `読めなかった電文が ${waste.parseFailed} 通（解析器の見直しが要るかも）。`);
    if ((waste.fetchFailuresLastDay ?? 0) > 12) note("fetchFailures", `予報の取得の失敗が24時間で ${waste.fetchFailuresLastDay} 回。`);
  }

  // 過去の記録の取り込み: not a problem; a note only when the record could not be asked.
  if (importReady?.next && importReady.available === null) note("importUnknown", `記録に ${importReady.next} があるか確かめられませんでした（${importReady.reason}）。`);

  return { problems, notes, held };
}

export const RECORD_REPO = "shiromatz/Japan-Meteorological-Agency-Weather-Forecast";
/** The month's zip on the record's main (raw, as the app takes it: forecast/forecast_YYYYMM.zip). */
export const recordZipUrl = (month: string) => `https://raw.githubusercontent.com/${RECORD_REPO}/refs/heads/main/forecast/forecast_${month.replace("-", "")}.zip`;
export const importTitle = (month: string) => `取り込める月があります：${month}`;

type Head = (url: string, init: RequestInit) => Promise<{ ok: boolean; status: number }>;

/**
 * Whether the record has the month to take next (one HEAD). `available` is true or false only when the
 * record answered (404 is false); null, with the reason, when it could not be asked.
 */
export async function checkImport(
  position: { lastTaken: string | null; next: string | null } | null | undefined,
  get: Head = fetch,
  userAgent = "weather-note health",
): Promise<ImportReady> {
  const lastTaken = position?.lastTaken ?? null;
  const next = position?.next ?? null;
  if (!next) return { lastTaken, next, available: null };
  try {
    const r = await get(recordZipUrl(next), { method: "HEAD", signal: AbortSignal.timeout(20_000), headers: { "User-Agent": userAgent } });
    if (r.status === 404) return { lastTaken, next, available: false };
    if (r.ok) return { lastTaken, next, available: true };
    return { lastTaken, next, available: null, reason: `HTTP ${r.status}` };
  } catch (e) {
    return { lastTaken, next, available: null, reason: (e as Error).message };
  }
}

/**
 * アカウントの処理の失敗の種類（#292、2026-11-19）：公開の health には文言を出さず、種類ごとの数だけを出す。
 * 毎朝の見張りが、ログを探さずに原因の見当をつけられるように。
 * 場所と原因を分ける（2026-11-19 の独立レビュー）：表の作成の中で起きた失敗は「schema:原因」（例 schema:d1 ＝
 * 表の作成の中でデータベースが失敗）。原因は包まれた中の文言から見る。上から順に当てはめる。
 */
export const FAILURE_KINDS = [
  ["promise", /created by a request that has since ended|cross_request_promise/i],
  ["timeout", /timed? ?out|TimeoutError/i],
  ["aborted", /AbortError|aborted/i],
  ["network", /network connection|connection (was )?reset|fetch failed/i],
  ["d1", /D1_|SQLITE_/],
] as const;
export const FAILURE_KIND_NAME: Record<string, string> = {
  promise: "要求をまたいだ待ち",
  timeout: "時間切れ",
  aborted: "中断",
  network: "接続の切れ",
  d1: "データベース",
  other: "その他",
};
/** 種類の名前（表の作成の中なら「表の作成（原因）」）。 */
export const failureKindName = (k: string) => (k.startsWith("schema:") ? `表の作成（${FAILURE_KIND_NAME[k.slice(7)] ?? k.slice(7)}）` : (FAILURE_KIND_NAME[k] ?? k));
export function failureKind(message: string): string {
  const schema = /^\w*Error: schema:/.test(message);
  // ensureSchema は「schema: <文> — <元の失敗>」と包む。原因は包まれた中で見る。
  const at = message.indexOf(" — ");
  const inner = schema && at >= 0 ? message.slice(at + 3) : message;
  let cause = "other";
  for (const [k, re] of FAILURE_KINDS)
    if (re.test(inner)) {
      cause = k;
      break;
    }
  return schema ? `schema:${cause}` : cause;
}
