// 七十二候の「候の話」（kouNotes.ts）を読みもののページとして開く（12/22 渡辺さん「進めて磨きをかけて」、UI 担当の見本
// koyomi-head/候の話_見本_読みもの_navy.png）。決まり：docs/koyomi.md 3b。
// - 輪のシートの下に「押せる行」（小さな丸い挿絵・節気と候・始まる日・名前と読み・›）。押すとシートの上にもう 1 枚開く。
// - 上に 72 候の細い目盛りとこの候の点（一年のどこの話か）。題は真ん中に縦に積む（節気 候／名前／読み）。
// - 挿絵 → 一行目（情景の最初の一文を持ち上げる。新しい言い方は作らない）→ 段 → 線と「暦の小さな話」（文化・歴史）→ 暮らし。
// - 横に指を滑らせると前後の話へめくれる。下に次の話の札。話の無い候へはめくらない（出せる話だけ）。
import { type PointerEvent, useRef, useState } from "react";
import { ChevronIcon } from "../ui/icons";
import { Button } from "../ui/kit";
import { ModalSheet } from "../ui/ModalSheet";
import { kouOf } from "./kou";
import { kouIndex, kouSpan, kouStart, ORDER, wrapKou } from "./kouOrder";
import { KouDays, KouStrip } from "./KouStrip";
import { SekkiDoor, StoryColophon, ThreadFrame } from "./KouBook";
import { KouIndex } from "./KouIndex";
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

export function KouStory({ stories, sekki, start, today, onClose }: { stories: readonly Story[]; sekki: Readonly<Record<string, readonly SekkiPart[]>>; start: string; today: string; onClose: () => void }) {
  const [at, setAt] = useState(() => Math.max(0, stories.findIndex((s) => s.name === start)));
  // 本の中の居場所：候のページ・節気の扉・七十二候の糸（12/22 UI 担当の見本）。
  const [view, setView] = useState<{ door: string; all?: boolean } | "index" | null>(null);
  const notes = Object.fromEntries(stories.map((x) => [x.name, x.note]));
  const artOf = (n: string) => stories.find((x) => x.name === n)?.art;
  const open = (n: string) => {
    const i = stories.findIndex((x) => x.name === n);
    if (i < 0) return;
    setView(null);
    setAt(i);
    document.querySelector(".koyomi-story-sheet")?.scrollTo?.({ top: 0 });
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
    document.querySelector(".koyomi-story-sheet")?.scrollTo?.({ top: 0 });
  };
  const show = (v: { door: string; all?: boolean } | "index") => {
    setView(v);
    document.querySelector(".koyomi-story-sheet")?.scrollTo?.({ top: 0 });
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

  const nav = (
    <nav className="koyomi-story-nav">
      {view === null ? (
        <Button kind="quiet" onClick={() => show({ door: k.term })}>
          <ChevronIcon dir="left" /> {k.term}
        </Button>
      ) : view !== "index" ? (
        <Button kind="quiet" onClick={() => show("index")}>
          <ChevronIcon dir="left" /> 糸
        </Button>
      ) : (
        <span />
      )}
      {view !== "index" && (
        <Button kind="quiet" onClick={() => show("index")}>
          糸
        </Button>
      )}
    </nav>
  );
  const title = view === "index" ? "七十二候の糸" : <KouStrip index={kouIndex(s.name)} />;
  return (
    <ModalSheet title={title} label={view === "index" ? "七十二候の糸" : `${s.name}の話`} onClose={onClose} className="koyomi-story-sheet">
      {nav}
      {view === "index" ? (
        <KouIndex current={s.name} today={today} notes={notes} artOf={artOf} onOpen={open} onTerm={(t) => show({ door: t })} />
      ) : view ? (
        <SekkiDoor key={view.door} term={view.door} all={view.all ?? false} parts={sekki[view.door] ?? []} notes={notes} artOf={artOf} onOpen={open} />
      ) : (
      <article className="koyomi-story" onPointerDown={down} onPointerUp={up} aria-roledescription="めくれる読みもの">
        <header className="koyomi-story-head">
          <small>
            {k.term}の{["初候", "次候", "末候"].indexOf(k.part) + 1}つめの候
          </small>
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
            {lead.split(/(?<=、)/).map((t) => (
              <span key={t}>{t}</span>
            ))}
          </p>
          {sceneRest.map((t) => (
            <p key={t}>{t}</p>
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
                <p key={t}>{t}</p>
              ),
            )}
          </section>
        ))}
        {/* ページの終わり：糸の枠 → 暦の小さな話・資料・注記 → 次の候（本の順）。余白で閉じる。 */}
        <SekkiLink name={s.name} sekki={sekki} onTerm={(t) => show({ door: t, all: true })} />
        <ThreadFrame name={s.name} note={s.note} artOf={artOf} onOpen={open} />
        <StoryColophon note={s.note} />
        {next && (
          <Button kind="quiet" className="koyomi-story-next" onClick={() => go(at + 1)}>
            {next.art && <img src={next.art} alt="" width={40} height={40} />}
            <span>
              <small>
                {wrapKou(kouIndex(next.name) - kouIndex(s.name)) === 1 ? "次の候" : "次の話"}　{md(kouSpan(next.name, today)[0] ?? today)}から
              </small>
              <b>
                {next.name}（{ORDER[kouIndex(next.name)].term}）
              </b>
            </span>
            <ChevronIcon dir="right" />
          </Button>
        )}
      </article>
      )}
    </ModalSheet>
  );
}

/** 本文の中で歌を置く行の印（KouPart.verse）。 */
const VERSE = "［歌］";
/** めくる線（px）：指幅の 2 つ分ほど。 */
const SWIPE_MIN = 56;
