// 1日の要約（比べる日が無いとき、2026-12-01 渡辺さん「見にくいのと情報提供不足」、見本は UI の参考。形はデザインシステムに従う）：
// まとめ（浮いた面：天気・出どころ・最高と最低・要約の文）→ 項目ごと（まとめの6行）→ 気温の比べ（［最高｜最低］のチップで切り替え、
// 沈んだ面）→ 時間帯 → 時間ごと → その日の値（グラフの読み取りと同じ表）。
// 数字はどれも表と同じ日の値と、要約の文と同じ計算（shared/insights）から。新しい天気の値は作らない。
// 気温の順位（見本の直近1週間・1か月・3か月）は、データの選び方の土台ができてから。入れるときは、この比べと同じ切り替えに連動させる（12/1 渡辺さん）。
import { useState, type ReactNode } from "react";
import { addDays, jstToday } from "../../shared/dates";
import { weekdayOf } from "../../shared/holidays";
import { aheadOf, trendOf } from "../../shared/insights/month";
import { P } from "../../shared/insights/params";
import { diff } from "../../shared/insights/words";
import type { WeatherRow } from "../../shared/types";
import { dayInputOf } from "../data/insightInput";
import type { WeatherStore } from "../data/store";
import { dateLabel, formatValue, num } from "../design/format";
import { DATA } from "../design/tokens";
import { dayText } from "../sourceTag";
import { Badge, BarSample, Chip, confidenceOfRow, GraphReadout, type Kind, LineSample, type ReadoutRow, SectionHead } from "./kit";
import { MiniDayChart } from "./MiniDayChart";
import { PartsWeather } from "./PartsWeather";
import { TyphoonTag } from "./TyphoonTag";
import { useSummaryLines } from "./useSummaryLines";
import { DayWeatherIcon } from "./WeatherIcon";

/** 差の書き方：+3.0 ／ −1.2 ／ ±0.0（丸めた値どうしの差、DS-08）。 */
const signedText = (d: number) => `${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.abs(d).toFixed(1)}`;

type Key = "max" | "min";
const NAME: Record<Key, string> = { max: "最高気温", min: "最低気温" };

export function DayOne({
  store,
  station,
  date,
  row,
  word,
  kind,
  comment,
  estimated,
  hours,
  typhoonButton,
}: {
  store: WeatherStore | null;
  station: string;
  date: string;
  row: WeatherRow | null;
  word: string;
  kind: string;
  comment: string[];
  estimated: boolean;
  hours: WeatherRow[] | null;
  typhoonButton: ReactNode;
}) {
  const today = jstToday();
  const isToday = date === today;
  const fc = row?.type === "forecast";
  const v = (k: string, unit: string) => (row ? dayText(row, k, formatValue(row[k], unit)) : "—");
  const [key, setKey] = useState<Key>("max");

  // 項目ごとの大事な所（1日のまとめの6行と同じ、12/1 渡辺さん「各項目のより重要な部分を入れるイメージで」）。
  const lines = useSummaryLines(store, station, date, today, { saysNextMorning: false, air: true }).filter((l) => l.text);

  // 気温の比べ（要約の文と同じ計算、選んだ方の気温で）。
  const x = dayInputOf(store, station, date, today, null);
  const own = num(row?.[key]);
  const cmp: { k: string; v: number | null; d?: string }[] = [];
  if (own != null) {
    const back = (r: WeatherRow | null) => {
      const q = num(r?.[key]);
      return q == null ? null : diff(own, q);
    };
    cmp.push({ k: isToday ? "昨日" : "1日前", v: back(x.prev) });
    cmp.push({ k: `${isToday ? "先週" : "1週前"}${x.prevWeek ? `の${weekdayOf(x.prevWeek.date)}曜` : ""}`, v: back(x.prevWeek) });
    const before = x.before.filter((r) => num(r[key]) != null);
    const t = before.length >= P.month.minDays ? trendOf(before, own, key) : null;
    cmp.push(
      !t
        ? { k: "この1か月の流れ", v: null, d: "前の30日がそろっていない" }
        : t.clear
          ? { k: "この1か月の流れ", v: t.off, d: `流れは1週間に ${signedText(t.perWeek)}℃` }
          : { k: "この1か月の流れ", v: null, d: "はっきりした上がり下がりは無い" },
    );
  }
  const limit = addDays(today, P.month.aheadDays);
  const after = x.after.filter((r) => num(r[key]) != null && (r.type !== "forecast" || r.date <= limit));
  const ahead = own != null ? aheadOf(date, today, x.before.filter((r) => num(r[key]) != null), after, key) : null;

  // その日の値（最高・最低は上のまとめにあるので、ここは雨・日照・風）。
  const rows: ReadoutRow[] = [
    { key: "rain", label: "降水", unit: "mm", color: DATA.rain, a: v("rain", "mm"), b: "—" },
    { key: "sun", label: "日照", unit: "h", color: DATA.sun, a: v("sun", "h"), b: "—" },
    { key: "wind", label: "平均風速", unit: "m/s", color: DATA.wind, a: v("wind", "m/s"), b: "—" },
    { key: "windMax", label: "最大風速", unit: "m/s", color: DATA.wind, a: v("windMax", "m/s"), b: "—" },
    { key: "gust", label: "最大瞬間", unit: "m/s", color: DATA.gust, a: v("gust", "m/s"), b: "—" },
  ];
  const rain = num(row?.rain);

  return (
    <>
      {/* まとめ（浮いた面）：天気・出どころ・最高と最低・要約の文（12/1 渡辺さん「要約文は入れてください」）。 */}
      {row && (
        <div className="ds-lead">
          <div className="d1-hero">
            <div className="d1-wx">
              <DayWeatherIcon row={row} station={station} size={44} />
              <TyphoonTag date={date} inline />
              <b className="ds-word">{word}</b>
              {kind && <Badge kind={kind as Kind} confidence={confidenceOfRow(row)} />}
            </div>
            <dl className="d1-temps">
              <div>
                <dt>最高</dt>
                <dd className="tone-hot">
                  {v("max", "℃")}
                  <small>℃</small>
                </dd>
              </div>
              <div>
                <dt>最低</dt>
                <dd className="tone-cold">
                  {v("min", "℃")}
                  <small>℃</small>
                </dd>
              </div>
            </dl>
          </div>
          {comment.length > 0 && (
            <p className="ds-comment">
              {comment.map((c) => (
                <span key={c}>{c}</span>
              ))}
            </p>
          )}
          {estimated && <p className="ds-note">天気の「推定」は、日照と降水から決めたもの（気象庁の天気概況がまだ無い日）。</p>}
          {typhoonButton}
        </div>
      )}

      {lines.length > 0 && (
        <>
          <SectionHead title="項目ごと" />
          <dl className="d1-items">
            {lines.map((l) => (
              <div key={l.label}>
                <dt>{l.label}</dt>
                <dd>{l.text}</dd>
              </div>
            ))}
          </dl>
        </>
      )}

      {row && (
        <>
          <SectionHead title="気温の比べ">
            <span className="d1-pick" role="group" aria-label="比べる気温">
              {(["max", "min"] as const).map((k) => (
                <Chip key={k} size="sm" on={key === k} tone={k === "max" ? DATA.hot : DATA.cold} onClick={() => setKey(k)}>
                  {k === "max" ? "最高" : "最低"}
                </Chip>
              ))}
            </span>
          </SectionHead>
          <div className="d1-cmp" aria-live="polite">
            {own == null ? (
              <p className="ds-note">この日の{NAME[key]}がまだありません。</p>
            ) : (
              <>
                <p className="d1-cmp-lead">
                  {NAME[key]}の差（この日 − 相手{fc ? "、見込み" : ""}）
                </p>
                <div className="d1-cmp-row">
                  {cmp.map((c) => (
                    <div key={c.k} className="d1-cmp-cell">
                      <small>{c.k}</small>
                      <b className={c.v == null ? "" : c.v > 0 ? "tone-hot" : c.v < 0 ? "tone-cold" : ""}>{c.v == null ? "—" : `${signedText(c.v)}℃`}</b>
                      {c.d && <span>{c.d}</span>}
                    </div>
                  ))}
                </div>
                {ahead && (
                  <p className="d1-cmp-foot">
                    <span>
                      この先{ahead.days}日の{NAME[key]}の平均（直前の7日と比べて）
                    </span>
                    <b className={ahead.d > 0 ? "tone-hot" : ahead.d < 0 ? "tone-cold" : ""}>{signedText(ahead.d)}℃</b>
                  </p>
                )}
              </>
            )}
          </div>
        </>
      )}

      <SectionHead title="時間帯" />
      <PartsWeather store={store} station={station} date={date} partner={null} />

      {hours && (
        <>
          <SectionHead title="時間ごと">{rain != null && <small className="d1-rain-note">{rain > 0 ? `降水 ${v("rain", "mm")} mm` : "降水なし"}</small>}</SectionHead>
          <div className="ds-hours">
            <MiniDayChart rows={hours} otherRows={null} units label={`${dateLabel(date)}の時間ごとの気温と降水`} />
            <p className="line-legend">
              <span>
                <LineSample day="target" color={DATA.temp} />
                気温 ℃
              </span>
              <span>
                <BarSample day="target" color={DATA.rain} />
                降水 mm
              </span>
            </p>
          </div>
        </>
      )}

      {row && <GraphReadout title="その日の値" unit="" dates={{ a: "" }} single rows={rows} />}
    </>
  );
}
