// 節気の扉の中の「その節気の問い」（12/23 渡辺さん「今日の問いはこちらからも確認できないので」）。
// 二至二分・四立の 8 つだけ。問いの文と答えは輪の「今日の問い」と同じ（koyomiAsk.ts の sekkiAskOf）。
// 答えの日は、その節気がいま続いていればその回、まだなら次の回（表の無い年なら前の回）の、この地点で数える。
// 押すと答え。輪の上で太陽を動かして確かめるのは、その節気のあいだの暦のトップ。
import { useContext, useMemo, useState } from "react";
import { Button } from "../ui/kit";
import { doorAskNote, sekkiAskOf, sentencesOf, termNow } from "./koyomiAsk";
import { CALENDAR_YEARS, termsOfYear } from "./koyomiNow";
import { KoyomiPlace } from "./koyomiPlace";

/** その節気の回の日：いま続いている回、なければ次の回、表の外なら前の回。 */
function termDate(term: string, today: string): string | null {
  const now = termNow(today);
  if (now?.ja === term) return now.date;
  const dates = CALENDAR_YEARS.flatMap((y) => termsOfYear(y) ?? []).filter((t) => t.ja === term).map((t) => t.date);
  return dates.find((d) => d > today) ?? dates.at(-1) ?? null;
}

export function SekkiAskPart({ term, today }: { term: string; today: string }) {
  const { station, placeName } = useContext(KoyomiPlace);
  const ask = useMemo(() => {
    const d = termDate(term, today);
    return d ? sekkiAskOf(d, station) : null;
  }, [term, today, station]);
  const [open, setOpen] = useState(false);
  if (!ask) return null;
  const during = termNow(today)?.ja === term;
  return (
    <section className="koyomi-door-ask" aria-label={`${term}の問い`}>
      <p className="koyomi-ask-kind">{term}の問い</p>
      {/* 輪の上の問いと同じく、読点で区切った塊ごとに折る */}
      <h3 className="koyomi-ask-q">
        {ask.q.split("、").map((part, i, all) => (
          <span key={i}>{i < all.length - 1 ? `${part}、` : part}</span>
        ))}
      </h3>
      {open ? (
        <p className="koyomi-ask-a">
          {/* 一文ごとに行を送る（言葉の途中や、1 語だけの行で折らない） */}
          {sentencesOf(ask.a).map((t) => (
            <span key={t}>{t}</span>
          ))}
          <small>
            {sentencesOf(doorAskNote(ask, term, placeName, during)).map((t) => (
              <span key={t}>{t}</span>
            ))}
          </small>
        </p>
      ) : (
        <Button kind="secondary" className="koyomi-ask-go" aria-expanded={false} onClick={() => setOpen(true)}>
          <span className="koyomi-ask-dot" aria-hidden />
          答えを見る
        </Button>
      )}
    </section>
  );
}
