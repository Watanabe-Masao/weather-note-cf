// 今日の 1日モードの「雨の見込み」(2026-11-18 渡辺さん「天気図や雨予報を移しましょう」)：雨の見込みは選んだ日ではなく
// 「今」のもの（3時間前〜15時間後）なので、今日の 1日モードにだけ出す。この先1時間・15時間の言葉（地図の板と同じ
// aheadItems）と、「直近の雨雲レーダー」ボタン（2026-11-18 渡辺さんの言葉）。押すと雨の見込みのシート（地図・再生・グラフ）が開く。過去・先の日には出さない
// （その日の雨と取り違えないように）。
import { useMemo } from "react";
import { rainPlace } from "../../../shared/rainNow";
import { Button, Chip, Glyph, SectionHead } from "../kit";
import { aheadItems } from "./RainNowBoard";
import { radarBrief, useLevels, useRainNow } from "./rainNowData";

/**
 * まとめの雨の行の横のチップ（#551、11/29）：「雨雲レーダー：あす 0:00ごろ雨」。行（1 時間ごとの予報）とは出どころを分け、
 * レーダーの言葉はここだけで言う。押すと今と同じく雨の見込みのシート（地図）。
 */
/** 雨雲レーダーの短い言葉（まとめの雨の欄）。場所の対応が無い地点は null。 */
export function useRadarText(station: string): string | null {
  const [loaded] = useRainNow(station);
  const data = loaded.s === "ok" ? loaded.data : null;
  const all = useMemo(() => (data ? [...data.frames.filter((f) => f.kind !== "hourly"), ...data.hours] : []), [data]);
  const levels = useLevels(station, all);
  if (!rainPlace(station)) return null;
  return loaded.s === "loading" ? "読み込み中" : loaded.s === "failed" ? "取れず" : radarBrief(loaded.data.now, loaded.data.frames, loaded.data.hours, levels);
}

/**
 * まとめの雨の欄の1行：「雨雲レーダー｜11時台に雨の見込み」。下の「時間ごとの予報」と並べて、
 * どの情報源の見通しかを行の頭で言う（11/30：「24時まで雨なし」と「11時台に雨」が別々の場所にあって食い違って見えた）。
 */
export function RadarSay({ station }: { station: string }) {
  const text = useRadarText(station);
  if (!text) return null;
  return (
    <span className="dd-sum-kv dd-sum-src">
      <span className="dd-sum-k">雨雲レーダー</span>
      <span className="dd-sum-v">{/雨$/.test(text) && text !== "いま雨" ? <b>{text}の見込み</b> : text === "いま雨" ? <b>{text}</b> : text}</span>
    </span>
  );
}

/**
 * まとめのいちばん上の1行：雨雲レーダーが雨を見込むとき（いま雨・このあと雨）だけ出す。押すと雨雲レーダー。
 * 雨なし・読み込み中・取れずのときは出さない（雨の欄の行が言う）。
 */
export function RadarAlert({ station, onOpen }: { station: string; onOpen: () => void }) {
  const text = useRadarText(station);
  if (!text || !/雨$/.test(text)) return null;
  return (
    <Button kind="quiet" className="dd-alert" onClick={onOpen} aria-label={`雨雲レーダーでは、${text}${text === "いま雨" ? "" : "の見込み"}。押すと雨雲レーダー`}>
      <span>
        雨雲レーダーでは、<b>{text === "いま雨" ? text : `${text}の見込み`}</b>
      </span>
      <Glyph name="next" />
    </Button>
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
        <p className="rn-note">読んでいます…</p>
      ) : loaded.s === "failed" || !loaded.data.now ? (
        <p className="rn-note">雨雲の一覧が取れませんでした（雨がないという意味ではありません）。</p>
      ) : (
        <Say station={station} data={loaded.data} />
      )}
    </div>
  );
}

function Say({ station, data }: { station: string; data: NonNullable<Extract<ReturnType<typeof useRainNow>[0], { s: "ok" }>["data"]> }) {
  const all = useMemo(() => [...data.frames.filter((f) => f.kind !== "hourly"), ...data.hours], [data.frames, data.hours]);
  const levels = useLevels(station, all);
  const items = aheadItems(data.now!, data.frames, data.hours, levels);
  // 1時間と15時間の2枚だけ（板と同じ並び。こまの詳しい言葉は地図の板で）
  const one = items.find((x) => x.label !== "この先15時間") ?? null;
  const long = items.find((x) => x.label === "この先15時間") ?? null;
  return (
    <div className="rn-say">
      {[one, long].filter(Boolean).map((it) => (
        <div key={it!.label} className="rn-say-item">
          <small>{it!.label}</small>
          <b>{it!.value}</b>
          {it!.sub && <span>{it!.sub}</span>}
        </div>
      ))}
    </div>
  );
}
