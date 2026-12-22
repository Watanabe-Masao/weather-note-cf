// 七十二候の糸（2026-12-22 渡辺さん「目次ではなく糸に」「選んだ一本だけが静かにほどける」、UI 担当の見本
// koyomi-head/index-polish/）。決まり：docs/koyomi.md「七十二候の糸」。
// - 上に 9 本の糸の頭（その糸の候の小さな丸い挿絵と 1 字）。押す・横になぞるとその糸がほどけ、もう一度か「束に戻す」で束に戻る。
// - 下の一覧の左の点と糸の所を押しても、その候を通る糸がほどける。挿絵と名前を押すと候のページへ。
// - ほどけるとき、選んだ糸はもとの位置にとどめ、ほかの糸を左右に寄せる（線の x を JS で動かし、線・点・曲線が同じ値を読む）。
// - 金（season.light）は選んだ糸だけ。いまの候は生成り（ink-primary）の輪と「いま」。季節の色は境目の小さな栞の印だけ（字は生成り・線は地の線、12/22 見直し 18 で決まりを変えた）。
import { type MouseEvent, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronIcon } from "../ui/icons";
import { Button } from "../ui/kit";
import { onThread, reachWords, SEKKI_YOMI, startsSeason, TERM_SEASON, TERMS, threadReach } from "./kouBook";
import type { KouNote } from "./kouNotes";
import { kouIndex, kouSpan, ORDER } from "./kouOrder";
import { KOU_THREADS, threadsOf } from "./kouThreads";
import { seasonStyle } from "./seasonColor";
import "./kouIndex.css";

type ArtOf = (name: string) => string | undefined;
const N = KOU_THREADS.length;
// 糸の間隔（12/22 渡辺さんの初期値）：ふだん 14px、選んでいない糸 7px、選んだ糸の両側 28px。束の幅は変えない。
const GAP = 14, NARROW = 7, AROUND = 28, W = GAP * (N - 1), FAN = 30;
export function lanesX(s: number): number[] {
  if (s < 0) return KOU_THREADS.map((_, k) => k * GAP);
  const need0 = s ? AROUND + (s - 1) * NARROW : 0, need1 = N - 1 - s ? AROUND + (N - 2 - s) * NARROW : 0;
  const xs = Math.min(Math.max(s * GAP, need0), W - need1);
  return KOU_THREADS.map((_, k) => (k === s ? xs : k < s ? xs - AROUND - (s - 1 - k) * NARROW : xs + AROUND + (k - s - 1) * NARROW));
}
// 糸 k の x（px）を置く変数の名前。JS が root に書き、線・点・曲線が読む。
const X = "--koyomi-x";
const xv = (k: number) => `var(${X}${k})`;
const reduce = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const md = (d: string | undefined) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : "");
// 今日と年が違う日付には「’27/」を付ける（一覧の上半分は来年、下半分は今年が並ぶため、12/22 見直し 20）
const mdY = (d: string | undefined, today: string) => (d && d.slice(0, 4) !== today.slice(0, 4) ? `’${d.slice(2, 4)}/${md(d)}` : md(d));
const scroller = (el: HTMLElement | null): HTMLElement | Window => (el?.closest<HTMLElement>(".msheet") ?? window);

/** 9 本の線と、その行に乗る糸の点。base は一覧の高さを通る線。 */
function Lanes({ names, sel, now, base, nowThreads }: { names?: readonly string[]; sel: string | null; now?: boolean; base?: boolean; nowThreads: ReadonlySet<string> }) {
  return (
    <span className={`koyomi-index-lanes${base ? " base" : ""}`} aria-hidden>
      {KOU_THREADS.map((th, k) => (
        <i key={th.id} style={{ left: xv(k) }} data-sel={th.id === sel || undefined} data-now={(base && nowThreads.has(th.id)) || undefined}>
          {names?.some((n) => threadsOf(n).includes(th)) && <b data-sel={th.id === sel || undefined} data-now={now || undefined} />}
        </i>
      ))}
    </span>
  );
}

/** 糸の頭：9 本の端を横いっぱいに広げ、細い曲線で下の束につなぐ。 */
function Heads({ sel, onPick, root, artOf, nowThreads }: { sel: string | null; onPick: (id: string | null) => void; root: RefObject<HTMLElement | null>; artOf: ArtOf; nowThreads: ReadonlySet<string> }) {
  const box = useRef<HTMLDivElement>(null);
  const paths = useRef<(SVGPathElement | null)[]>([]);
  const [w, setW] = useState(340);
  const drag = useRef<{ id: string; moved: boolean } | null>(null);
  useLayoutEffect(() => {
    const r = () => setW(box.current?.clientWidth || 340);
    r();
    addEventListener("resize", r);
    return () => removeEventListener("resize", r);
  }, []);
  const hx = (k: number) => 20 + (k * (w - 40)) / (N - 1);
  // 束の側の x が動くたびに曲線を引き直す（root の --koyomi-x を読む）
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const cs = root.current ? getComputedStyle(root.current) : null;
      const L = cs ? parseFloat(cs.getPropertyValue("--koyomi-lane-left")) || 0 : 0;
      KOU_THREADS.forEach((_, k) => {
        const lx = L + (cs ? parseFloat(cs.getPropertyValue(`${X}${k}`)) || 0 : k * GAP);
        paths.current[k]?.setAttribute("d", `M${hx(k)},0 C${hx(k)},${FAN * 0.55} ${lx},${FAN * 0.45} ${lx},${FAN}`);
      });
      if (typeof requestAnimationFrame === "function") raf = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, [w]);
  const at = (x: number) => {
    const r = box.current!.getBoundingClientRect();
    const k = Math.round(((x - r.left - 20) / (w - 40)) * (N - 1)); // 指の下の糸（図の座標）
    return KOU_THREADS[Math.max(0, Math.min(N - 1, k))].id;
  };
  const end = () => (drag.current = null);
  return (
    <div className="koyomi-index-heads" ref={box}
      onPointerDown={(e) => (drag.current = { id: at(e.clientX), moved: false })}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const id = at(e.clientX);
        if (id !== drag.current.id) {
          drag.current = { id, moved: true };
          onPick(id);
        }
      }}
      onPointerUp={end} onPointerCancel={end} onPointerLeave={end}>
      <div className="koyomi-index-knots" role="radiogroup" aria-label="糸">
        {KOU_THREADS.map((t, k) => (
          <button key={t.id} type="button" role="radio" aria-checked={t.id === sel} aria-label={`${t.name}の糸`} className="koyomi-index-knot"
            data-sel={t.id === sel || undefined} data-now={nowThreads.has(t.id) || undefined} style={{ left: hx(k) }}
            onClick={() => !drag.current?.moved && onPick(t.id === sel ? null : t.id)}>
            <span>{t.mark}</span>
            {artOf(t.face) ? <img src={artOf(t.face)} alt="" width={30} height={30} loading="lazy" decoding="async" /> : <i />}
          </button>
        ))}
      </div>
      <svg className="koyomi-index-fan" width={w} height={FAN} aria-hidden>
        {KOU_THREADS.map((t, k) => <path key={t.id} ref={(el) => { paths.current[k] = el; }} data-sel={t.id === sel || undefined} data-now={nowThreads.has(t.id) || undefined} />)}
      </svg>
    </div>
  );
}

/** 七十二候の糸：節気ごとに縦に。9 本の糸のうち、ほどいた 1 本の候が明るく残る。 */
export function KouIndex({ current, today, notes, artOf, onOpen, onTerm, thread = null, focusTerm, onPick }: { thread?: string | null; focusTerm?: string; onPick?: (id: string | null) => void; current: string; today: string; notes: Readonly<Record<string, KouNote>>; artOf: ArtOf; onOpen: (name: string) => void; onTerm: (term: string) => void }) {
  // 上の糸から来たときは、その糸をほどいた形・その節気の所で開く（12/22）
  const [sel, setSel] = useState<string | null>(thread);
  const [where, setWhere] = useState(ORDER[kouIndex(current)].term);
  const [nowOff, setNowOff] = useState<"up" | "down" | null>(null);
  const root = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  // いまの候の行（kit の Button は ref を渡さないので、印から探す）
  const nowRow = () => body.current?.querySelector<HTMLElement>(".koyomi-index-kou[data-now]") ?? null;
  const nowThreads = new Set(threadsOf(current).map((t) => t.id));
  useEffect(() => onPick?.(sel), [sel]);
  const th = KOU_THREADS.find((t) => t.id === sel) ?? null;
  const s = th ? KOU_THREADS.indexOf(th) : -1;
  const reach = th ? threadReach(th) : null;
  // 糸の x：0〜80ms 色（CSS）、80〜350ms ほどける（ここで動かす）、350〜450ms 点と挿絵（CSS の遅れ）。
  const cur = useRef(lanesX(s));
  const put = (xs: number[]) => {
    xs.forEach((x, k) => root.current?.style.setProperty(`${X}${k}`, `${x}px`));
    cur.current = xs;
  };
  useLayoutEffect(() => {
    const to = lanesX(s), from = [...cur.current];
    if (reduce() || typeof requestAnimationFrame !== "function") return put(to);
    let raf = 0;
    const t0 = performance.now() + 80;
    const step = (t: number) => {
      const p = Math.max(0, Math.min(1, (t - t0) / 270));
      put(from.map((f, k) => f + (to[k] - f) * easeOut(p)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [s]);
  useLayoutEffect(() => {
    put(lanesX(thread ? KOU_THREADS.findIndex((t) => t.id === thread) : -1));
    const to = focusTerm ? body.current?.querySelector<HTMLElement>(`[data-term="${focusTerm}"]`) : nowRow();
    to?.scrollIntoView?.({ block: "center" });
  }, []);
  // 選んだ糸の金の区間：最初と最後の候の行の真ん中
  const [seg, setSeg] = useState<[number, number] | null>(null);
  useLayoutEffect(() => {
    if (!reach || !body.current) return setSeg(null);
    // 一覧（body）の上からの位置。offsetTop は節気の段（position: relative）の中の位置になるので使わない（12/22 見直しで見つかった）
    const top = body.current.getBoundingClientRect().top;
    const mid = (n: string) => {
      const r = body.current!.querySelector<HTMLElement>(`[data-name="${n}"]`)?.getBoundingClientRect();
      return r ? r.top - top + r.height / 2 : 0;
    };
    setSeg([mid(reach.kou[0]), mid(reach.kou[reach.kou.length - 1])]);
  }, [sel]);
  // いまどの節気を見ているか・いまの候が見えているか
  useEffect(() => {
    const sc = scroller(root.current);
    const on = () => {
      const top = (head.current?.getBoundingClientRect().bottom ?? 0) + 4;
      let c = TERMS[0].term;
      for (const x of body.current?.querySelectorAll<HTMLElement>("[data-term]") ?? []) if (x.getBoundingClientRect().top <= top) c = x.dataset.term!;
      setWhere(c);
      const r = nowRow()?.getBoundingClientRect();
      setNowOff(!r ? null : r.bottom < top ? "up" : r.top > innerHeight ? "down" : null);
    };
    on();
    sc.addEventListener("scroll", on, { passive: true });
    return () => sc.removeEventListener("scroll", on);
  }, []);
  // 行の左の糸の所を押すと、押した所にいちばん近い、その候を通る糸をほどく（同じ糸なら束に戻す）
  const pickAt = (n: string, e: MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    e.preventDefault();
    const L = parseFloat(getComputedStyle(root.current!).getPropertyValue("--koyomi-lane-left")) || 0;
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left - L;
    const away = (t: (typeof KOU_THREADS)[number]) => Math.abs(cur.current[KOU_THREADS.indexOf(t)] - x);
    const best = [...threadsOf(n)].sort((a, b) => away(a) - away(b))[0];
    setSel(best.id === sel ? null : best.id);
  };
  const season = TERM_SEASON[TERMS.findIndex((t) => t.term === where)];
  return (
    <article className="koyomi-index" ref={root} data-thread={sel ?? undefined} style={seg ? { ["--koyomi-s0" as string]: `${seg[0]}px`, ["--koyomi-s1" as string]: `${seg[1]}px` } : undefined}>
      <div className="koyomi-index-head" ref={head}>
        <div className="koyomi-index-sayrow">
          <p className="koyomi-index-lead" aria-live="polite">
            {th && reach ? (
              <>
                <b>{th.name}</b>
                <span>{reach.kou.length} の候　{reachWords(reach)}</span>
              </>
            ) : (
              <span>糸をほどくと、一年を通して何が移っていくかが見えます。</span>
            )}
          </p>
          {th ? (
            <Button kind="quiet" className="koyomi-index-tonow" onClick={() => setSel(null)}>束に戻す</Button>
          ) : nowOff ? (
            <Button kind="quiet" className="koyomi-index-tonow" onClick={() => nowRow()?.scrollIntoView({ behavior: reduce() ? "auto" : "smooth", block: "center" })}>
              {nowOff === "up" ? "↑" : "↓"} いまへ
            </Button>
          ) : (
            <span className="koyomi-index-where" data-season={season} style={seasonStyle(season)}><i /><b>{season}</b> {where}</span>
          )}
        </div>
        <Heads sel={sel} onPick={setSel} root={root} artOf={artOf} nowThreads={nowThreads} />
      </div>
      <div className="koyomi-index-body" ref={body}>
        <Lanes sel={sel} base nowThreads={nowThreads} />
        {TERMS.map((t, i) => (
          <section key={t.term} className="koyomi-index-term" data-term={t.term}>
            {startsSeason(t.term) && (
              <p className="koyomi-index-season" data-season={TERM_SEASON[i]} style={seasonStyle(TERM_SEASON[i])}><i className="koyomi-index-ribbon" aria-hidden /><b>{TERM_SEASON[i]}</b>暦の上では、ここから{TERM_SEASON[i]}</p>
            )}
            <Button kind="quiet" className="koyomi-index-termrow" onClick={() => onTerm(t.term)}>
              <b>{t.term}</b>
              <small>{SEKKI_YOMI[t.term]}</small>
              <small className="koyomi-index-date">{mdY(kouSpan(t.kou[0], today)[0], today)}〜</small>
              <ChevronIcon dir="right" />
            </Button>
            {t.kou.map((n) => {
              const on = sel !== null && onThread(sel, n);
              return (
                <Button key={n} data-name={n} kind="quiet" className="koyomi-index-kou" onClick={() => onOpen(n)} disabled={!notes[n]}
                  data-dim={(sel !== null && !on) || undefined} data-now={n === current || undefined} data-sel={on || undefined} style={{ ["--koyomi-xs" as string]: s >= 0 ? xv(s) : "0px" }}>
                  <Lanes names={[n]} sel={sel} now={n === current} nowThreads={nowThreads} />
                  <span className="koyomi-index-hit" aria-hidden onClick={(e) => pickAt(n, e)} />
                  {on && <i className="koyomi-index-conn" />}
                  <span className="koyomi-index-art">{artOf(n) ? <img src={artOf(n)} alt="" width={32} height={32} loading="lazy" decoding="async" /> : <i className="koyomi-index-noart" />}</span>
                  <span className="koyomi-index-name">
                    <small>{ORDER[kouIndex(n)].part}</small>
                    <b>{n}</b>
                    {on && notes[n]?.head && <em>{notes[n].head}</em>}
                  </span>
                  {n === current && <small className="koyomi-index-nowchip">いま</small>}
                </Button>
              );
            })}
          </section>
        ))}
        <Button kind="quiet" className="koyomi-index-loop" onClick={() => scroller(root.current).scrollTo({ top: 0, behavior: reduce() ? "auto" : "smooth" })}>
          <span>一年は、また小寒へ</span>
          <small>↑ 小寒 初候 {TERMS[0].kou[0]}</small>
        </Button>
      </div>
    </article>
  );
}
