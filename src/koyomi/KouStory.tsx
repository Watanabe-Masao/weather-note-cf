// 七十二候の「候の話」（kouNotes.ts）を読みもののページとして開く（12/22 渡辺さん「進めて磨きをかけて」、UI 担当の見本
// koyomi-head/候の話_見本_読みもの_navy.png）。決まり：docs/koyomi.md 3b。
// - 輪のシートの下に「押せる行」（小さな丸い挿絵・節気と候・始まる日・名前と読み・›）。押すとシートの上にもう 1 枚開く。
// - 上に 72 候の細い目盛りとこの候の点（一年のどこの話か）。題は真ん中に縦に積む（節気 候／名前／読み）。
// - 挿絵 → 一行目（情景の最初の一文を持ち上げる。新しい言い方は作らない）→ 段 → 線と「暦の小さな話」（文化・歴史）→ 暮らし。
// - 横に指を滑らせると前後の話へめくれる。下に次の話の札。話の無い候へはめくらない（出せる話だけ）。
import { type PointerEvent, useRef, useState } from "react";
import { addDays } from "../../shared/dates";
import { ChevronIcon } from "../ui/icons";
import { Button } from "../ui/kit";
import { ModalSheet } from "../ui/ModalSheet";
import { KOU, KOU_PART, kouOf } from "./kou";
import type { KouNote, KouPart } from "./kouNotes";

/** 小寒 初候 から数えた候の番号（0〜71）。 */
const ORDER = Object.entries(KOU).flatMap(([term, t]) => t.map(([name, yomi], i) => ({ term, part: KOU_PART[i], name, yomi })));
export const kouIndex = (name: string) => ORDER.findIndex((k) => k.name === name);
/** 候の番号の差を 0〜71 に（大雪 末候の次は小寒 初候）。 */
const wrapKou = (d: number) => (d + ORDER.length) % ORDER.length;

/** その日を含む候の始まる日（さかのぼって候が替わる所。候は 4〜6 日）。 */
export function kouStart(day: string): string {
  const name = kouOf(day).name;
  let d = day;
  for (let i = 0; i < 7 && kouOf(addDays(d, -1)).name === name; i++) d = addDays(d, -1);
  return d;
}
/** その名前の候の日々（today から半年以内の分）。候は 5° ごとなので、番号の差 × 5 日で見当をつけ、前後を探す。 */
export function kouSpan(name: string, today: string): string[] {
  const diff = ((((kouIndex(name) - kouIndex(kouOf(today).name)) % ORDER.length) + ORDER.length + ORDER.length / 2) % ORDER.length) - ORDER.length / 2;
  const guess = addDays(today, diff * DAYS_PER_KOU);
  const days: string[] = [];
  for (let i = -SEARCH; i <= SEARCH; i++) {
    const d = addDays(guess, i);
    if (kouOf(d).name === name) days.push(d);
  }
  return days;
}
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

/** 72 候の細い目盛りと、この候の点と節気の名前。節気の始まり（初候）は少し長い。 */
function KouStrip({ index }: { index: number }) {
  const W = 288;
  const step = W / 71;
  const x = index * step;
  return (
    <svg className="koyomi-kou-strip" viewBox={`-4 0 ${W + 8} 28`} aria-hidden>
      {ORDER.map((k, i) => (
        <line key={k.name} x1={i * step} x2={i * step} y1={k.part === "初候" ? 3 : 5} y2={11} />
      ))}
      <circle cx={x} cy={7} r={3.5} className="koyomi-kou-strip-dot" />
      <text x={x} y={25} textAnchor="middle">
        {ORDER[index].term}
      </text>
    </svg>
  );
}

/** この候の日々：日ごとの点（過ぎた日・今日・これから）と始まりと終わりの日。今日がこの候の中のときだけ今日の点。 */
function KouDays({ days, today }: { days: readonly string[]; today: string }) {
  if (!days.length) return null;
  const inside = days.includes(today);
  const label = inside ? `この候の${days.indexOf(today) + 1}日目（${days.length}日のうち）` : `${md(days[0])}から${days.length}日`;
  return (
    <p className="koyomi-story-days" aria-label={label}>
      <span aria-hidden>
        {days.map((d) => (
          <i key={d} data-when={d < today ? "past" : d === today ? "today" : "ahead"} />
        ))}
      </span>
      <small>
        {md(days[0])}–{md(days[days.length - 1])}
      </small>
    </p>
  );
}

/** 話のある候だけを、一年の順（小寒から）に。 */
export const storiesOf = (has: (name: string) => Story | null): Story[] => ORDER.map((k) => has(k.name)).filter((x): x is Story => x != null);
export type Story = { name: string; note: KouNote; art?: string };

export function KouStory({ stories, start, today, onClose }: { stories: readonly Story[]; start: string; today: string; onClose: () => void }) {
  const [at, setAt] = useState(() => Math.max(0, stories.findIndex((s) => s.name === start)));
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

  return (
    <ModalSheet title={<KouStrip index={kouIndex(s.name)} />} label={`${s.name}の話`} onClose={onClose} className="koyomi-story-sheet">
      <article className="koyomi-story" onPointerDown={down} onPointerUp={up} aria-roledescription="めくれる読みもの">
        <header className="koyomi-story-head">
          <small>
            {k.term}　{k.part}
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
            <figcaption>挿絵：{s.note.art.credit}</figcaption>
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
        {/* 段の並び：…文化・歴史 → 暦の小さな話（由来の囲み）→ 暮らし */}
        {[...parts.filter((p) => p.stage !== "暮らし"), ORIGIN, ...parts.filter((p) => p.stage === "暮らし")].map((p) =>
          p === ORIGIN ? (
            <section key="origin" className="koyomi-story-part koyomi-story-origin">
              <h3>暦の小さな話</h3>
              {s.note.origin.text.split("\n").map((t) => (
                <p key={t}>{t}</p>
              ))}
            </section>
          ) : (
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
          ),
        )}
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
    </ModalSheet>
  );
}

/** 見当に使う一つの候の日数（本当は 365.24 ÷ 72 ≒ 5.07 日）と、見当の日から探す幅（半年離れても 5 日ほどのずれ＋候の日数）。 */
const DAYS_PER_KOU = 5;
const SEARCH = 12;
/** 本文の中で歌を置く行の印（KouPart.verse）。 */
const VERSE = "［歌］";
/** 段の並びの中で「暦の小さな話」の囲みを置く場所の印。 */
const ORIGIN: KouPart = { stage: "文化・歴史", text: "", sources: [] };
/** めくる線（px）：指幅の 2 つ分ほど。 */
const SWIPE_MIN = 56;
