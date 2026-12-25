// 「ここ5年」の出どころの説明（ⓘ の表）と、比べた期間の 1 行。月・年の概要が使う。
import { RECENT_DIGITS, RECENT_LEAP, RECENT_WEIGHTS, RECENT_WEIGHTS_TEXT, type RecentCompare, type RecentItem, yearsWord } from "../../../shared/recent";
import { formatNumber } from "../../../shared/numbers";
import { isContiguous, recentDaysBack } from "../../../shared/calendar";
import { InfoNote } from "../kit";

/** 比べた期間の1行（recentScope）。 */
export function RecentScopeNote({ text }: { text: string | null }) {
  return text ? <p className="chart-key-note month-scope-note">{text}</p> : null;
}

/** 「ここ5年」の出どころ：Weather Note の計算（気象庁の平年ではない）と、比べた日数・年ごとの値と重み（ⓘ）。 */
export function RecentNote({ rc }: { rc: RecentCompare }) {
  const y0 = +rc.days[0].slice(0, 4);
  const items = [
    { key: "temp", name: "平均気温", unit: "℃", x: rc.temp },
    { key: "rain", name: "雨", unit: "mm", x: rc.rain },
    { key: "sun", name: "日照", unit: "時間", x: rc.sun },
  ] as const;
  const cell = (x: RecentItem, k: number, d: number) => {
    const y = x.years.find((y) => y.k === k);
    const used = x.recent?.years.some((u) => u.k === k);
    return y?.v == null || !used ? "—" : formatNumber(y.v, d);
  };
  const sw = (x: RecentItem) => (x.recent ? `${x.recent.sw}` : "—");
  const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
  const span = rc.days.length > 1 ? `${md(rc.days[0])}〜${md(rc.days[rc.days.length - 1])}` : md(rc.days[0]);
  // 暦の箱（とびの無い日々、ref.recent5@3）：年ごとの日数（日数の違う年だけ、年の欄に添える。審査 L-02）。
  const mode = RECENT_LEAP;
  const boxes = mode === "calendar" && isContiguous(rc.days);
  const daysIn = (k: number) => recentDaysBack(rc.days, k, mode).length;
  return (
    <InfoNote
      className="chart-key-note month-normal-note"
      more={
        <span className="recent-more">
          <span>
            比べた日：{span}の{rc.days.length}日（{boxes ? "終わった日だけ。ほかの年も同じ期間の暦の日すべてで、2/29 のある年は 2/29 も入ります" : "終わった日だけ。今日と2/29は入れません"}）。
          </span>
          {rc.sun.scaledTo && <span>日照は、日数の違う年の合計を {rc.sun.scaledTo}日に直して比べています（下の表も直した値。2/29 のある年と無い年を同じ日数で比べるため）。</span>}
          <span>重みは {RECENT_WEIGHTS_TEXT}。1年だけの多い・少ないに引っぱられないよう、近い2年を同じ重さにしています。項目ごとに、比べた日が全部そろった年だけを使い、使えた年の重みの和で割ります（3年に満たなければ出しません）。</span>
          <span>ことばは、使えた年のいちばん低い年〜高い年の幅の中か外かで言います（5年では年ごとの揺れが大きく、決まった ℃ の境目では言いすぎるため）。</span>
          <span className="recent-table" role="table" aria-label="ここ5年の年ごとの値と重み">
            <span role="row" className="recent-row head">
              <span role="columnheader">年</span>
              <span role="columnheader">重み</span>
              {items.map((it) => (
                <span role="columnheader" key={it.key}>
                  {it.name}
                </span>
              ))}
            </span>
            {RECENT_WEIGHTS.map((w, i) => (
              <span role="row" key={i} className="recent-row">
                <span role="cell">
                  {y0 - (i + 1)}
                  {daysIn(i + 1) !== rc.days.length && <small>（{daysIn(i + 1)}日）</small>}
                </span>
                <span role="cell">
                  <span className="recent-w" style={{ ["--w" as string]: `${(w / Math.max(...RECENT_WEIGHTS)) * 100}%` }} />
                  {w}
                </span>
                {items.map((it) => (
                  <span role="cell" key={it.key}>
                    {cell(it.x, i + 1, RECENT_DIGITS[it.key])}
                    {it.unit}
                  </span>
                ))}
              </span>
            ))}
            <span role="row" className="recent-row foot">
              <span role="cell">分母</span>
              <span role="cell" />
              {items.map((it) => (
                <span role="cell" key={it.key}>
                  {sw(it.x)}
                  {it.x.recent ? `（${yearsWord(it.x.recent.years.length)}）` : ""}
                </span>
              ))}
            </span>
          </span>
        </span>
      }
    >
      ここ5年は Weather Note の計算：去年から5年前までの同じ日々を、近い年を少し重くして平均（気温は平均、雨・日照は合計）。気象庁の平年ではありません。
    </InfoNote>
  );
}
