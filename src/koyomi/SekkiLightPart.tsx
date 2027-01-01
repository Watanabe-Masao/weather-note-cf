// 節気の扉の「昼の光の一瞬」：挿絵 → 見出し → 情景 → 発見 → 次へ渡す一行（文は sekkiLight.ts、決まりは docs/koyomi.md 3e）。
// 段の名前（情景・発見）は画面に出さない。冬至だけは、仕組みを受け持つ公開中の読みものへの入口を置く。
import { useState } from "react";
import { RISSHUN_TITLE, TOJI_PUBLISHED, TOJI_TITLE } from "../reading/catalog";
import { ChevronIcon } from "../ui/icons";
import { Button } from "../ui/kit";
import { ReadingSheet, RisshunSheet } from "../ui/lazyScreens";
import type { SekkiLight } from "./sekkiLight";
import { BookText } from "./BookText";
import { Colophon } from "./Colophon";

const ART_FILES = import.meta.glob<string>("./art/sekki-*.webp", { eager: true, import: "default" });

export function SekkiLightPart({ term, light }: { term: string; light: SekkiLight }) {
  const [reading, setReading] = useState(false);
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
      {/* 立春の回は下書き：開発の画面だけに入口を出す（src/reading/catalog.ts の RISSHUN_PUBLISHED） */}
      {import.meta.env.DEV && term === "立春" && (
        <section className="koyomi-sekki-link" aria-label="読みものへ">
          <Button kind="quiet" aria-haspopup="dialog" onClick={() => setReading(true)}>
            <small>空の読みもの　立春</small>
            <b>{RISSHUN_TITLE}</b>
            <ChevronIcon dir="right" />
          </Button>
        </section>
      )}
      {reading && term === "冬至" && <ReadingSheet onClose={() => setReading(false)} />}
      {reading && term === "立春" && RisshunSheet && <RisshunSheet onClose={() => setReading(false)} />}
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
