// 前日14時の予報と実績（雨）（2026-11-29 渡辺さん、#569）：雨・風の1日の画面に。まず一日の合計と一文、押すと6時間ごと。
//   - 出どころは話の始めに（design-system「並び」）：予報は前日14時までに受け取った Open-Meteo（気象庁の予報に雨の量は無いので補完）、
//     実績は気象庁（確定 → 暫定 → 速報の札）。予報の数字には補完の札と点線（ほかの画面の Open-Meteo の印と同じ）。
//   - 計算と文は shared/rainAsOf.ts。桁は小数1桁、時間帯は時刻で、午前・午後は 0〜12時と 12〜24時。
//   - 色はふつうの文字の色（アクセントは「選んでいる」だけ）。
import { useMemo, useState } from "react";
import { addDays } from "../../shared/dates";
import { rainAsOf, signed, type RainHour } from "../../shared/rainAsOf";
import type { WeatherRow } from "../../shared/types";
import { useRainAsOf } from "../data/rainAsOf";
import { SOURCE_TEXT, sourceTag, type SourceTag } from "../sourceTag";
import { Badge, Fold } from "./kit";
import { OpenMeteoCredit } from "./SourceCredit";

const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const hm = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(11, 16);
const f1 = (v: number | null) => (v == null ? "—" : v.toFixed(1));
/** 札の弱い順（いちばん弱い札を一日の札に：1時間でも速報なら速報）。 */
const WEAK: SourceTag[] = ["速報", "暫定", "確定"];

interface Props {
  station: string;
  date: string;
  today: string;
  /** その日の1時間ごとの行（store の getHours）。 */
  rows: WeatherRow[] | null;
  kind: "fixed" | "variable" | null | undefined;
}

export function RainAsOfCard({ station, date, today, rows, kind }: Props) {
  const { r, failed } = useRainAsOf(station, date);
  const [open, setOpen] = useState(false);
  const isToday = date === today;
  const actual = useMemo(() => (rows ?? []).filter((x) => x.type === "actual"), [rows]);
  const res = useMemo(() => {
    if (!r?.supported || !r.hours || rows == null) return null;
    const fc: RainHour[] = r.hours.map((h) => ({ n: h.n, value: h.value }));
    const ac: RainHour[] = actual.map((x) => ({ n: x.n, value: typeof x.rain === "number" ? x.rain : null }));
    return rainAsOf(fc, ac, isToday);
  }, [r, rows, actual, isToday]);

  if (r && !r.supported) return null;
  if (!r || rows == null) return <p className="fh-note">{failed ? "前日14時の予報を読み込めませんでした。時間をおいて開き直してください。" : "前日14時の予報を読み込み中…"}</p>;
  if (!res) return null;

  const tags = actual.map((x) => sourceTag(x, kind)).filter((t): t is SourceTag => WEAK.includes(t as SourceTag));
  const tag = WEAK.find((t) => tags.includes(t)) ?? null;
  const last = r.hours?.map((h) => h.fetchedAt).filter((x): x is string => !!x).sort().at(-1) ?? null;
  const top = Math.max(0.5, ...res.bands.flatMap((b) => [b.fc ?? 0, b.ac ?? 0]));
  const pct = (v: number | null) => `${Math.round(((v ?? 0) / top) * 100)}%`;
  const until = isToday && res.upTo < 24 ? `（${res.upTo}時まで）` : "";

  return (
    <section className="asof" aria-label="前日14時の予報と実績">
      <h4 className="asof-title">前日14時の予報と実績</h4>
      <p className="asof-src">
        <span>
          予報：{md(addDays(date, -1))} 14時までにアプリが受け取った <OpenMeteoCredit />
          {last ? `（${hm(last)} 受信）` : ""}。気象庁の予報に雨の量は無いので補完
        </span>
        <span>
          実績：{tag ? `${SOURCE_TEXT[tag]}${until}` : "気象庁の観測"}
        </span>
      </p>
      <p className="asof-lead">{res.sentence}</p>
      {res.state !== "notYet" && (
        <dl className="asof-nums">
          <div className="asof-num fc">
            <dt>
              予報 <Badge kind="補完" />
            </dt>
            <dd className="om">
              {f1(res.fc)}
              <small>mm</small>
            </dd>
          </div>
          <div className="asof-num">
            <dt>
              実績 {tag && <Badge kind={tag} />}
            </dt>
            <dd>
              {f1(res.ac)}
              <small>mm</small>
            </dd>
          </div>
          <div className="asof-num">
            <dt>差</dt>
            <dd>
              {res.diff == null ? "—" : signed(res.diff)}
              <small>mm</small>
            </dd>
          </div>
        </dl>
      )}
      <p className="asof-note">差は 実績 − 予報。{tag && tag !== "確定" ? "実績が暫定・速報のあいだは、確定すると変わることがあります。" : ""}</p>
      <Fold open={open} onToggle={() => setOpen(!open)} openLabel="時間帯ごとに見る（6時間ごと）" closeLabel="時間帯を閉じる">
        <table className="asof-bands">
          <thead>
            <tr>
              <th scope="col">時間帯</th>
              <th scope="col">予報</th>
              <th scope="col">実績</th>
              <th scope="col">差</th>
              <th scope="col" aria-label="棒"></th>
            </tr>
          </thead>
          <tbody>
            {res.bands.map((b) => (
              <tr key={b.from} className={b.pending ? "pending" : undefined}>
                <th scope="row">
                  {b.from}〜{b.to}時
                </th>
                <td className="om">{f1(b.fc)}</td>
                <td>{b.pending ? "まだ" : f1(b.ac)}</td>
                <td>{b.diff == null ? "—" : signed(b.diff)}</td>
                <td className="asof-bar" aria-hidden="true">
                  <i className="f" style={{ width: pct(b.fc) }} />
                  {!b.pending && <i className="a" style={{ width: pct(b.ac) }} />}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{isToday && res.upTo < 24 ? `${res.upTo}時まで` : "一日"}</th>
              <td>{f1(res.fc)}</td>
              <td>{f1(res.ac)}</td>
              <td>{res.diff == null ? "—" : signed(res.diff)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
        <p className="asof-note">単位は mm。棒の点線は予報、塗りは実績。時間帯は降水確率と同じ6時間ごと。</p>
      </Fold>
    </section>
  );
}
