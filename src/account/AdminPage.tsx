// 管理者ページ（2026-11-24、渡辺さん「管理者ページの整理」）：管理者の機能を1つの入口にまとめ、4つに分ける。
//   運用：データの保守（今の状態・取得の様子・欠け・週の点検・原本の控え・エラー・重なり・表の点検・大きさ）
//   予報：予報が外れやすい型の確かめ（影の運用の記録・型ごとのこれまで・型にならなかったもの・事例の照らし合わせ）、予報の履歴の取り込み
//   確認用：イベントの見出しの確かめ、研究用（テスト）の比べ板
//   ユーザー：ユーザーの追加・一覧、研究用データ、読み出しの記録
// 中身は前からのものを移しただけ（見張りの手順・「まとめてコピー」はそのまま）。

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { WeatherStore } from "../data/store";
import { auditText } from "./storageAuditText";
import { currentVersionLine } from "../appVersion";
import { ModalSheet } from "../ui/ModalSheet";
import { Button, Fold, Segmented } from "../ui/kit";
import { EventPreviewSection, ResearchSection } from "../ui/Settings";
import { api } from "./account";
import { ForecastImportSection, UsersBody } from "./AdminSheet";
import { MaintenanceBody } from "./MaintenanceSheet";
import type { ForecastTypesResponse, TypeCasesResponse, TypeSummary } from "../../shared/forecastTypes";
import type { DryAdvisorySummary } from "../../shared/dryAdvisory";
import { DRY_LINES } from "../../shared/dryAir";
import { formatNumber, NO_VALUE } from "../../shared/numbers";
import { byTarget, candidateText, casesFullText, chosenText, forecastText, loggedText, observedText, typesText } from "./typeCasesText";

type Tab = "ops" | "forecast" | "check" | "users";
const TABS: { id: Tab; label: string }[] = [
  { id: "ops", label: "運用" },
  { id: "forecast", label: "予報" },
  { id: "check", label: "確認用" },
  { id: "users", label: "ユーザー" },
];
const KEY = "weather-note:admin-tab";

function savedTab(): Tab {
  try {
    const t = localStorage.getItem(KEY);
    return TABS.some((x) => x.id === t) ? (t as Tab) : "ops";
  } catch {
    return "ops";
  }
}

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "—");
const STATUS: Record<TypeSummary["status"], string> = { pass: "合格", checking: "確かめ中", notYet: "まだ届かない" };
const WHEN = (t: TypeSummary) => {
  if (t.stage === "watch") return "様子を見る";
  if (t.id.startsWith("G-")) return t.status === "checking" ? "季節待ち（6〜8月）" : STATUS[t.status];
  if (t.id.startsWith("E-")) return t.status === "checking" ? "季節待ち（3・4・10・11月）" : STATUS[t.status];
  return STATUS[t.status];
};

/** 型にならなかったもの（FS-05・FS-06、PR #459）：確かめ方が正直であることの記録。 */
const REJECTED = [
  "前日の最高、降水確率70%以上：作る期間 31% → 確かめる期間 13%（続かなかった）",
  "4〜7日前、春に前の日より最低が2〜3℃下がる：45% → 26%",
  "最近の外れ方（FS-04 の指標）、臨時の発表：型として残らなかった",
  "降水確率50〜60%の空振り：型ではなく、降水確率の読み方として扱う",
  "予報の動き方の形（クラスター分析、FS-06）：新しい型は見つからず、外れやすい形は A・C・G と同じ所に出た",
];

function ForecastTypesSection() {
  const [s, setS] = useState<ForecastTypesResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<ForecastTypesResponse>("/api/admin/forecast-types").then(setS, (e) => setError((e as Error).message));
  }, []);
  if (!s) return error ? <p className="warn">{error}</p> : <p className="set-help">読み込んでいます…</p>;
  const last = s.runs[0];
  return (
    <>
      <section className="set-group" aria-labelledby="ad-shadow">
        <h3 id="ad-shadow">影の運用の記録</h3>
        <p className="set-lead">固定した型（{s.frozenAt}）に予報が当てはまるかを毎日（2時台）判定し、2日後に気象庁の観測で答え合わせします。画面には出しません。</p>
        <dl className="report">
          <dt>いちばん新しい回</dt>
          <dd>{last ? `${last.day} の発表：判定 ${last.judged}件・答え合わせ ${last.checked}件` : "まだありません（初回は 2時台）"}</dd>
          <dt>失敗</dt>
          <dd>{s.runs.some((r) => r.error) ? s.runs.filter((r) => r.error).map((r) => `${r.day}：${r.error}`).join("／") : "なし（直近14回）"}</dd>
          <dt>記録の始まり</dt>
          <dd>{s.firstJudged ? s.firstJudged.slice(0, 10) : "—"}</dd>
        </dl>
      </section>
      <section className="set-group" aria-labelledby="ad-types">
        <h3 id="ad-types">予報の型の確かめ</h3>
        <p className="set-lead">
          合格：当てはまった日の大外れが、ふだん（答え合わせできた全部の日、当てはまった日も含む）の {s.pass.minRatio}倍以上・95%の幅の下の端が {s.pass.ciLowAbove} 超・答え合わせできた当てはまりが {s.pass.minDays}日以上・向きが同じ側に半分より多い。画面に出す候補で合格した型だけを予報のそばに出します（様子を見る型は出しません）。説明と根拠は Project の「予報が外れやすい型」。
        </p>
        <ul className="ad-types">
          {s.types.map((t) => (
            <li key={t.id} className={t.status === "pass" ? "pass" : undefined}>
              <div className="ad-type-head">
                <b>{t.text}</b>
                <span className="badge">{WHEN(t)}</span>
              </div>
              <small>
                {t.leads.length > 1 ? `${t.leads[0]}〜${t.leads.at(-1)}日前` : `${t.leads[0]}日前`}・{t.item === "max" ? "最高" : t.item === "min" ? "最低" : "雨の見逃し"}・{t.fs05}・{t.id}
              </small>
              <small>
                期待：大外れ {t.expected.hitRate ? `${Math.round(t.expected.hitRate * 100)}%（ふだん ${Math.round(t.expected.baseRate * 100)}%）、` : ""}
                {t.expected.ratio.toFixed(2)}倍（{t.expected.ci[0].toFixed(2)}〜{t.expected.ci[1].toFixed(2)}）
                {t.expected.directionShare ? `、向き ${Math.round(t.expected.directionShare * 100)}%` : ""}
              </small>
              <small>
                これまで：当てはまり {t.matchedDays}日（{t.matched}件）・大外れ {pct(t.inRule.miss, t.inRule.n)}（ふだん {pct(t.base.miss, t.base.n)}・当てはまらない日 {pct(t.outRule.miss, t.outRule.n)}）
                {t.ratio != null ? `・${t.ratio.toFixed(2)}倍` : ""}
                {t.ci ? `（${t.ci[0].toFixed(2)}〜${t.ci[1].toFixed(2)}）` : ""}
                {t.directionShare != null ? `・向き ${Math.round(t.directionShare * 100)}%` : ""}
              </small>
              <div className="ad-progress" role="img" aria-label={`合格まで ${Math.min(t.matchedDays, s.pass.minDays)} / ${s.pass.minDays}日`}>
                <i style={{ width: `${Math.min(100, (t.matchedDays / s.pass.minDays) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section className="set-group" aria-labelledby="ad-rejected">
        <h3 id="ad-rejected">型にならなかったもの</h3>
        <ul className="ad-rejected">
          {REJECTED.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </section>
    </>
  );
}

const DRY_STATUS: Record<DryAdvisorySummary["status"], string> = { waiting: "注意報待ち", checking: "確かめ中", supported: "支持", unsupported: "支持されない" };

/**
 * 高知のこの時季のいつもと比べる湿度の言葉（2026-12-29 渡辺さん「相対的なアプリの言葉として」「次の夏まで確かめれない」）。
 * 注意報のような公式の線が無いので、線はまだ仮。確かめるまで画面の言葉にしない。「上」「下」は、前後7日・ほかの年の同じ時季の中の位置。
 */
const SEASON_WAITING = [
  { word: "じめじめ", when: "2027年6月から", line: "9〜18時の雨の降っていない時間の湿度が、この時季の上1割で、75%以上", past: "年に約31日（6〜9月は約12日）" },
  { word: "むしむし", when: "2027年6月から", line: "9〜18時の露点が、この時季の上1割で22℃以上、気温25℃以上", past: "年に約16日（6〜9月は約14日）" },
  { word: "カラッと", when: "2027年4月から", line: "9〜18時の湿度が、この時季の下1割で55%以下、気温20℃以上、露点16℃以下、雨なし", past: "年に約13日（7・8月は無し）" },
];

/** 乾燥注意報の仮説（2026-12-29 渡辺さん「仮説として、これからの注意報をマークしておきましょう」）。 */
function DryAdvisorySection() {
  const [s, setS] = useState<DryAdvisorySummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<DryAdvisorySummary>("/api/admin/dry-advisory").then(setS, (e) => setError((e as Error).message));
  }, []);
  const known = s ? s.missed - s.unknown : 0;
  const v = (x: { effective: number; minimum: number } | null | undefined) => (x ? `実効${formatNumber(x.effective, 0)}%・最小${formatNumber(x.minimum, 0)}%` : NO_VALUE);
  return (
    <section className="set-group" aria-labelledby="ad-dry">
      <h3 id="ad-dry">仮説の確かめ</h3>
      {!s ? (
        <p className={error ? "warn" : "set-help"}>{error ?? "読み込んでいます…"}</p>
      ) : (
        <ul className="ad-types">
          <li className={s.status === "supported" ? "pass" : undefined}>
            <div className="ad-type-head">
              <b>乾燥注意報は予想で出るので、実際の湿度の計算と合わない日がある</b>
              <span className="badge">{DRY_STATUS[s.status]}</span>
            </div>
            <small>
              支持：計算と合わなかった日が {s.pass.minDays}日たまり、その {pct(s.pass.minShare, 1)}以上で、気象庁の予想は基準（{v(DRY_LINES)}）に届いていた。
            </small>
            <small>
              これまで（{s.from}から）：高知市の注意報 {s.days}日・実際も届いた {s.reached}日・届かなかった {s.missed}日（うち予想は届いていた {s.expectedOnly}日・予想の値なし {s.unknown}日）
            </small>
            {s.latest && (
              <small>
                最近：{s.latest.date}　予想 {v(s.latest.expected)}／実際 {v(s.latest.actual)}
              </small>
            )}
            <div className="ad-progress" role="img" aria-label={`判定まで ${Math.min(known, s.pass.minDays)} / ${s.pass.minDays}日`}>
              <i style={{ width: `${Math.min(100, (known / s.pass.minDays) * 100)}%` }} />
            </div>
          </li>
          {SEASON_WAITING.map((w) => (
            <li key={w.word}>
              <div className="ad-type-head">
                <b>「{w.word}」と言う日の線</b>
                <span className="badge">季節待ち</span>
              </div>
              <small>確かめるのは：{w.when}。それまで画面には出さない。</small>
              <small>仮の線：{w.line}</small>
              <small>この5年で当たったのは：{w.past}</small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const jstToday = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
const shift = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * 事例の照らし合わせ（#494、12/9 の判断用）：対象日ごと・何日前ごとに、選んだ値と発表、その日に出た発表の一覧、影の運用の記録と
 * 同じか、当てはまった型と大外れ。初めは答え合わせの済んだ直近 7 日（3〜9 日前）。発表の一覧は「全部コピー」と行ごとの「発表を見る」で。
 */
/**
 * 長い先の予報の電文を1通（調査 R12、11/30）：2週間気温予報（VPCK70）のどこに高知の値があるかを確かめるため、
 * いちばん新しい1通の見出しと「高知」を含む Item だけを読んでコピーする（全部は約 750KB）。読むだけ。
 */
function LongRangePeek() {
  const [say, setSay] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = () => {
    setBusy(true);
    setSay(null);
    api<{ found: boolean; id?: string; issuedAt?: string | null; head?: string; items?: string[]; timeDefines?: string[]; bytes?: number }>("/api/admin/longrange-peek?kind=VPCK70")
      .then((r) => {
        if (!r.found) return setSay("保存した2週間気温予報の電文が見つかりませんでした。");
        const text = [`VPCK70 ${r.id}（${r.issuedAt ?? "発表時刻なし"}、全体 ${r.bytes} 文字）`, "--- 見出し ---", r.head ?? "", `--- 「高知」を含む Item（${r.items?.length ?? 0}）---`, ...(r.items ?? []), `--- 日付の定め TimeDefines（${r.timeDefines?.length ?? 0}）---`, ...(r.timeDefines ?? [])].join("\n");
        return navigator.clipboard.writeText(text).then(
          () => setSay(`コピーしました（「高知」を含む Item ${r.items?.length ?? 0}）。メインに貼ってください。`),
          () => setSay("コピーできませんでした"),
        );
      })
      .catch((e) => setSay((e as Error).message))
      .finally(() => setBusy(false));
  };
  return (
    <section className="set-group" aria-labelledby="ad-longrange">
      <h3 id="ad-longrange">2週間気温予報の電文（確認用）</h3>
      <p className="set-lead">保存したいちばん新しい1通から、見出しと「高知」を含む所だけをコピーします（値の読み取りを作る前の確かめ）。</p>
      <Button size="sm" busy={busy} disabled={busy} onClick={run}>
        高知の所をコピー
      </Button>
      {say ? (
        <small className="set-help" role="status">
          {say}
        </small>
      ) : null}
    </section>
  );
}
/**
 * 警報・注意報の電文（#412、11/30）：保存した電文（VPWW）を発表の順に、高知市の種類ごとの状態（発表・継続・解除・なし）つきで。
 * 12/28 に高知地方気象台の「警報・注意報発表状況」（11月分の PDF）と照らす（調査 R13 の手順）。読むだけ。
 */
type WarningLines = { first: string | null; count: number; lines: { id: string; line: string }[] };
function WarningSection() {
  const [from, setFrom] = useState("2026-11-01");
  const [to, setTo] = useState("2026-11-30");
  const [r, setR] = useState<WarningLines | null>(null);
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState<string | null>(null);
  const load = () => {
    setBusy(true);
    setSay(null);
    api<WarningLines>(`/api/admin/warnings?from=${from}&to=${to}`)
      .then(setR)
      .catch((e) => setSay((e as Error).message))
      .finally(() => setBusy(false));
  };
  const text = (x: WarningLines) =>
    [`警報・注意報の電文（高知市の状態）${from}〜${to}：${x.count}通。保存の最初：${x.first ?? "—"}`, ...x.lines.map((l) => `${l.line}  ${l.id}`)].join("\n");
  const copyAll = () =>
    r &&
    navigator.clipboard.writeText(text(r)).then(
      () => setSay("コピーしました"),
      () => setSay("コピーできませんでした"),
    );
  return (
    <section className="set-group" aria-labelledby="ad-warnings">
      <h3 id="ad-warnings">警報・注意報の電文（12/28 の照らし合わせ用）</h3>
      <p className="set-lead">保存した電文を発表の順に、高知市の状態（発表・継続・解除・なし）つきで並べます。Ｒ０６ の電文は変わった要素の分だけです。</p>
      <div className="ad-cases-range">
        <input type="date" aria-label="はじめの日" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        <span>〜</span>
        <input type="date" aria-label="おわりの日" value={to} onChange={(e) => e.target.value && setTo(e.target.value)} />
        <Button size="sm" busy={busy} disabled={busy} onClick={load}>
          読む
        </Button>
        <Button size="sm" disabled={!r} onClick={() => void copyAll()}>
          全部コピー
        </Button>
      </div>
      {say ? (
        <small className="set-help" role="status">
          {say}
        </small>
      ) : null}
      {r && (
        <>
          <small className="set-help">
            {r.count}通。保存の最初：{r.first ?? "—"}
          </small>
          <ul className="ad-warn-list">
            {r.lines.slice(0, 200).map((l) => (
              <li key={l.id}>{l.line}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function TypeCasesSection() {
  const [to, setTo] = useState(() => shift(jstToday(), -3));
  const [from, setFrom] = useState(() => shift(jstToday(), -9));
  const [r, setR] = useState<TypeCasesResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const load = () => {
    setBusy(true);
    setError(null);
    api<TypeCasesResponse>(`/api/admin/forecast-types/cases?from=${from}&to=${to}`)
      .then(setR, (e) => setError((e as Error).message))
      .finally(() => setBusy(false));
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  const copyAll = () => {
    if (!r) return;
    navigator.clipboard.writeText(casesFullText(r)).then(
      () => setCopied("全部をコピーしました"),
      () => setCopied("コピーできませんでした"),
    );
  };
  return (
    <section className="set-group" aria-labelledby="ad-cases">
      <h3 id="ad-cases">事例の照らし合わせ（12/9 用）</h3>
      <p className="set-lead">
        対象日ごと・何日前ごとに、判定と同じ選び方で選んだ値と、どの発表から選んだかを並べます。影の運用で記録した値と同じか、当てはまった型と大外れも。発表の欠け・訂正・取消は「発表を見る」で。
      </p>
      <div className="ad-cases-range">
        <input type="date" aria-label="はじめの対象日" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        <span>〜</span>
        <input type="date" aria-label="おわりの対象日" value={to} onChange={(e) => e.target.value && setTo(e.target.value)} />
        <Button size="sm" busy={busy} disabled={busy} onClick={load}>
          読む
        </Button>
        <Button size="sm" disabled={!r} onClick={copyAll}>
          全部コピー
        </Button>
      </div>
      <small className="set-help">一度に 14 日まで。</small>
      {copied ? (
        <small className="set-help" role="status">
          {copied}
        </small>
      ) : null}
      {error ? <p className="warn">{error}</p> : null}
      {r &&
        byTarget(r).map((d) => (
          <div key={d.target} className="ad-case-day">
            <h4>
              {d.target}　<small>{observedText(d.observed)}</small>
            </h4>
            <ul className="ad-cases">
              {d.cases.map((c) => {
                const k = `${c.target}|${c.lead}`;
                const diff = loggedText(c).startsWith("記録と違う");
                return (
                  <li key={k} className={diff ? "ad-case-diff" : undefined}>
                    <b>
                      {c.lead}日前（{c.explain.day.slice(5)} 発表）{forecastText(c.explain.forecast)}
                    </b>
                    <small>選んだ発表：{chosenText(c)}</small>
                    <small>
                      {loggedText(c)}・{typesText(c)}
                    </small>
                    <Fold open={open === k} onToggle={() => setOpen(open === k ? null : k)} openLabel={`発表を見る（${c.explain.candidates.length}件）`} closeLabel="閉じる">
                      <ul className="ad-cands">
                        {c.explain.candidates.length ? c.explain.candidates.map((x) => <li key={x.issueId}>{candidateText(x)}</li>) : <li>その日の発表：なし（欠け）</li>}
                      </ul>
                    </Fold>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
    </section>
  );
}

/**
 * この端末の保存の点検（段階4 工程0、外部レビュー第8回 R8-06）：古い形・すでにある食い違いを、読むだけで数える。
 * 押したときだけ全件を読む（設定のデータの保守のように毎秒は読まない）。書き換え・消去はしない。数は貼ってメインのスレッドへ。
 */
function StorageAuditSection({ store, station }: { store: WeatherStore | null; station: string }) {
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  if (!store) return null;
  const run = async () => {
    setBusy(true);
    try {
      const today = jstToday();
      setText(`アプリの版：${currentVersionLine()}\n${auditText(await store.audit([station]), today)}`);
    } catch (e) {
      setText(`数えられませんでした：${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };
  const copyText = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setNote("コピーしました。メインのスレッドに貼れます。");
    } catch {
      setNote("コピーできませんでした（ブラウザが許可していません）。");
    }
  };
  return (
    <section className="set-group" aria-labelledby="ad-storage-audit">
      <h3 id="ad-storage-audit">この端末の保存の点検（読むだけ）</h3>
      <p className="set-help">古い形・すでにある食い違いを数えます。保存は書き換えません。</p>
      <Button block onClick={() => void run()} disabled={busy}>
        {busy ? "数えています…" : "数える"}
      </Button>
      {text && (
        <>
          <pre className="set-help audit-text">{text}</pre>
          <Button block onClick={() => void copyText()}>コピー</Button>
        </>
      )}
      {note && <p className="set-help">{note}</p>}
    </section>
  );
}

function Body({ store, station }: { store: WeatherStore | null; station: string }) {
  const [tab, setTab] = useState<Tab>(savedTab);
  const pick = (t: Tab) => {
    setTab(t);
    try {
      localStorage.setItem(KEY, t);
    } catch {
      // 覚えられなくても、開くたびに「運用」から
    }
  };
  return (
    <div className="admin-page">
      <Segmented label="管理者ページの中身" options={TABS} value={tab} onChange={pick} />
      {tab === "ops" && (
        <>
          <MaintenanceBody />
          <StorageAuditSection store={store} station={station} />
        </>
      )}
      {tab === "forecast" && (
        <>
          <ForecastTypesSection />
          <DryAdvisorySection />
          <TypeCasesSection />
          <LongRangePeek />
          <WarningSection />
          <ForecastImportSection />
        </>
      )}
      {tab === "check" && (
        <>
          <EventPreviewSection store={store} />
          <ResearchSection store={store} station={station} />
        </>
      )}
      {tab === "users" && <UsersBody />}
    </div>
  );
}

/** 設定の中から開くので、ページのいちばん上に描く（シートの中のシートは親に切られる）。 */
export function AdminPage({ store, station, onClose }: { store: WeatherStore | null; station: string; onClose: () => void }) {
  return createPortal(
    <ModalSheet title="管理者ページ" onClose={onClose} className="admin-page-sheet">
      <Body store={store} station={station} />
    </ModalSheet>,
    document.body,
  );
}
