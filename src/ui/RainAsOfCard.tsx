// 雨の量（参考）（2026-11-29 渡辺さん）：発表と実績のページで、選んだ発表・時点までに受け取った雨の量の予報と、実績。
//   - 元は #569・#575 の「前日14時の予報と実績」のカード。時点を 1 つに固定せず、選んだ発表・時点に合わせる（前日 14時も選べる）。
//   - ページの軸は気象庁の発表 対 実績。ここは気象庁の発表に無い値なので「参考」として添える（出どころの順位）。
//   - まず一日の合計と一文、押すと6時間ごと。
//   - 出どころは話の始めに（design-system「並び」）：予報は選んだ時点までに受け取った Open-Meteo（気象庁の予報に雨の量は無いので補完）、
//     実績は気象庁（確定 → 暫定 → 速報の札）。予報の数字には補完の札と点線（ほかの画面の Open-Meteo の印と同じ）。
//   - 計算と文は shared/rainAsOf.ts。桁は小数1桁、時間帯は時刻で、午前・午後は 0〜12時と 12〜24時。
//   - 色はふつうの文字の色（アクセントは「選んでいる」だけ）。
//   - 12/8 渡辺さん（実機）「閉じるか ⓘ で表示をコンパクトに」：出どころの 2 行と差の説明は見出しの ⓘ の中へ。ふだんは一文と数字だけ。
import { useMemo, useState } from "react";
import { rainAsOf, signed, type RainHour } from "../../shared/rainAsOf";
import type { WeatherRow } from "../../shared/types";
import { rainReceivedAt, useRainAsOf } from "../data/rainAsOf";
import type { SourceTag } from "../../shared/claims/source";
import { sourceTag, sourceText } from "../sourceTag";
import { Badge, Fold, InfoButton } from "./kit";
import { OpenMeteoCredit } from "./SourceCredit";
import { formatNumber } from "../../shared/numbers";

const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
/** 受け取った日時（日本時間、「11/27 13:52」）。時点が前の日とは限らないので、日付も書く。 */
export const mdhm = (iso: string) => {
  const j = new Date(Date.parse(iso) + 9 * 3_600_000).toISOString();
  return `${md(j.slice(0, 10))} ${j.slice(11, 16)}`;
};
const f1 = (v: number | null) => (v == null ? "—" : formatNumber(v, 1));
/** 札の弱い順（いちばん弱い札を一日の札に：1時間でも速報なら速報）。 */
const WEAK: SourceTag[] = ["flash", "provisional", "fixed"];

interface Props {
  station: string;
  date: string;
  today: string;
  /** その日の1時間ごとの行（store の getHours）。 */
  rows: WeatherRow[] | null;
  kind: "fixed" | "variable" | null | undefined;
  /** 締め切り（選んだ発表・時点の時刻、ISO）。選んでいなければ null（出さない）。 */
  cutoff: string | null;
  /** 時点の言葉（「前日 14時」「11/27 5時の発表の時点」）。 */
  when: string;
  /** 時点が当日のとき、その時刻（それより前は比べない）。前の日までの時点なら 0。 */
  fromHour?: number;
}

export function RainAsOfCard({
  station,
  date,
  today,
  rows,
  kind,
  cutoff,
  when,
  fromHour = 0,
}: Props) {
  const { r, failed } = useRainAsOf(station, date, cutoff);
  const [info, setInfo] = useState(false);
  const [open, setOpen] = useState(false);
  const isToday = date === today;
  const actual = useMemo(
    () => (rows ?? []).filter((x) => x.type === "actual"),
    [rows],
  );
  const res = useMemo(() => {
    if (!r?.supported || !r.hours || rows == null) return null;
    const fc: RainHour[] = r.hours.map((h) => ({ n: h.n, value: h.value }));
    const ac: RainHour[] = actual.map((x) => ({
      n: x.n,
      value: typeof x.rain === "number" ? x.rain : null,
    }));
    return rainAsOf(fc, ac, isToday, when, fromHour);
  }, [r, rows, actual, isToday, when, fromHour]);

  if (cutoff == null || (r && !r.supported)) return null;
  if (!r || rows == null)
    return (
      <p className="fh-note">
        {failed
          ? "雨の量の予報を読み込めませんでした。時間をおいて開き直してください。"
          : "雨の量の予報を読み込み中…"}
      </p>
    );
  if (!res) return null;

  const tags = actual
    .map((x) => sourceTag(x, kind))
    .filter((t): t is SourceTag => WEAK.includes(t as SourceTag));
  const tag = WEAK.find((t) => tags.includes(t)) ?? null;
  const last = rainReceivedAt(r);
  const top = Math.max(
    0.5,
    ...res.bands.flatMap((b) => [b.fc ?? 0, b.ac ?? 0]),
  );
  const pct = (v: number | null) => `${Math.round(((v ?? 0) / top) * 100)}%`;
  const until = isToday && res.upTo < 24 ? `（${res.upTo}時まで）` : "";

  return (
    <section className="asof" aria-label="雨の量（参考）">
      <h4 className="asof-title">
        雨の量 <small>参考</small>
        <InfoButton
          open={info}
          onToggle={() => setInfo(!info)}
          what="出どころの説明"
        />
      </h4>
      {info && (
        <div className="asof-info">
          <p className="asof-src">
            <span>
              予報：{when}までにアプリが受け取った <OpenMeteoCredit />
              {last ? `（${mdhm(last)} 受信）` : ""}
              。気象庁の発表に雨の量は無いので補完
            </span>
            <span>
              実績：{tag ? `${sourceText(tag)}${until}` : "気象庁の観測"}
            </span>
          </p>
          <p className="asof-note">
            差は 実績 − 予報。
            {tag && tag !== "fixed"
              ? "実績が暫定・速報のあいだは、確定すると変わることがあります。"
              : ""}
          </p>
        </div>
      )}
      <p className="asof-lead">{res.sentence}</p>
      {res.state !== "notYet" && (
        <dl className="asof-nums">
          <div className="asof-num fc">
            <dt>
              予報 <Badge kind="filled" detail />
            </dt>
            <dd className="om">
              {f1(res.fc)}
              <small>mm</small>
            </dd>
          </div>
          <div className="asof-num">
            <dt>実績 {tag && <Badge kind={tag} detail />}</dt>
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
      <Fold
        open={open}
        onToggle={() => setOpen(!open)}
        openLabel="時間帯ごとに見る（6時間ごと）"
        closeLabel="時間帯を閉じる"
      >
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
              <tr
                key={b.to}
                className={b.pending || b.before ? "pending" : undefined}
              >
                <th scope="row">
                  {b.from}〜{b.to}時
                </th>
                <td className="om">{f1(b.fc)}</td>
                <td>
                  {b.before ? "時点より前" : b.pending ? "まだ" : f1(b.ac)}
                </td>
                <td>{b.diff == null ? "—" : signed(b.diff)}</td>
                <td className="asof-bar" aria-hidden="true">
                  {!b.before && (
                    <i className="f" style={{ width: pct(b.fc) }} />
                  )}
                  {!b.pending && !b.before && (
                    <i className="a" style={{ width: pct(b.ac) }} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">
                {isToday && res.upTo < 24
                  ? res.from > 0
                    ? `${res.from}〜${res.upTo}時`
                    : `${res.upTo}時まで`
                  : res.from > 0
                    ? `${res.from}時から`
                    : "一日"}
              </th>
              <td>{f1(res.fc)}</td>
              <td>{f1(res.ac)}</td>
              <td>{res.diff == null ? "—" : signed(res.diff)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
        <p className="asof-note">
          単位は
          mm。棒の点線は予報、塗りは実績。時間帯は降水確率と同じ6時間ごと。
        </p>
      </Fold>
    </section>
  );
}
