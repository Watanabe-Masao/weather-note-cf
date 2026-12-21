// 決まり：docs/koyomi.md（役目・立ち振る舞い・中身の選び方）。
// 見出しの下の 1 行（11/29 見本 B の「どこの天気か」と、12/21 渡辺さんの「暦」）。
// 左：どこの天気か（押すと設定）。右：今の節気（押すと暦のカレンダー）。暦は日付だけで決まり、地点によらない。
// 重さは添え書き（12/21 アートディレクター役：この行は場所を言う行。太字が「高知」と 2 つ並ぶと目が割れる。渡辺さんが軽い形を選んだ）。
// 暦の季節（仲冬など）はシートの中で「暦の上では」を付けて言う。ここは節気の名前だけ（気象の季節と混ざらない）。
// 季節の差し色はここに持ち込まない（UI 担当 12/21）。
import { useMemo, useState } from "react";
import { KoyomiIcon, PinIcon } from "../ui/icons";
import { KoyomiSheet } from "../ui/lazyScreens";
import { koyomiNow } from "./koyomiNow";
import type { Where } from "../../shared/dayParts";
import "./koyomi.css";

export function HeadLine({ placeName, station, today, onPlace }: { placeName: string; station: Where; today: string; onPlace: () => void }) {
  const now = useMemo(() => koyomiNow(today), [today]);
  const [open, setOpen] = useState(false);
  // 「高知の天気」のすぐ右なので、節気の名前だけだと天気（大雪＝おおゆき）に読める（12/21 渡辺さん）。前に「二十四節気」と言う。
  const label = now.kind === "ok" ? (now.onDay ? `今日から${now.term.ja}` : now.term.ja) : null;
  return (
    <div className="head-line">
      <button type="button" className="place-line" onClick={onPlace} aria-label={`${placeName}の天気。地点を変えるには設定を開く`}>
        <PinIcon />
        <b>{placeName}</b>の天気
      </button>
      {label && (
        <button type="button" className="koyomi-line" onClick={() => setOpen(true)} aria-label={`二十四節気、${label}。暦のカレンダーを開く`}>
          <KoyomiIcon />
          <span className="koyomi-line-kind">二十四節気</span>
          <span className="koyomi-line-text">{label}</span>
          <span className="koyomi-line-go" aria-hidden>›</span>
        </button>
      )}
      {open && <KoyomiSheet today={today} station={station} placeName={placeName} onClose={() => setOpen(false)} />}
    </div>
  );
}
