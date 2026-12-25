// 日照の図の下の「明るさと空」：10 分ごとの空の色と明るさの段の帯、拡大の札、選んだ時刻の言葉。
import { type ReactNode, useRef, useState } from "react";
import { luminanceText, SKY_STEPS, type SkyColour, stepTime } from "../../../shared/sky";
import { LIGHT_LEVELS } from "../../design/tokens";
import { BRIGHTNESS_LEVELS, brightnessLevel, luxText, stepOutFeel, usualText } from "../../../shared/brightness";
import { InfoNote } from "../kit";

/** One hour of sky as a cell: the 10-minute colours left to right, the zenith above the horizon. */
const skyFill = (steps: SkyColour[]) => ({
  top: `linear-gradient(90deg, ${steps.map((s) => s.zenith).join(", ")})`,
  bottom: `linear-gradient(90deg, ${steps.map((s) => s.horizon).join(", ")})`,
});
/** The level line under an hour: each 10 minutes in its felt level's colour (hard steps). */
const levelFill = (steps: SkyColour[]) =>
  `linear-gradient(90deg, ${steps
    .map((s, k) => {
      const c = LIGHT_LEVELS[Math.min(5, Math.floor(s.index))];
      return `${c} ${((k / steps.length) * 100).toFixed(2)}% ${(((k + 1) / steps.length) * 100).toFixed(2)}%`;
    })
    .join(", ")})`;

/** Width of the 拡大 card (px). */
const ZOOM_W = 264;

/**
 * 明るさと空 under the 日差し graph (one strip, 2026-11-13): each hour as the sky's colour (schematic,
 * shared/sky.ts) in six 10-minute steps — how light it is follows the felt brightness — over a thin
 * line in the six levels' colours, so the levels stay readable. The cells sit under the graph's hours
 * (same side margins as the plot). The strip can be traced with a finger: a card above it enlarges
 * the hour, 10 minutes at a time. Nothing here is text to select: no loupe or copy menu.
 */
/**
 * 選んでいる時刻の、明るさ・外に出たとき・空を言葉で（日ごとに1行、2026-11-18）。帯の色の説明なので帯の下に置く。
 * 行の数は日の数で決まり、時刻を動かしても高さは変わらない（言葉は1行に収め、入らなければ折り返さず省く）。
 */
export function LightWords({ rows, ratio, time }: { rows: { key: string; day: string; light: number | null | undefined; sky: SkyColour | null }[]; ratio: string; time: string }) {
  return (
    <div className="light-words" aria-live="polite">
      <small className="light-words-head">
        {time}　明るさ・外に出たとき・空{ratio ? `（明るさは比較の${ratio}）` : ""}
      </small>
      {rows.map((r) => (
        <p key={r.key} className="light-words-row">
          <b>{r.day}</b>
          <span>{r.light == null ? "—" : brightnessLevel(r.light).label}</span>
          <span>{stepOutFeel(r.light) ?? "—"}</span>
          <SkyWord s={r.sky} />
        </p>
      ))}
    </div>
  );
}

export function LightStrip({
  words,
  hasOther,
  skyMain,
  skyOther,
  shownHour,
  step,
  onPick,
  usual,
}: {
  hasOther: boolean;
  skyMain: (SkyColour[] | null)[];
  skyOther: (SkyColour[] | null)[] | null;
  shownHour: number;
  step: number | null;
  onPick: (hour: number, step: number) => void;
  usual: { main: number | null; other: number | null };
  words: ReactNode;
}) {
  // The enlarged hour: while tracing ("trace"), or left open by a tap ("tap", closed with ×).
  const [zoom, setZoom] = useState<null | "trace" | "tap">(null);
  const [at, setAt] = useState(0); // the finger's place across the cells, 0–1
  const area = useRef<HTMLDivElement>(null);
  const press = useRef<{ x: number; moved: boolean } | null>(null);
  const pick = (clientX: number) => {
    const box = area.current?.getBoundingClientRect();
    if (!box || box.width <= 0) return;
    const f = Math.min(0.9999, Math.max(0, (clientX - box.left) / box.width));
    const t = Math.floor(f * 24 * SKY_STEPS);
    setAt(f);
    onPick(Math.floor(t / SKY_STEPS) + 1, t % SKY_STEPS);
  };
  const end = () => {
    const p = press.current;
    press.current = null;
    setZoom(p && !p.moved ? "tap" : null);
  };
  const shownStep = step ?? 3;
  const hourSky = skyMain[shownHour - 1];
  const width = area.current?.getBoundingClientRect().width ?? 0;
  const left = Math.max(0, Math.min(width - ZOOM_W, at * width - ZOOM_W / 2));
  const otherSky = hasOther ? skyOther?.[shownHour - 1] : null;
  // The target's hour, and the comparison day's same hour under it, so the two read side by side.
  const zoomDays = hourSky?.[shownStep]
    ? [{ label: "対象", steps: hourSky }, ...(otherSky?.[shownStep] ? [{ label: "比較", steps: otherSky }] : [])]
    : [];

  const row = (label: string, skies: (SkyColour[] | null)[]) => (
    <div className="light-row">
      <span className="light-row-label">{label}</span>
      <div className="light-cells sky" role="img" aria-label={`${label}の明るさと空の色（1時間ごと）`}>
        {Array.from({ length: 24 }, (_, i) => {
          const s = skies[i];
          const fill = s ? skyFill(s) : null;
          return (
            <i key={i} className={`${i + 1 === shownHour ? "on" : ""}${s ? "" : " none"}`}>
              {fill && s && (
                <>
                  <b style={{ background: fill.top }} />
                  <b style={{ background: fill.bottom }} />
                  <u style={{ background: levelFill(s) }} />
                </>
              )}
            </i>
          );
        })}
      </div>
    </div>
  );
  return (
    <div className="light-strip">
      <span className="light-title">
        明るさと空
        {usual.main != null || usual.other != null ? (
          <small>
            {/* 太陽が 3°以上の時間（日照のありうる時間、shared/brightness.ts）。8つの区分の「昼前・昼過ぎ」と別物なので「昼」と呼ばない（2026-11-30）。 */}
            {" "}日差しのある時間は {usualText(usual.main)}{hasOther ? `・比較は ${usualText(usual.other)}` : ""}
          </small>
        ) : null}
      </span>
      <div className="light-rows">
        <div
          ref={area}
          className="light-trace on"
          onPointerDown={(e) => {
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              /* capture is a nicety */
            }
            press.current = { x: e.clientX, moved: false };
            setZoom("trace");
            pick(e.clientX);
          }}
          onPointerMove={(e) => {
            const p = press.current;
            if (!p) return;
            if (Math.abs(e.clientX - p.x) > 4) p.moved = true;
            pick(e.clientX);
          }}
          onPointerUp={end}
          onPointerCancel={() => {
            press.current = null;
            setZoom(null);
          }}
          onContextMenu={(e) => e.preventDefault()}
        />
        {row("対象", skyMain)}
        {hasOther && skyOther && row("比較", skyOther)}
        {zoom && zoomDays.length > 0 && (
          <div className="sky-zoom" role="group" aria-label={`${stepTime(shownHour, 0)}〜${shownHour}:00の明るさと空（拡大）`} style={{ left: `calc(${left}px + var(--plot-left))` }}>
            <div className="sky-zoom-head">
              <b>
                {stepTime(shownHour, 0)}〜{shownHour}:00
              </b>
              <small>雲は1時間の値</small>
            </div>
            {zoomDays.map(({ label, steps }, d) => {
              const cur = steps[shownStep];
              return (
                <div key={label} className="sky-zoom-day">
                  <div className="sky-zoom-steps" role="img" aria-label={`${label}の10分ごとの空`}>
                    {steps.map((s, k) => (
                      <span key={k} className={k === shownStep ? "on" : undefined}>
                        <i style={{ background: `linear-gradient(180deg, ${s.zenith}, ${s.horizon})` }} />
                        <u style={{ background: LIGHT_LEVELS[Math.min(5, Math.floor(s.index))] }} />
                        {d === zoomDays.length - 1 && <small>{stepTime(shownHour, k)}</small>}
                      </span>
                    ))}
                  </div>
                  <div className="sky-zoom-now">
                    <b>
                      {zoomDays.length > 1 && <em>{label}</em>}
                      {stepTime(shownHour, shownStep)}　{cur.word}
                    </b>
                    <small>
                      太陽 {cur.altitude > 0 ? "+" : ""}
                      {Math.round(cur.altitude)}°
                    </small>
                  </div>
                  <div className="sky-zoom-light">
                    地上 {brightnessLevel(cur.index).label}（{luxText(cur.lux)}）・空 {luminanceText(cur.skyLuminance)}
                  </div>
                </div>
              );
            })}
            {zoom === "tap" && (
              <button className="sky-zoom-close" onClick={() => setZoom(null)} aria-label="拡大を閉じる">
                ×
              </button>
            )}
          </div>
        )}
      </div>
      {words}
      <p className="light-legend">
        {BRIGHTNESS_LEVELS.map((l, i) => (
          <span key={l.id}>
            <i style={{ background: LIGHT_LEVELS[i] }} />
            {l.label}
          </span>
        ))}
      </p>
      <InfoNote
        className="light-note"
        more={
          <>
            太陽の高さ（10分ごと）と、その時間の日照・降水から描いたもので、写真や実測ではありません。色の明るさは空の見かけの明るさで、夜は周りの様子（設定）に応じた街の明かりで明るく見えます。下の細い線は地上の明るさの段。「いつも」は手前7日の同じ時間。「外に出たとき」は、室内（約500lx）に慣れた目で外に出た直後の感じ方です。
          </>
        }
      >
        空の色は模式です。なぞると10分ごとに拡大。
      </InfoNote>
    </div>
  );
}

/** The sky's word with a small swatch (zenith over horizon). */
function SkyWord({ s }: { s: SkyColour | null }) {
  if (!s) return <>—</>;
  return (
    <span className="sky-word">
      <i style={{ background: `linear-gradient(180deg, ${s.zenith}, ${s.horizon})` }} aria-hidden="true" />
      {s.word}
    </span>
  );
}
