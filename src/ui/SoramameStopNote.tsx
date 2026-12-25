// 実測（そらまめくん）が長く止まっているときの注意書き（2026-12-25 渡辺さん 案1）。止まっているときだけ使うので、あとから読む。
// 止まっているかは Worker が決める（shared/airSchedule.ts の soramameStopped）。ここは言葉とリンクを並べるだけ。
import { measuredStopOf, type NoticeId } from "../../shared/claims/soramameStop";
import { STOP_TAG, stopHeadSaid, stopLinesSaid, stopNoticeSaid } from "../../shared/words/soramameStop";
import { InfoNote } from "./kit";
import { SaidText } from "./SaidText";

/** 実測の提供元と、その発表のページ（12/25）：止まりの注意書きから開く。発表の期間は shared/claims/soramameStop.ts。 */
const KOCHI_AIR_PAGE = "https://www.pref.kochi.lg.jp/soshiki/030000/030801/";
const SORAMAME_PAGE = "https://soramame.env.go.jp/";
const NOTICE_PAGE: Readonly<Record<NoticeId, string>> = { kochiUpdate2027: "https://www.pref.kochi.lg.jp/doc/2026120800151/" };

/** 実測が長く止まっているときの注意書き（12/25 渡辺さん 案1）。ⓘ は赤。 */
export function SoramameStopNote({ newestOut }: { newestOut: string }) {
  const stop = measuredStopOf(newestOut, Date.now());
  const notice = stopNoticeSaid(stop);
  return (
    <InfoNote
      className="aq-src"
      unusual={<SaidText said={STOP_TAG} />}
      more={
        <>
          {stopLinesSaid(stop).map((said, i) => (
            <span key={i} className="aq-src-line">
              <SaidText said={said} />
            </span>
          ))}
          <span className="aq-src-line">
            提供元のページ：
            <a href={KOCHI_AIR_PAGE} target="_blank" rel="noreferrer">
              高知県 環境対策課
            </a>
            ・
            <a href={SORAMAME_PAGE} target="_blank" rel="noreferrer">
              そらまめくん
            </a>
          </span>
          {stop.notice && notice && (
            <span className="aq-src-line">
              {notice.text && <SaidText said={notice.text} />}
              <a href={NOTICE_PAGE[stop.notice.id]} target="_blank" rel="noreferrer">
                <SaidText said={notice.link} />
              </a>
            </span>
          )}
        </>
      }
    >
      <span className="aq-src-short">
        <SaidText said={stopHeadSaid(stop)} />
      </span>
    </InfoNote>
  );
}
