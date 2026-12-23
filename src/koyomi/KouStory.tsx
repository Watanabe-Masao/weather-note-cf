// 七十二候の「候の話」（kouNotes.ts）を読みもののページとして開く（12/22 渡辺さん「進めて磨きをかけて」、UI 担当の見本
// koyomi-head/候の話_見本_読みもの_navy.png）。決まり：docs/koyomi.md 3b。
// - 輪のシートの下に「押せる行」（小さな丸い挿絵・節気と候・始まる日・名前と読み・›）。押すとシートの上にもう 1 枚開く。
// - 上にこの候の糸（KouThreadBar.tsx、押すと七十二候の糸へ）と、戻るときは左に「‹ 戻る先」（kouTrail.ts）。題の上の「〇〇の n つめの候 ›」で節気の扉へ。
// - 挿絵 → 一行目（情景の最初の一文を持ち上げる。新しい言い方は作らない）→ 段 → 節気への入口 → 暦の小さな話 → 糸の枠 → 次の候 → 挿絵の名前と、たたんだ資料・注記。
// - 横に指を滑らせると前後の話へめくれる。下に次の話の札。話の無い候へはめくらない（出せる話だけ）。
import { type PointerEvent, useRef, useState } from "react";
import { ChevronIcon } from "../ui/icons";
import { Button } from "../ui/kit";
import { ModalSheet } from "../ui/ModalSheet";
import { kouOf } from "./kou";
import { kouIndex, kouSpan, kouStart, ORDER } from "./kouOrder";
import { KouDays } from "./KouStrip";
import { NextStory, OriginTale, SekkiDoor, StoryColophon, ThreadFrame } from "./KouBook";
import { KouIndex } from "./KouIndex";
import { BackHead, KouThreadBar, TermBar } from "./KouThreadBar";
import { backName, isBackTo, type Place, type View } from "./kouTrail";
import { BookText } from "./BookText";
import { SekkiLink } from "./SekkiLink";
import type { KouNote } from "./kouNotes";
import type { SekkiPart } from "./sekkiNotes";

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

/** 輪のシートの下の押せる行。 */
export function KouRow({ day, art, onOpen }: { day: string; art?: string; onOpen: () => void }) {
  const k = kouOf(day);
  return (
    <Button kind="quiet" className="koyomi-kou-row" onClick={onOpen} aria-label={`${k.term} ${k.part} ${k.name}（${k.yomi}）の話を開く`}>
      {art && <img className="koyomi-kou-row-art" src={art} alt="" width={56} height={56} />}
      <span className="koyomi-kou-row-text">
        <small>
          {k.term} {k.part}　{md(kouStart(day))}〜
        </small>
        <b>{k.name}</b>
        <span>{k.yomi}</span>
      </span>
      <ChevronIcon dir="right" />
    </Button>
  );
}

/** 話のある候だけを、一年の順（小寒から）に。 */
export const storiesOf = (has: (name: string) => Story | null): Story[] => ORDER.map((k) => has(k.name)).filter((x): x is Story => x != null);
export type Story = { name: string; note: KouNote; art?: string };

export function KouStory({ stories, sekki, start, startView = null, today, onClose }: { stories: readonly Story[]; sekki: Readonly<Record<string, readonly SekkiPart[]>>; start: string; startView?: View; today: string; onClose: () => void }) {
  const [at, setAt] = useState(() => Math.max(0, stories.findIndex((s) => s.name === start)));
  // 本の中の居場所：候のページ・節気の扉・七十二候の糸（12/22 UI 担当の見本）。
  const [view, setView] = useState<View>(startView);
  // 戻る道：候・扉・糸のあいだを移るたびに、いた所を積む（決まりは kouTrail.ts）。
  const [trail, setTrail] = useState<Place[]>([]);
  const sheet = () => document.querySelector<HTMLElement>(".koyomi-story-sheet");
  const toTop = () => sheet()?.scrollTo?.({ top: 0 });
  const here = (): Place => ({ view, at, top: sheet()?.scrollTop ?? 0 });
  const leave = () => setTrail((t) => [...t, here()]);
  const back = () => {
    const p = trail[trail.length - 1];
    if (!p) return;
    setTrail((t) => t.slice(0, -1));
    setView(p.view);
    setAt(p.at);
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => sheet()?.scrollTo?.({ top: p.top })); // 描き直したあとに、離れたときの位置へ
  };
  const notes = Object.fromEntries(stories.map((x) => [x.name, x.note]));
  const artOf = (n: string) => stories.find((x) => x.name === n)?.art;
  const open = (n: string) => {
    const i = stories.findIndex((x) => x.name === n);
    if (i < 0) return;
    if (isBackTo(trail, i)) return back(); // 扉の「〇〇の候 ›」が一つ前の候を指すとき（kouTrail.ts）
    leave();
    setView(null);
    setAt(i);
    toTop();
  };
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const s = stories[at];
  const k = ORDER[kouIndex(s.name)];
  // 一年は巡るので、冬至の終わりの次は小寒の初めへ（話が 1 つだけなら次は無い）。
  const wrap = (i: number) => (i + stories.length) % stories.length;
  const next = stories.length > 1 ? stories[wrap(at + 1)] : undefined;
  const go = (i: number) => {
    if (stories.length < 2) return;
    setAt(wrap(i));
    toTop();
  };
  const show = (v: Exclude<View, null>) => {
    leave();
    setView(v);
    toTop();
  };
  const down = (e: PointerEvent<HTMLElement>) => (swipe.current = { x: e.clientX, y: e.clientY });
  const up = (e: PointerEvent<HTMLElement>) => {
    const s0 = swipe.current;
    swipe.current = null;
    if (!s0) return;
    const dx = e.clientX - s0.x;
    // 横に大きく、縦より大きく動いたときだけめくる（縦に読むスクロールを邪魔しない）。線は指幅の 2 つ分。
    if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(e.clientY - s0.y) * 2) return;
    go(dx < 0 ? at + 1 : at - 1);
  };
  const [scene, ...parts] = s.note.parts;
  const [lead, ...sceneRest] = scene.text.split("\n");

  // 上の糸：候のページはこの候の糸、扉は二十四節気。押すと七十二候の糸へ（目盛り・‹ 節気・「糸」の一字の代わり、12/22）。
  const isIndex = view !== null && "index" in view;
  const backTo = backName(trail, (i) => stories[i].name);
  const bar = isIndex ? <span className="koyomi-head-title">七十二候の糸</span> : view && "door" in view ? (
    <TermBar term={view.door} onOpen={() => show({ index: true, term: view.door })} />
  ) : (
    <KouThreadBar name={s.name} onOpen={(thread) => show({ index: true, thread })} />
  );
  const title = (
    <BackHead backTo={backTo} onBack={back}>
      {bar}
    </BackHead>
  );
  return (
    <ModalSheet title={title} label={isIndex ? "七十二候の糸" : `${s.name}の話`} onClose={onClose} className="koyomi-story-sheet">
      {view && "index" in view ? (
        <KouIndex thread={view.thread ?? null} focusTerm={view.term} onPick={(thread) => setView({ ...view, thread: thread ?? undefined, term: undefined })} current={s.name} today={today} notes={notes} artOf={artOf} onOpen={open} onTerm={(t) => show({ door: t })} />
      ) : view && "door" in view ? (
        <SekkiDoor key={view.door} term={view.door} all={view.all ?? false} parts={sekki[view.door] ?? []} notes={notes} artOf={artOf} onOpen={open} today={today} />
      ) : (
      <article className="koyomi-story" onPointerDown={down} onPointerUp={up} aria-roledescription="めくれる読みもの">
        <header className="koyomi-story-head">
          <Button kind="quiet" className="koyomi-story-up" onClick={() => show({ door: k.term })} aria-label={`${k.term}の扉へ`}>
            {k.term}の{["初候", "次候", "末候"].indexOf(k.part) + 1}つめの候
            <ChevronIcon dir="right" />
          </Button>
          <h2>{s.name}</h2>
          <span>{k.yomi}</span>
          <KouDays days={kouSpan(s.name, today)} today={today} />
        </header>
        {s.note.art && s.art && (
          <figure className="koyomi-story-art">
            <span className="koyomi-story-paper">
              <img src={s.art} alt={s.note.art.alt} width={960} height={640} decoding="async" />
            </span>
          </figure>
        )}
        <section className="koyomi-story-part" data-stage={scene.stage}>
          <h3 className="koyomi-story-title">
            {s.note.head.split(/(?<=、)/).map((t) => (
              <span key={t}>{t}</span>
            ))}
          </h3>
          <p className="koyomi-story-lead">
            {/* 読点のあとだけで折る（真ん中に置いた一行目が「の／角が」のように句の途中で割れないように） */}
            {lead.split(/(?<=、\u200B?)(?!\u200B)/).map((t) => (
              <span key={t}><BookText>{t}</BookText></span>
            ))}
          </p>
          {sceneRest.map((t) => (
            <p key={t}><BookText>{t}</BookText></p>
          ))}
        </section>
        {parts.map((p) => (
          <section key={p.stage} className="koyomi-story-part" data-stage={p.stage}>
            {p.title && <h3 className="koyomi-story-sub">{p.title}</h3>}
            {p.text.split("\n").map((t) =>
              t === VERSE && p.verse ? (
                <blockquote key={t} className="koyomi-story-verse">
                  {p.verse.lines.map((l) => (
                    <span key={l}>{l}</span>
                  ))}
                  <cite>{p.verse.by}</cite>
                </blockquote>
              ) : (
                <p key={t}><BookText>{t}</BookText></p>
              ),
            )}
          </section>
        ))}
        {/* ページの終わり：節気の話への入口 → 暦の小さな話（読みもの）→ 糸の枠 → 次の候 → 資料と注記（たたむ）。12/22 */}
        <SekkiLink name={s.name} sekki={sekki} onTerm={(t) => show({ door: t, all: true })} />
        <OriginTale name={s.name} note={s.note} />
        <ThreadFrame name={s.name} note={s.note} artOf={artOf} onOpen={open} />
        {next && <NextStory next={next} from={s.name} today={today} onGo={() => go(at + 1)} />}
        <StoryColophon note={s.note} />
      </article>
      )}
    </ModalSheet>
  );
}

/** 本文の中で歌を置く行の印（KouPart.verse）。 */
const VERSE = "［歌］";
/** めくる線（px）：指幅の 2 つ分ほど。 */
const SWIPE_MIN = 56;

