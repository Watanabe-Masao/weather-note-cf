// 挿絵（きのうの振り返り、docs/lookback.md 3 章）：仮説の節の考えを、絵にした物。図の役が、決まった部品（形と種類）だけで描く。
// ここは、記事が持つ部品をそのまま並べるだけ（座標も字も作らない・直さない）。色・線・字の大きさは、種類（クラス）から css が決める。
// 上から見た地図（map-sea・land）は、送る道具が海岸線から描いた下絵。地図がある絵には、地図の出どころを添える。
// 記録（rec-、実線）と考え（idea・warm・cold、点線と模様）の見分けと、断りの文は、絵の側でなくここが毎回同じ形で出す。
import { LOOKBACK_SKETCH_W, type LookbackSketch } from "../../../shared/lookback";
import { LOOKBACK_WORDS as W } from "./words";

export function SketchFig({ sketch }: { sketch: LookbackSketch }) {
  return (
    <figure className="lb-sketch">
      <p className="lb-key">
        <span>
          <i className="lb-sk-key rec" />
          {W.sketchRec}
        </span>
        <span>
          <i className="lb-sk-key idea" />
          {W.sketchIdea}
        </span>
      </p>
      <svg className="lb-fig" viewBox={`0 0 ${LOOKBACK_SKETCH_W} ${sketch.h}`} role="img" aria-label={sketch.alt}>
        <defs>
          <pattern id="lb-sk-warm" width={8} height={8} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect className="lb-sk-pat warm" width={8} height={8} />
            <line className="lb-sk-pat warm-mark" x1={0} y1={0} x2={0} y2={8} />
          </pattern>
          <pattern id="lb-sk-cold" width={8} height={8} patternUnits="userSpaceOnUse">
            <rect className="lb-sk-pat cold" width={8} height={8} />
            <circle className="lb-sk-pat cold-mark" cx={2} cy={2} r={1} />
          </pattern>
        </defs>
        {sketch.items.map((it, i) => {
          const c = `lb-sk ${it.c}`;
          if (it.t === "path") return <path key={i} className={c} d={it.d} />;
          if (it.t === "rect") return <rect key={i} className={c} x={it.x} y={it.y} width={it.w} height={it.h} rx={it.r} />;
          if (it.t === "circle") return <circle key={i} className={c} cx={it.x} cy={it.y} r={it.r} />;
          if (it.t === "line") return <line key={i} className={c} x1={it.x1} y1={it.y1} x2={it.x2} y2={it.y2} />;
          return (
            <text key={i} className={c} x={it.x} y={it.y} textAnchor={it.a}>
              {it.s}
            </text>
          );
        })}
      </svg>
      {sketch.notes?.map((t) => (
        <p key={t} className="lb-sk-note">
          {t}
        </p>
      ))}
      <figcaption className="lb-fig-note">
        {W.sketchNote}
        {sketch.items.some((it) => it.c === "land") ? W.sketchMap : ""}
      </figcaption>
    </figure>
  );
}
