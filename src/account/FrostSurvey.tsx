// フロントガラスの記録（2026-12-01 渡辺さん「記録から始めましょう」、inbox-3。言葉は shared/frost.ts、受け取りは worker/src/frostObs.ts）。
// 記録のシートで「ガラス」を選んだとき。朝に見た様子を 1 日 1 件（同じ朝を選び直して送ると上書き）。凍っていなかった朝も記録する
// （凍った朝だけでは、凍りそうな日の見込みの空振りが分からない）。14 日前の朝までさかのぼって書ける。
// 置き場所（屋根の有無）は、この端末に覚えておく（毎朝同じ所のことが多いので）。

import { useEffect, useState } from "react";
import { addDays, jstToday } from "../../shared/dates";
import { FROST_DAYS_BACK, FROST_SEEN, FROST_SHELTERS, FROST_STATES, type FrostSeen, type FrostShelter, type FrostState, frostLabel, isFrostShelter, seenLabel, shelterLabel } from "../../shared/frost";
import { monthDay, weekdayOf } from "../design/format";
import { Button, Chip } from "../ui/kit";
import { api } from "./account";

interface Rec {
  date: string;
  state: string;
  seen: string | null;
  shelter: string | null;
  station: string | null;
}

const SHELTER_KEY = "weather-note:frost-shelter";
const readShelter = (): FrostShelter | null => {
  try {
    const v = localStorage.getItem(SHELTER_KEY);
    return isFrostShelter(v) ? v : null;
  } catch {
    return null;
  }
};

const dayWord = (d: string, today: string) => (d === today ? "けさ" : d === addDays(today, -1) ? "きのうの朝" : d === addDays(today, -2) ? "おとといの朝" : `${monthDay(d)}（${weekdayOf(d)}）の朝`);

export function FrostSurvey({ station }: { station: string }) {
  const today = jstToday();
  const [date, setDate] = useState(today);
  const [state, setState] = useState<FrostState | null>(null);
  const [seen, setSeen] = useState<FrostSeen | null>(null);
  const [shelter, setShelter] = useState<FrostShelter | null>(readShelter);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [list, setList] = useState<Rec[] | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    api<{ list: Rec[] }>("/api/me/frost")
      .then((r) => setList(r.list))
      .catch(() => setList([]));
  }, []);

  const older = Array.from({ length: FROST_DAYS_BACK - 2 }, (_, i) => addDays(today, -(i + 3)));
  const already = list?.find((r) => r.date === date);

  const pickShelter = (v: FrostShelter) => {
    setShelter(v);
    try {
      localStorage.setItem(SHELTER_KEY, v);
    } catch {
      /* 覚えられなくても記録はできる */
    }
  };
  const send = () => {
    if (!state || busy) return;
    setBusy(true);
    setError(null);
    api<{ list: Rec[] }>("/api/me/frost", { date, state, seen, shelter, station })
      .then((r) => {
        setList(r.list);
        setSaved(`${dayWord(date, today)}：${frostLabel(state)}を記録しました`);
        setState(null);
        setSeen(null);
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setBusy(false));
  };
  const undo = (d: string) => {
    api<{ list: Rec[] }>("/api/me/frost/delete", { date: d })
      .then((r) => {
        setList(r.list);
        setSaved(null);
      })
      .catch((e) => setError((e as Error).message));
  };

  return (
    <>
      <section className="set-group" aria-labelledby="fs-now">
        <h3 id="fs-now">朝のフロントガラス</h3>
        <p className="set-lead">朝に見た車のフロントガラスの様子を選んでください。凍りそうな日の見込みの答え合わせに使います。凍っていなかった朝の記録も、同じくらい役に立ちます。</p>
        <span className="set-label">いつの朝</span>
        <div className="chip-row" role="group" aria-label="いつの朝">
          {[today, addDays(today, -1), addDays(today, -2)].map((d) => (
            <Chip key={d} on={date === d} onClick={() => (setDate(d), setSaved(null))}>
              {dayWord(d, today)}
            </Chip>
          ))}
          <Chip on={moreOpen || older.includes(date)} onClick={() => setMoreOpen(!moreOpen)}>
            もっと前…
          </Chip>
        </div>
        {(moreOpen || older.includes(date)) && (
          <div className="chip-row chip-row-scroll" role="group" aria-label="もっと前の朝">
            {older.map((d) => (
              <Chip key={d} on={date === d} onClick={() => (setDate(d), setSaved(null))}>
                {monthDay(d)}（{weekdayOf(d)}）
              </Chip>
            ))}
          </div>
        )}
        <span className="set-label">様子</span>
        <div className="chip-row" role="group" aria-label="フロントガラスの様子">
          {FROST_STATES.map((k) => (
            <Chip key={k.id} on={state === k.id} onClick={() => (setState(k.id), setSaved(null))}>
              {k.label}
              {k.help ? `（${k.help}）` : ""}
            </Chip>
          ))}
        </div>
        <span className="set-label">
          見た時刻 <small className="set-help">（わかれば）</small>
        </span>
        <div className="chip-row" role="group" aria-label="見た時刻">
          {FROST_SEEN.map((k) => (
            <Chip key={k.id} on={seen === k.id} onClick={() => setSeen(seen === k.id ? null : k.id)}>
              {k.label}
            </Chip>
          ))}
        </div>
        <span className="set-label">
          置き場所 <small className="set-help">（この端末に覚えておきます）</small>
        </span>
        <div className="chip-row" role="group" aria-label="置き場所">
          {FROST_SHELTERS.map((k) => (
            <Chip key={k.id} on={shelter === k.id} onClick={() => pickShelter(k.id)}>
              {k.label}
            </Chip>
          ))}
        </div>
        {already && !saved && (
          <p className="set-help">
            {dayWord(date, today)}は「{frostLabel(already.state)}」と記録しています。送ると書き換えます。
          </p>
        )}
        <Button kind="primary" block busy={busy} disabled={!state || busy} onClick={send}>
          {!state ? "様子を選んでください" : already ? "書き換える" : "記録する"}
        </Button>
        {saved && (
          <p className="set-help" role="status">
            {saved}
          </p>
        )}
        {error && <p className="warn">{error}</p>}
      </section>
      <section className="set-group" aria-labelledby="fs-list">
        <h3 id="fs-list">あなたのフロントガラスの記録</h3>
        {list == null ? (
          <p className="set-help">読み込んでいます…</p>
        ) : list.length === 0 ? (
          <p className="set-help">まだありません。</p>
        ) : (
          <ul className="sp-list">
            {list.map((o) => (
              <li key={o.date}>
                <b>
                  {monthDay(o.date)}（{weekdayOf(o.date)}）・{frostLabel(o.state)}
                </b>
                <small>
                  {[seenLabel(o.seen), shelterLabel(o.shelter)].filter(Boolean).join("・")}
                  <Button size="sm" kind="quiet" onClick={() => undo(o.date)}>
                    取り消す
                  </Button>
                </small>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
