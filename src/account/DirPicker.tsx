// 写した方位を手で直す（空の写真「アプリで撮る」、2026-11-29。見本の ④）。円をなぞるか、16 方位のボタンで選ぶ。
// センサーの方位は点線で残して見せる（直しても、センサーの値は消さずに送る）。

import { useRef } from "react";
import { Chip } from "../ui/kit";
import { compass16 } from "./exif";

const DIRS16 = ["北", "北北東", "北東", "東北東", "東", "東南東", "南東", "南南東", "南", "南南西", "南西", "西南西", "西", "西北西", "北西", "北北西"];
const RAD = Math.PI / 180;
const norm = (d: number) => ((Math.round(d) % 360) + 360) % 360;

export function DirPicker({ value, sensor, onChange }: { value: number; sensor: number | null; onChange: (deg: number) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef(false);
  const at = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const x = e.clientX - r.left - r.width / 2;
    const y = e.clientY - r.top - r.height / 2;
    onChange(norm(Math.atan2(x, -y) / RAD));
  };
  const hand = (deg: number, len: number) => ({ x2: Math.sin(deg * RAD) * len, y2: -Math.cos(deg * RAD) * len });
  return (
    <div className="dp">
      <svg
        ref={svg}
        className="dp-dial"
        viewBox="-110 -110 220 220"
        role="slider"
        aria-label="写した方位"
        aria-valuemin={0}
        aria-valuemax={359}
        aria-valuenow={value}
        aria-valuetext={`${compass16(value)} ${value}°`}
        onPointerDown={(e) => {
          drag.current = true;
          svg.current!.setPointerCapture(e.pointerId);
          at(e);
        }}
        onPointerMove={(e) => drag.current && at(e)}
        onPointerUp={() => (drag.current = false)}
      >
        <circle r="100" className="dp-face" />
        {DIRS16.map((d, i) =>
          i % 2 === 0 ? (
            <text key={d} x={Math.sin(i * 22.5 * RAD) * (i % 4 === 0 ? 82 : 86)} y={-Math.cos(i * 22.5 * RAD) * (i % 4 === 0 ? 82 : 86) + 4} textAnchor="middle" className={i % 4 === 0 ? "dp-main" : "dp-sub"}>
              {d}
            </text>
          ) : null,
        )}
        {sensor != null && <line x1="0" y1="0" {...hand(sensor, 64)} className="dp-sensor" />}
        <line x1="0" y1="0" {...hand(value, 70)} className="dp-hand" />
        <circle r="5" className="dp-pin" />
      </svg>
      <p className="dp-value">
        {compass16(value)} {value}°
      </p>
      {sensor != null && <p className="set-help dp-legend">点線：センサー（{compass16(sensor)} {Math.round(sensor)}°）　線：直した方位</p>}
      <div className="dp-chips" role="group" aria-label="16 方位">
        {DIRS16.map((d, i) => (
          <Chip key={d} on={compass16(value) === d} onClick={() => onChange(i * 22.5)}>
            {d}
          </Chip>
        ))}
      </div>
    </div>
  );
}
