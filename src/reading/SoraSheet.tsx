// 空の読みもの「季節の空」（下書き）のシート。節気の話ではないので、節気の扉（名前・太陽の道）・テーマの印・目次・地の空の色の移りは置かない。
// 段落・出典の印・図・問い・補足・出典は、節気の読みものと同じ部品と同じ形。
import { useState } from "react";
import { ChevronIcon } from "../ui/icons";
import { Button } from "../ui/kit";
import { MonosashiSheet, ShubunSheet } from "../ui/lazyScreens";
import { ModalSheet } from "../ui/ModalSheet";
import cumulus from "./art/sora-cumulus.webp";
import deep from "./art/sora-deep.webp";
import overcast from "./art/sora-overcast.webp";
import pale from "./art/sora-pale.webp";
import { MONOSASHI_TITLE, SHUBUN_TITLE, SORA_MINUTES } from "./catalog";
import { P, Phrases, S } from "./ReadingSheet";
import { SORA, type SoraBlock } from "./sora";
import { BlueYear, VaporFall } from "./soraFigs";
import "./sora.css";

const SOURCES = new Map(SORA.sources.map((s) => [s.id, s]));
const NUM = ["一", "二", "三", "四", "五", "六", "七", "八"] as const;

/** 四枚の空。終わりの節では、それぞれが思って作られた季節の名が付く。 */
export const FOUR = [
  { src: cumulus, alt: "上へ積み重なる白い雲", name: "夏を思って" },
  { src: overcast, alt: "空をふさぐ灰色の雲", name: "日本海の側の冬を思って" },
  { src: pale, alt: "少し白い青い空", name: "春を思って" },
  { src: deep, alt: "青い空に並ぶ小さな雲", name: "秋を思って" },
] as const;

export const SORA_FIGS = {
  blueYear: { fig: <BlueYear />, caption: "宇都宮で、1931年6月からの1年、人の目が、晴れた日の空を色見本とくらべた記録。見本は0から14まであり、図はその下のほうだけです。色は、月ごとの差が分かるように付けた目安です" },
  vaporFall: { fig: <VaporFall />, caption: "高知の地上の平年値（1991〜2020年）。地上の蒸気圧を、箱の高さで表した模式図。空の上までの全部の量ではありません。青の記録とは、町も年もちがいます" },
} as const;

/** 共通ページの四章と、秋分の読みものへの行き先。その画面で開けない話は出さない。 */
function ShadowGo() {
  const [open, setOpen] = useState<"mono" | "shubun" | null>(null);
  const close = () => setOpen(null);
  if (!MonosashiSheet && !ShubunSheet) return null;
  return (
    <div className="rd-go">
      {MonosashiSheet && (
        <Button kind="quiet" aria-haspopup="dialog" onClick={() => setOpen("mono")}>
          <small>影の長さの一年は</small>
          <b>{`「${MONOSASHI_TITLE}」四章へ`}</b>
          <ChevronIcon dir="right" />
        </Button>
      )}
      {ShubunSheet && (
        <Button kind="quiet" aria-haspopup="dialog" onClick={() => setOpen("shubun")}>
          <small>春分と秋分の、同じ昼と、ちがう暖かさは</small>
          <b>{`秋分「${SHUBUN_TITLE}」へ`}</b>
          <ChevronIcon dir="right" />
        </Button>
      )}
      {open === "mono" && MonosashiSheet && <MonosashiSheet onClose={close} start="height" />}
      {open === "shubun" && ShubunSheet && <ShubunSheet onClose={close} />}
    </div>
  );
}

function BlockOf({ b }: { b: SoraBlock }) {
  switch (b.k) {
    case "p":
      return <P s={b.s} sources={SOURCES} />;
    case "fig":
      return (
        <figure className="rd-door-mini rd-fig">
          {SORA_FIGS[b.fig].fig}
          <figcaption>
            <Phrases text={SORA_FIGS[b.fig].caption} />
          </figcaption>
        </figure>
      );
    case "four":
      return (
        <figure className="rd-four">
          <ul>
            {FOUR.map((x) => (
              <li key={x.alt}>
                <img src={x.src} alt={x.alt} width={640} height={640} loading="lazy" decoding="async" />
                {b.named && <span>{x.name}</span>}
              </li>
            ))}
          </ul>
          <figcaption>挿絵：ChatGPT（AI 生成）</figcaption>
        </figure>
      );
    case "go":
      return <ShadowGo />;
  }
}

export function SoraSheet({ onClose }: { onClose: () => void }) {
  return (
    <ModalSheet title={SORA.kicker} label={SORA.title} onClose={onClose} className="rd-sheet">
      <article className="rd rd-sora" data-season="autumn" aria-labelledby="rd-sora-title">
        <h2 className="rd-title rd-sora-title" id="rd-sora-title">
          <Phrases text={SORA.title} />
        </h2>
        <p className="rd-meta">
          季節の空　<span className="rd-tail">約 {SORA_MINUTES} 分</span>
        </p>
        {SORA.sections.map((s, n) => (
          <section key={s.id} className="rd-section" aria-labelledby={`rd-sora-${s.id}`}>
            <div className="rd-sep" aria-hidden />
            <h3 id={`rd-sora-${s.id}`}>
              <span className="rd-tz" aria-hidden>
                <b>{NUM[n]}</b>
              </span>
              <span className="rd-tz-title">
                <Phrases text={s.title} />
              </span>
            </h3>
            {s.blocks.map((b, i) => (
              <BlockOf key={i} b={b} />
            ))}
          </section>
        ))}
        <section className="rd-section rd-after rd-sora-after" aria-labelledby="rd-sora-q">
          <h3 id="rd-sora-q">
            <span className="rd-theme">読み終えたら</span>
            ひとこと、ふり返り
          </h3>
          {SORA.questions.map((q) => (
            <details key={q.id} className="rd-q">
              <summary>{q.q}</summary>
              <p>{q.a}</p>
            </details>
          ))}
        </section>
        <div className="rd-basis">
          <details className="rd-fold">
            <summary>補足</summary>
            <ul>
              {SORA.notes.map((n) => (
                <li key={n.id}>
                  <S s={n} sources={SOURCES} />
                </li>
              ))}
            </ul>
          </details>
          <details className="rd-fold">
            <summary>出典</summary>
            <p className="rd-note">文の終わりの小さな点を押すと、その文の出典が開きます。</p>
            <ol className="rd-sources">
              {SORA.sources.map((s) => (
                <li key={s.id}>
                  <span className="rd-ref-id">{s.id}</span>
                  {s.url ? (
                    <a href={s.url} target="_blank" rel="noopener noreferrer">
                      {s.name}
                    </a>
                  ) : (
                    <span>{s.name}</span>
                  )}
                </li>
              ))}
            </ol>
          </details>
        </div>
      </article>
    </ModalSheet>
  );
}
