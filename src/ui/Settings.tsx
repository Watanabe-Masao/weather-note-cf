// Settings, in three groups that match how the app is used: 地点 (where), 肌感の基準 (how a
// temperature feels: the five levels drawn as the same coloured band as the 肌感 bar), 表示 (日なた /
// 日かげ). Saved data (spec chapter 1), refresh and clear sit folded at the end.

import { AdminPage } from "../account/AdminPage";
import { type ThemeChoice, useThemeChoice } from "../design/theme";
import { ModalSheet, useSheetClose } from "./ModalSheet";
import { EventPreviewSheet } from "./EventPreviewSheet";
import { SunTestBoard } from "./SunTestBoard";
import { HistoryCompareBoard } from "./HistoryCompareBoard";
import { ShortHistoryBoard } from "./ShortHistoryBoard";
import { LearnedCompareBoard } from "./LearnedCompareBoard";
import { jstToday } from "../../shared/dates";
import { AccountSection } from "../account/AccountSection";
import { useAccount } from "../account/account";
import { centreUnknown, LEARNING_LABELS } from "../beta/comfort";
import { useContext, useEffect, useRef, useState } from "react";

/** A number field that commits when editing ends (blur or Enter), so half-typed values never apply. */
function NumberField({ value, onCommit, label, ...rest }: { value: number; onCommit: (v: number) => void; label: string; min?: number; max?: number }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const v = Number(draft);
    if (draft.trim() !== "" && Number.isFinite(v)) onCommit(v);
    // Show the saved value again; if the edit was accepted, the new value replaces it on the next render.
    setDraft(String(value));
  };
  return (
    <input
      type="number"
      inputMode="decimal"
      aria-label={label}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      {...rest}
    />
  );
}
import { LEVELS, type Scale, SCALES, SURROUNDINGS } from "../../shared/feel";
import type { Station } from "../../shared/types";
import { type SavedFeel, SUNSHINE_PRESETS } from "../feelSettings";
import type { StorageReport, WeatherStore } from "../data/store";
import { LEVEL_COLORS } from "./FeelBar";
import { Button, DangerButton, Glyph, Help, Segmented } from "./kit";
import { BetaContext } from "../beta/settings";
import { setSummaryAiPref, useSummaryAiPref, useSummaryAiServer } from "../data/summaryAi";
import { halfLifeDays, updateRate } from "../beta/adaptation";
import { BasisSheet } from "../beta/BasisSheet";
import { toCsv } from "../beta/reports";
import { reports, useReports } from "../beta/useReports";
import { inputQuality } from "../beta/quality";

const time = (t: number | null) => (t ? new Date(t).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }) : "—");
const PERSISTED = { granted: "許可", denied: "不許可", unsupported: "未対応" } as const;

interface Props {
  store: WeatherStore | null;
  station: string;
  onStation: (id: string) => void;
  feel: { saved: SavedFeel; update: (patch: Partial<SavedFeel>) => void; reset: () => void };
  /** 日なた (true) or 日かげ (false): the shared display setting. */
  sun: boolean;
  onSun: (sun: boolean) => void;
  onClose: () => void;
}

const BAND_LO = -5;
const BAND_HI = 40;
const STEP = 0.5;
const GAP = 0.5; // neighbouring boundaries stay at least this far apart

/** Move boundary `i` to `v`, kept between its neighbours and on the 0.5℃ grid. */
export function moveThreshold(t: SavedFeel["thresholds"], i: number, v: number): SavedFeel["thresholds"] {
  const lo = i > 0 ? t[i - 1] + GAP : BAND_LO;
  const hi = i < t.length - 1 ? t[i + 1] - GAP : BAND_HI;
  const next = [...t] as SavedFeel["thresholds"];
  next[i] = Math.min(hi, Math.max(lo, Math.round(v / STEP) * STEP));
  return next;
}

/**
 * The seven levels as one coloured band (the same colours as the 肌感 bar), with the six boundaries
 * as handles: drag one along the band, or use − ＋ under it. What is set is what the bar will show.
 */
function LevelBand({ thresholds, onChange }: { thresholds: SavedFeel["thresholds"]; onChange: (t: SavedFeel["thresholds"]) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);
  const pct = (v: number) => ((v - BAND_LO) / (BAND_HI - BAND_LO)) * 100;
  const valueAt = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    return BAND_LO + ((clientX - r.left) / r.width) * (BAND_HI - BAND_LO);
  };
  const edges = [BAND_LO, ...thresholds, BAND_HI];
  return (
    <div className="level-set">
      <div
        ref={ref}
        className="level-band"
        onPointerDown={(e) => {
          const v = valueAt(e.clientX);
          // The nearest boundary follows the finger.
          let best = 0;
          thresholds.forEach((t, i) => Math.abs(t - v) < Math.abs(thresholds[best] - v) && (best = i));
          drag.current = best;
          e.currentTarget.setPointerCapture(e.pointerId);
          onChange(moveThreshold(thresholds, best, v));
        }}
        onPointerMove={(e) => drag.current != null && onChange(moveThreshold(thresholds, drag.current, valueAt(e.clientX)))}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        {LEVELS.map((name, i) => (
          <span
            key={name}
            className="level-seg"
            style={{ left: `${pct(edges[i])}%`, width: `${pct(edges[i + 1]) - pct(edges[i])}%`, background: LEVEL_COLORS[i] }}
          >
            {/* Names only where they fit; the steppers below name every boundary. */}
            {pct(edges[i + 1]) - pct(edges[i]) >= 22 && <span>{name}</span>}
          </span>
        ))}
        {thresholds.map((t, i) => (
          <span key={i} className="level-handle" style={{ left: `${pct(t)}%` }} aria-hidden>
            <b>{t % 1 ? t.toFixed(1) : t}</b>
          </span>
        ))}
      </div>
      <div className="level-scale" aria-hidden>
        {[BAND_LO, 5, 15, 25, 35].map((v) => (
          <span key={v} style={{ left: `${pct(v)}%` }}>
            {v}
          </span>
        ))}
      </div>
      <div className="level-steppers">
        {thresholds.map((t, i) => (
          <div key={i} className="level-stepper" role="group" aria-label={`${LEVELS[i]}と${LEVELS[i + 1]}の境目`}>
            <small>
              <i style={{ background: LEVEL_COLORS[i] }} />
              {LEVELS[i]}｜{LEVELS[i + 1]}
              <i style={{ background: LEVEL_COLORS[i + 1] }} />
            </small>
            <div>
              <button onClick={() => onChange(moveThreshold(thresholds, i, t - STEP))} aria-label={`${LEVELS[i]}と${LEVELS[i + 1]}の境目を0.5度下げる`}>
                <Glyph name="minus" size="12px" />
              </button>
              <output aria-live="polite">{t.toFixed(1)}</output>
              <button onClick={() => onChange(moveThreshold(thresholds, i, t + STEP))} aria-label={`${LEVELS[i]}と${LEVELS[i + 1]}の境目を0.5度上げる`}>
                <Glyph name="plus" size="12px" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * まとめの文の言い回し（AI、β、2026-11-29）：ログインした人だけ。最初は「ルール」。
 * 中身（数字・向き・比べる相手）は決まりで作った文のまま。AI が整えるのは言い回しだけで、検査を通った文だけが出る。
 * サーバーでモデルが決まっていないあいだは選べない（決めるのは管理者の見比べのあと）。
 */
function SummaryAiSetting() {
  const on = useSummaryAiPref();
  const server = useSummaryAiServer();
  const ready = !!server?.enabled;
  return (
    <section className="set-group" aria-labelledby="set-summary-ai">
      <h3 id="set-summary-ai">
        まとめの文の言い回し <span className="beta-tag">β</span>
      </h3>
      <Help lead text="1日のまとめと比較日のまとめの文を、AI が自然な言い回しに整えます。数字や中身は、決まりで作った元の文のままです（AI の文は1文ずつ確かめ、数字・向き・比べる相手が変わっていた文は使いません）。文の下の「元の文を見る」で、いつでも元の文に戻せます。台風の日は整えません。" />
      <div className="set-row">
        <Segmented
          label="まとめの文の言い回し"
          value={on && ready ? "ai" : "rule"}
          onChange={(v) => ready && setSummaryAiPref(v === "ai")}
          options={[
            { id: "rule", label: "ルール" },
            { id: "ai", label: "AI（β）" },
          ]}
        />
      </div>
      {!ready && <p className="set-note">{server ? "まだ選べません（使うモデルを決めている途中です）。" : "確かめています…"}</p>}
      {ready && server?.model && <p className="set-note">モデル：{server.model.replace(/^@cf\//, "")}（Cloudflare Workers AI）。送るのは、まとめの文の元になった数字だけです。</p>}
    </section>
  );
}

/** β②: the reported feelings on this device — how many, a CSV for analysis, and wiping them. */
function ReportData() {
  const list = useReports();
  const download = async () => {
    const csv = toCsv(await reports.all());
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `weather-note-reports-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="set-row">
      <span className="set-label">
        感じ方の記録
        <small className="set-help">
          {list == null ? "…" : `${list.length}件`}
          {list?.[0] ? `（最後 ${new Date(list[0].at).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}）` : ""}
          。［保存データを消去］では消えません。［記録を消す］はこの端末からだけ消し、サーバーには残ります。
        </small>
      </span>
      <div className="actions tight">
        <button onClick={() => void download()} disabled={!list?.length}>
          CSVを書き出す
        </button>
        <DangerButton label="この端末から消す" armedLabel="もう一度で消えます" disabled={!list?.length} onConfirm={() => void reports.wipe()} />
      </div>
    </div>
  );
}

/** Spec 4.8: the boundaries between the five levels, surroundings and sunshine. */
function FeelSection({ feel }: { feel: Props["feel"] }) {
  const { saved, update, reset } = feel;
  return (
    <section className="set-group" aria-labelledby="set-feel">
      <h3 id="set-feel">肌感の基準</h3>
      <Help lead text="肌感（日なた・日かげ）が、どの段階に入るかの境目です。帯の境目を指で動かすか、− ＋ で0.5ずつ変えられます。ここで決めるのは、過去30日の平均気温が 15℃ のときの境目です。実際の境目は季節で動きます（平均気温 1℃ につき 0.7。夏は上へ、冬は下へ）。涼しい〜暖かいが「ちょうどよい範囲」です。β の出発点もこれにそろえています。" />
      <LevelBand thresholds={saved.thresholds} onChange={(thresholds) => update({ thresholds })} />
      <div className="set-row">
        <span className="set-label">周りの様子</span>
        <Segmented
          label="周りの様子（風の弱まり方・夜空の明るさ）"
          value={String(saved.alpha)}
          options={SURROUNDINGS.map((s) => ({ id: String(s.alpha), label: s.label }))}
          onChange={(v) => update({ alpha: Number(v) })}
        />
        <Help text="建物が多いほど風が弱まり、暖かく感じる計算になります。夜の空の見かけの明るさ（街の明かりで明るくなる空）にも使います。" />
      </div>
      <div className="set-row">
        <span className="set-label">日差しの強さ</span>
        <Segmented
          label="日なたの日差しの強さ"
          value={String(saved.absorb)}
          options={SUNSHINE_PRESETS.map((p) => ({ id: String(p.absorb), label: p.label }))}
          onChange={(v) => update({ absorb: Number(v) })}
        />
        <small className="set-help">肌感（日なた）で、日差しをどれだけ足すか。</small>
      </div>
      <Button block onClick={reset}>
        肌感の基準を初期値に戻す
      </Button>
    </section>
  );
}

/** イベントの見出しの確かめ（docs/event-banner.md 5章）：管理者だけ。見出しの帯の一覧と、この日として見出しを表示。 */
export function EventPreviewSection({ store }: { store: WeatherStore | null }) {
  const { me } = useAccount();
  const [open, setOpen] = useState(false);
  if (me?.role !== "admin") return null;
  return (
    <section className="set-group" aria-labelledby="set-event">
      <h3 id="set-event">イベントの見出し（確認用）</h3>
      <Help lead text="満月・日食・月食の日の見出しの帯を、その日を待たずに確かめます。管理者にだけ表示されます。" />
      <Button size="sm" className="start" onClick={() => setOpen(true)}>
        帯の一覧と、この日として表示
      </Button>
      {open && <EventPreviewSheet store={store} onClose={() => setOpen(false)} />}
    </section>
  );
}

/**
 * 研究用（テスト）: the boards for looking into the models (#189, #207) — for the administrator only.
 * They change nothing in the app; other people's settings do not show them.
 */
export function ResearchSection({ store, station }: { store: WeatherStore | null; station: string }) {
  const { me } = useAccount();
  const [open, setOpen] = useState<null | "sun" | "history" | "short" | "learned">(null);
  if (me?.role !== "admin") return null;
  const close = () => setOpen(null);
  return (
    <section className="set-group" aria-labelledby="set-research">
      <h3 id="set-research">研究用（テスト）</h3>
      <Help lead text="モデルを確かめるための比べ板です。管理者にだけ表示されます。アプリの表示とモデルは変えません。" />
      <div className="actions tight">
        <button onClick={() => setOpen("sun")}>肌感の計算を比べる</button>
        <button onClick={() => setOpen("history")}>長期の気温履歴を比べる</button>
        <button onClick={() => setOpen("short")}>短期の履歴と答え</button>
        <button onClick={() => setOpen("learned")}>学習あり版を比べる</button>
      </div>
      {open === "sun" && <SunTestBoard store={store} station={station} today={jstToday()} onClose={close} />}
      {open === "history" && <HistoryCompareBoard store={store} station={station} today={jstToday()} onClose={close} />}
      {open === "short" && <ShortHistoryBoard store={store} station={station} today={jstToday()} onClose={close} />}
      {open === "learned" && <LearnedCompareBoard store={store} station={station} onClose={close} />}
    </section>
  );
}

function SettingsBody({ store, station, onStation, feel, sun, onSun, onClose: _done }: Props) {
  const beta = useContext(BetaContext);
  const reportsList = useReports();
  const [basis, setBasis] = useState(false);
  void _done;
  const onClose = useSheetClose();
  const [stations, setStations] = useState<Station[]>([]);
  const [report, setReport] = useState<StorageReport | null>(null);

  useEffect(() => {
    fetch("/api/stations")
      .then((r) => r.json())
      .then(setStations, () => {});
  }, []);
  useEffect(() => {
    if (!store) return;
    const update = () => void store.report().then(setReport);
    update();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = store.subscribe(() => {
      timer ??= setTimeout(() => {
        timer = null;
        update();
      }, 1_000);
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, [store]);

  const height = feel.saved.heights[station] ?? 10;
  const current = stations.find((s) => s.blockNo === station);
  return (
    <>
      <section className="set-group" aria-labelledby="set-station">
        <h3 id="set-station">地点</h3>
        <label className="set-row">
          <span className="set-label">観測地点</span>
          <select value={station} onChange={(e) => onStation(e.target.value)}>
            {stations.map((s) => (
              <option key={s.blockNo} value={s.blockNo}>
                {s.prefecture} / {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="set-row inline">
          <span className="set-label">
            風速計の高さ
            <small className="set-help">{current ? `${current.name}の観測所。` : ""}気象庁の地点情報に載っています。分からなければ10m。</small>
          </span>
          <span className="set-number">
            <NumberField
              value={height}
              label="風速計の高さ（m）"
              min={2}
              max={200}
              onCommit={(v) => feel.update({ heights: { ...feel.saved.heights, [station]: v } })}
            />
            m
          </span>
        </label>
      </section>

      <FeelSection feel={feel} />

      <section className="set-group" aria-labelledby="set-view">
        <h3 id="set-view">表示</h3>
        <ThemeRow />
        <div className="set-row">
          <span className="set-label">肌感の温度</span>
          <Segmented
            label="肌感の温度"
            value={sun ? "sun" : "shade"}
            options={[
              { id: "sun", label: "肌感（日なた）" },
              { id: "shade", label: "肌感（日かげ）" },
            ]}
            onChange={(v) => onSun(v === "sun")}
          />
          <Help text="表・グラフ・時間帯の肌感に共通です。グラフのチップからも切り替えられます。" />
        </div>
        <div className="set-row">
          <span className="set-label">肌感の段階</span>
          <Segmented
            label="肌感の段階の数"
            value={String(feel.saved.scale ?? 7)}
            options={SCALES.map((n) => ({ id: String(n), label: `${n}段` }))}
            onChange={(v) => feel.update({ scale: Number(v) as Scale })}
          />
          <Help text="計算はいつも7段（感じ方の記録と同じ並び）で、表示だけをまとめます。5段：寒い（寒い・肌寒い）／涼しい／暑くも寒くもない／暖かい／暑い（少し暑い・暑い）。3段：寒い側（寒い・肌寒い）／ちょうどよい（涼しい〜暖かい）／暑い側（少し暑い・暑い）。" />
        </div>
      </section>

      <AccountSection station={station} />


      {beta.enabled && <SummaryAiSetting />}

      {beta.enabled && (
      <section className="set-group" aria-labelledby="set-beta">
        <h3 id="set-beta">
          肌感の中心とちょうどよい範囲 <span className="beta-tag">β</span>
        </h3>
        <Help lead text="その瞬間の「暑くも寒くもない肌感」と「ちょうどよい範囲」を推定し、今の肌感（日なた・日かげ）がそこからどれだけ離れているかを出します。中心も範囲も、最近の気温への慣れや湿度で動きます。感じ方の記録から学び続ける研究中の計算です（肌感とは別）。" />
        <div className="set-row">
          <span className="set-label">
            学習の段階 <span className={`learn-tag ${beta.learning.state}`}>{LEARNING_LABELS[beta.learning.state]}</span>
            <small className="set-help">
              件数ではなく中身で決めます：寒い側と暑い側の両方の答え、温度の幅、記録した日、暑くも寒くもない肌感の幅（95%区間）、事前の予測の成績。
              {beta.learning.missing.length ? ` まだ足りないもの：${beta.learning.missing.join("、")}。` : ""}
              {(() => {
                const live = (reportsList ?? []).filter((r) => !r.deleted);
                const out = live.map(inputQuality).filter((q) => !q.trainable);
                if (!out.length) return "";
                const why = [...new Set(out.map((q) => q.reason))].join("、");
                return ` 学習に使った記録 ${live.length - out.length}件、使わなかった記録 ${out.length}件（${why}）。`;
              })()}
              {beta.learning.muInterval && !centreUnknown(beta.learning.state)
                ? ` 暑くも寒くもない肌感（最新の記録の条件）：95% ${beta.learning.muInterval[0].toFixed(1)}〜${beta.learning.muInterval[1].toFixed(1)}。`
                : ""}
            </small>
          </span>
        </div>
        <div className="set-row">
          <span className="set-label">
            慣れの速さ α
            <small className="set-help">
              基準がどれだけ早く最近の気温に追いつくか。自分では選ばず、感じ方の記録から選びます。
            </small>
          </span>
          <p className="beta-alpha" role="status">
            <b>
              {beta.alpha.toFixed(2)}
              <small>
                半減期 {halfLifeDays(beta.alpha)}日・前日の重み {updateRate(beta.alpha)}
              </small>
            </b>
            {beta.ens.n >= beta.minForAlpha
              ? `記録 ${beta.ens.n}件の当てはまりから選びました。`
              : `規格（EN 16798）の標準値です。記録が${beta.minForAlpha}件たまると、当てはまりで選びます（今 ${beta.ens.n}件）。`}
          </p>
          <p className="beta-alpha" role="status">
            <span>
              モデル {beta.ens.fits.length}つを比べています。いちばん重いのは{" "}
              {(() => {
                const i = beta.ens.weights.indexOf(Math.max(...beta.ens.weights));
                return `${beta.ens.fits[i].model.id} ${beta.ens.fits[i].model.name}（${Math.round(beta.ens.weights[i] * 100)}%）`;
              })()}
              {beta.ens.n === 0 ? "。記録がないうちは、どれも同じ重みです。" : "。"}
              {beta.fitting ? "（計算中）" : ""}
            </span>
          </p>
          <Button kind="quiet" size="sm" className="start" onClick={() => setBasis(true)}>
            計算の根拠を見る（今日）
          </Button>
          {basis && store && <BasisSheet store={store} station={station} target={store.today} other={null} onClose={() => setBasis(false)} />}
        </div>
        <div className="set-row">
          <span className="set-label">
            予測のずれ
            <Help text="記録のたびに、送信した時点で出した予測（7段階の確率）と答えを比べます。主な指標は RPS（0が最良。段の近い外れは小さく数える）で、あなたのそれまでの答えの割合（基準）と比べます。改善が＋なら基準より当たっています。偏りの＋は予測より暖かく感じたこと。較正と時系列は「計算の根拠」にあります。" />
          </span>
          <p className="beta-alpha" role="status">
            {beta.record.n === 0 ? (
              <span>まだ記録がありません。</span>
            ) : (
              <span>
                {beta.record.n}件　RPS {beta.record.rps?.toFixed(3)}（基準 {beta.record.refRps?.toFixed(3)}、改善 {beta.record.skill != null ? `${Math.round(beta.record.skill * 100)}%` : "—"}）・対数損失 {beta.record.logLoss?.toFixed(2)}（当てずっぽう 1.95）・当たり {Math.round((beta.record.hit ?? 0) * 100)}%・偏り {beta.record.bias! > 0 ? "+" : ""}
                {beta.record.bias?.toFixed(1)}・平均のずれ {beta.record.mae?.toFixed(1)}段階（直近10件 {beta.record.recentMae?.toFixed(1)}）
                {beta.record.otherScale ? `。前の言葉の尺度で答えた ${beta.record.otherScale}件は含めていません` : ""}
              </span>
            )}
          </p>
          {beta.record.drifting && (
            <p className="warn" role="status">
              最近{beta.record.recentBias! < 0 ? "寒い" : "暑い"}側に答えることが続いています（直近10件の平均 {beta.record.recentBias! > 0 ? "+" : ""}
              {beta.record.recentBias?.toFixed(1)}段）。感じ方が変わったか、季節の変わり目かもしれません。記録が増えると、モデルが追いつきます。
            </p>
          )}
        </div>
        <ReportData />
      </section>
      )}

      <details className="set-group set-data">
        <summary>
          <h3>保存データ</h3>
          <small>
            日別 {report?.days ?? "…"}・時間別 {report?.hours ?? "…"}
          </small>
        </summary>
        <dl className="report">
          <dt>保存件数</dt>
          <dd>
            日別 {report?.days ?? "…"} / 時間別 {report?.hours ?? "…"}
          </dd>
          <dt>最初の保存</dt>
          <dd>{time(report?.firstSavedAt ?? null)}</dd>
          <dt>最後の保存</dt>
          <dd>{time(report?.lastSavedAt ?? null)}</dd>
          <dt>保存の永続化</dt>
          <dd>{PERSISTED[report?.persisted ?? "unsupported"]}</dd>
          <dt>この起動での通信</dt>
          <dd>{store?.requests ?? 0}回</dd>
        </dl>
        {report?.lostSince ? <p className="warn">保存データが消えていました（前回 {report.lostSince}件）</p> : null}
      </details>

        <div className="actions">
          <button
            onClick={() => {
              store?.refresh();
              onClose();
            }}
          >
            予報・速報を更新
          </button>
          <button
            onClick={() => {
              if (confirm("保存したデータを消去して、取り直しますか？")) void store?.clear();
            }}
          >
            保存データを消去
          </button>
        </div>
        <AdminEntry store={store} station={station} />
        <p className="credit">
          出典：<a href="https://www.jma.go.jp/">気象庁ホームページ</a>（実績：過去の気象データ・アメダス／予報：府県天気予報・府県週間天気予報、防災情報XML）。補完：
          <a href="https://open-meteo.com/">Weather data by Open-Meteo.com</a>（
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>）。降水確率の選び・寒暖差・信頼度（補完の日）など一部は、気象庁・Open-Meteo の値を Weather Note が加工しています。
        </p>
    </>
  );
}

/** 管理者の入口（11/24）：管理者ページを1つだけ。管理者にだけ見える。 */
function AdminEntry({ store, station }: { store: WeatherStore | null; station: string }) {
  const { me } = useAccount();
  const [open, setOpen] = useState(false);
  if (me?.role !== "admin") return null;
  return (
    <section className="set-group" aria-labelledby="set-admin">
      <h3 id="set-admin">管理者</h3>
      <Button block onClick={() => setOpen(true)}>
        管理者ページ（運用・予報・確認用・ユーザー）
      </Button>
      {open && <AdminPage store={store} station={station} onClose={() => setOpen(false)} />}
    </section>
  );
}

export function Settings(props: Props) {
  return (
    <ModalSheet title="設定" onClose={props.onClose} className="settings">
      <SettingsBody {...props} />
    </ModalSheet>
  );
}

/** テーマ (#241): the three, and System (the phone's light or dark). */
function ThemeRow() {
  const { choice, set } = useThemeChoice();
  return (
    <div className="set-row">
      <span className="set-label">テーマ</span>
      <Segmented<ThemeChoice>
        label="テーマ"
        value={choice}
        options={[
          { id: "navy", label: "Navy" },
          { id: "mist", label: "Mist" },
          { id: "warm", label: "White" },
          { id: "system", label: "自動" },
        ]}
        onChange={set}
      />
      <Help text="Deep Navy（暗い）・Mist Green（穏やかな緑）・Warm White（明るい）。自動は iPhone の明るい／暗い設定に合わせて Warm White か Deep Navy。この端末に保存します。" />
    </div>
  );
}
