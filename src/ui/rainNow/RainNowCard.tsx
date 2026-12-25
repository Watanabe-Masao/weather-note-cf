// 今日の 1日モードの「雨の見込み」(2026-11-18 渡辺さん「天気図や雨予報を移しましょう」)：雨の見込みは選んだ日ではなく
// 「今」のもの（3時間前〜15時間後）なので、今日の 1日モードにだけ出す。いつ上がるか・いつ降り出すかの答えと、今から先の雨の
// 帯（地図の板と同じ RainOutlook）と、「直近の雨雲レーダー」ボタン（2026-11-18 渡辺さんの言葉）。押すと雨の見込みのシート（地図・再生・グラフ）が開く。過去・先の日には出さない
// （その日の雨と取り違えないように）。
import { useMemo } from "react";
import { rainPlace } from "../../../shared/rainNow";
import { radarListSaid } from "../../fetchedSaid";
import { RADAR_LOADING, RADAR_LOST, type RadarSay as RadarWords, radarSay, rainOutlook } from "../../rainRadar";
import { Button, Chip, SectionHead } from "../kit";
import { SaidText } from "../SaidText";
import { useLevels, useRainNow } from "./rainNowData";
import { RainOutlook } from "./RainOutlook";

/**
 * まとめの雨の行の横のチップ（#551、11/29）：「雨雲レーダー：あす 0:00ごろ雨」。行（1 時間ごとの予報）とは出どころを分け、
 * レーダーの言葉はここだけで言う。押すと今と同じく雨の見込みのシート（地図）。
 */
/** 雨雲レーダーの短い言葉（まとめの雨の欄）。場所の対応が無い地点は null。 */
export function useRadarSay(station: string): RadarWords | null {
  const [loaded] = useRainNow(station);
  const data = loaded.s === "ok" ? loaded.data : null;
  const all = useMemo(() => (data ? [...data.frames.filter((f) => f.kind !== "hourly"), ...data.hours] : []), [data]);
  const levels = useLevels(station, all);
  if (!rainPlace(station)) return null;
  return loaded.s === "loading" ? RADAR_LOADING : loaded.s === "failed" ? RADAR_LOST : radarSay(loaded.data, levels);
}

/**
 * まとめの雨の欄の1行：「雨雲レーダー｜11時台に雨の見込み」。下の「時間ごとの予報」と並べて、
 * どの情報源の見通しかを行の頭で言う（11/30：「24時まで雨なし」と「11時台に雨」が別々の場所にあって食い違って見えた）。
 */
export function RadarSay({ station }: { station: string }) {
  const radar = useRadarSay(station);
  if (!radar) return null;
  const said = <SaidText said={radar.said} />;
  return (
    <span className="dd-sum-kv dd-sum-src">
      <span className="dd-sum-k">雨雲レーダー</span>
      <span className="dd-sum-v">{radar.rain ? <b>{said}</b> : said}</span>
    </span>
  );
}

/** 雨雲レーダーを開くボタン（言葉は欄の中の RadarSay に）。 */
export function RadarChip({ onOpen }: { station: string; onOpen: () => void }) {
  return (
    <Chip size="sm" onClick={onOpen}>
      雨雲レーダーを見る
    </Chip>
  );
}

export function RainNowCard({ station, onOpen }: { station: string; onOpen: () => void }) {
  const [loaded] = useRainNow(station);
  if (!rainPlace(station)) return null;
  return (
    <div className="rn-card">
      <SectionHead title="雨の見込み" as="h3">
        <Button size="sm" onClick={onOpen}>
          直近の雨雲レーダー
        </Button>
      </SectionHead>
      {loaded.s === "loading" ? (
        <p className="rn-note"><SaidText said={radarListSaid("loading")} /></p>
      ) : loaded.s === "failed" || !loaded.data.now ? (
        <p className="rn-note"><SaidText said={radarListSaid("failed")} /></p>
      ) : (
        <Say station={station} data={loaded.data} />
      )}
    </div>
  );
}

function Say({ station, data }: { station: string; data: NonNullable<Extract<ReturnType<typeof useRainNow>[0], { s: "ok" }>["data"]> }) {
  const all = useMemo(() => [...data.frames.filter((f) => f.kind !== "hourly"), ...data.hours], [data.frames, data.hours]);
  const levels = useLevels(station, all);
  return <RainOutlook say={rainOutlook({ ...data, now: data.now! }, levels)} />;
}
