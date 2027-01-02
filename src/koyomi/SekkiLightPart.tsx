// 節気の扉の「昼の光の一瞬」：挿絵 → 見出し → 情景 → 発見 → 次へ渡す一行（文は sekkiLight.ts、決まりは docs/koyomi.md 3e）。
// 段の名前（情景・発見）は画面に出さない。冬至だけは、仕組みを受け持つ公開中の読みものへの入口を置く。
import { useState } from "react";
import { GESHI_TITLE, MONOSASHI_TITLE, RIKKA_TITLE, RISSHU_TITLE, RISSHUN_TITLE, RITTOU_TITLE, SHUBUN_TITLE, SHUNBUN_TITLE, SORA_TITLE, TOJI_PUBLISHED, TOJI_TITLE } from "../reading/catalog";
import { EquinoxGo } from "../reading/EquinoxGo";
import { ChevronIcon } from "../ui/icons";
import { Button } from "../ui/kit";
import { GeshiSheet, MonosashiSheet, ReadingSheet, RikkaSheet, RisshuSheet, RisshunSheet, RittouSheet, ShubunSheet, ShunbunSheet, SoraSheet } from "../ui/lazyScreens";
import type { SekkiLight } from "./sekkiLight";
import { BookText } from "./BookText";
import { Colophon } from "./Colophon";

const ART_FILES = import.meta.glob<string>("./art/sekki-*.webp", { eager: true, import: "default" });

/**
 * 下書きの読みものの入口（節気の名 → 入口の字・題・シート）。本番の build では、この字と題ごと消える（src/reading/catalog.ts の …_PUBLISHED、scripts/reading-drafts.mjs が見張る）。
 * 公開するときは、その話をここから外し、冬至と同じ形で条件の外に置く。
 */
const DRAFTS = import.meta.env.DEV
  ? new Map([
      ["立春", { kicker: "空の読みもの　立春", title: RISSHUN_TITLE, Sheet: RisshunSheet }],
      ["春分", { kicker: "空の読みもの　春分", title: SHUNBUN_TITLE, Sheet: ShunbunSheet }],
      ["立夏", { kicker: "空の読みもの　立夏", title: RIKKA_TITLE, Sheet: RikkaSheet }],
      ["夏至", { kicker: "空の読みもの　夏至", title: GESHI_TITLE, Sheet: GeshiSheet }],
      ["立秋", { kicker: "空の読みもの　立秋", title: RISSHU_TITLE, Sheet: RisshuSheet }],
      ["秋分", { kicker: "空の読みもの　秋分", title: SHUBUN_TITLE, Sheet: ShubunSheet }],
      ["立冬", { kicker: "空の読みもの　立冬", title: RITTOU_TITLE, Sheet: RittouSheet }],
      // 節気の話ではない 1 話。入口の場所はまだ決まっていないので、下書きの間だけ、秋の空の話に近い寒露の扉に仮に置く
      ["寒露", { kicker: "空の読みもの　季節の空", title: SORA_TITLE, Sheet: SoraSheet }],
      // 8 話をつなぐ共通ページ。入口の場所はまだ決まっていないので、下書きの間だけ、読みものの無い雨水の扉に仮に置く
      ["雨水", { kicker: "空の読みもの　共通ページ", title: MONOSASHI_TITLE, Sheet: MonosashiSheet }],
    ])
  : null;

export function SekkiLightPart({ term, light }: { term: string; light: SekkiLight }) {
  const [reading, setReading] = useState(false);
  const draft = DRAFTS?.get(term);
  return (
    <>
      <figure className="koyomi-story-art">
        <span className="koyomi-story-paper">
          <img src={ART_FILES[`./art/${light.art.file}.webp`]} alt={light.art.alt} width={960} height={640} decoding="async" />
        </span>
      </figure>
      <section className="koyomi-door-part koyomi-door-light">
        <h3>
          {light.head.split(/(、)/).map((t, i) => (t === "、" ? <span key={i} className="koyomi-halt">、</span> : t))}
        </h3>
        {light.scene.map((t) => (
          <p key={t}><BookText>{t}</BookText></p>
        ))}
        {light.find.length > 0 && (
          <div className="koyomi-door-find">
            {light.find.map((t) => (
              <p key={t}><BookText>{t}</BookText></p>
            ))}
          </div>
        )}
        <p className="koyomi-door-turn">
          {/* 読点のあとだけで折る（候のページの一行目と同じ） */}
          {light.turn.split(/(?<=、\u200B?)(?!\u200B)/).map((t) => (
            <span key={t}><BookText>{t}</BookText></span>
          ))}
        </p>
      </section>
      {term === "冬至" && TOJI_PUBLISHED && (
        <section className="koyomi-sekki-link" aria-label="読みものへ">
          <Button kind="quiet" aria-haspopup="dialog" onClick={() => setReading(true)}>
            <small>空の読みもの　冬至</small>
            <b>{TOJI_TITLE}</b>
            <ChevronIcon dir="right" />
          </Button>
        </section>
      )}
      {/* 下書きの回：開発の画面だけに入口を出す */}
      {draft && (
        <section className="koyomi-sekki-link" aria-label="読みものへ">
          <Button kind="quiet" aria-haspopup="dialog" onClick={() => setReading(true)}>
            <small>{draft.kicker}</small>
            <b>{draft.title}</b>
            <ChevronIcon dir="right" />
          </Button>
        </section>
      )}
      {/* 暦の豆知識（下書き）：読みものを開かない人にも届くように、春分と秋分の扉に置く */}
      {import.meta.env.DEV && (term === "春分" || term === "秋分") && (
        <section className="koyomi-sekki-link" aria-label="暦の豆知識へ">
          <EquinoxGo />
        </section>
      )}
      {reading && term === "冬至" && <ReadingSheet onClose={() => setReading(false)} />}
      {reading && draft?.Sheet && <draft.Sheet onClose={() => setReading(false)} />}
    </>
  );
}

/** 扉の終わりの奥付：資料と、情景・計算の断り（水と空気の扉は、土地の断り）。 */
export function SekkiLightColophon({ light }: { light: SekkiLight }) {
  return (
    <Colophon
      sources={light.sources}
      notes={light.place ? ["はじめの景色は、ある土地の一場面です。同じころでも、土地によって違います。"] : ["はじめの景色は、節気のころの光をもとに描いたものです。", "日の出と日の入り、日の沈む向き、影の長さ、日が沈んだあとの薄明の長さは、札幌・東京・高知・那覇で計算して確かめました。"]}
      credit={light.art.credit}
    />
  );
}
