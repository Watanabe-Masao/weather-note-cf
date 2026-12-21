// 候の話：小寒・大寒の 6 候（下書き、12/22 渡辺さん「残りのものも下書きを進めて」）。決まりは ../kouNotes.ts の頭と docs/koyomi.md 3b。
// 情景・発見・暮らしは暮らし歳時記「七十二候」の説明（12/22 WebFetch で原文を写して読んだ）の中だけで書く。
// 文化・歴史は暦Wiki「七十二候」の表（宣明暦以前・貞享暦・宝暦暦以降、12/21 WebFetch の要約）。中国の名前の言い換えは字の意味から（公開前に辞書と照らす）。
import type { KouNote } from "../kouNotes";
import { KOYOMI_WIKI, KURASHI } from "./sources";

export const KOU_NOTES_KAN: Readonly<Record<string, KouNote>> = {
  芹乃栄: {
    art: {
      file: "kou-seri",
      alt: "水の張った浅い水辺に、青々とした芹の葉が群れて育つ",
      credit: "ChatGPT（AI 生成）",
    },
    head: "冬の水辺に、芹の緑",
    parts: [
      {
        stage: "情景",
        text: "芹が、盛んに育つころ。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        text: "中国の暦では、ここは「雁北郷」、雁が北へ向かう候でした。\n江戸時代の貞享暦で、日本の暦は水辺の芹に替えました。",
        sources: [KOYOMI_WIKI],
      },
      {
        stage: "暮らし",
        text: "芹は春の七草のひとつ。七日の七草粥に入れて食べられます。",
        sources: [KURASHI],
      },
    ],
    tie: "芹",
    checked: "2026-12-22",
  },
  水泉動: {
    art: {
      file: "kou-shimizu",
      alt: "霜と薄い雪の残る草むらの中で、小さな泉の水がにじみ出ている",
      credit: "ChatGPT（AI 生成）",
    },
    head: "土の下の、泉のぬくもり",
    parts: [
      {
        stage: "情景",
        text: "地中で凍っていた泉が、動き始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "名前の読みは「しみずあたたかをふくむ」。\n寒さの底へ向かうなか、暦は土の下の泉に、かすかなあたたかさを見ていました。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        text: "中国の暦では、水泉動は冬至の末候にありました。\n貞享暦ではここは「風気乃行」。宝暦暦で、水泉動がこの場所に移ってきました。",
        sources: [KOYOMI_WIKI],
      },
    ],
    tie: "泉",
    checked: "2026-12-22",
  },
  雉始雊: {
    art: {
      file: "kou-kiji",
      alt: "枯れ草の野に立ち、首を上げて鳴く雄の雉",
      credit: "ChatGPT（AI 生成）",
    },
    head: "野に響く、雉の声",
    parts: [
      { stage: "情景", text: "雉が、鳴き始めるころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "雄がケーンケーンと甲高い声をあげて、求愛します。\n冬の野に、春の支度の声が混じりはじめます。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        text: "中国の暦でも、ここは雉の候（野雉始雊）でした。\n字がひとつ減っただけで、同じ鳥がずっとこの場所にいます。",
        sources: [KOYOMI_WIKI],
      },
    ],
    tie: "雉",
    checked: "2026-12-22",
  },
  款冬華: {
    art: {
      file: "kou-fukinoto",
      alt: "解けかけた雪と落ち葉のあいだから顔を出す、ふきのとう",
      credit: "ChatGPT（AI 生成）",
    },
    head: "雪の間から、ふきのとう",
    parts: [
      {
        stage: "情景",
        text: "雪の下から、ふきのとうが顔を出すころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "名前の「款冬」は、ふきのこと。\n寒さのきわまる大寒の入口に、もう花の候が置かれています。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        text: "中国の暦では、ここは鶏の候（鶏始乳）でした。\n貞享暦で日本の暦はふきの花に替え、鶏の候は大寒の終わりへ移しました。",
        sources: [KOYOMI_WIKI],
      },
      {
        stage: "暮らし",
        text: "香りが強く、ほろ苦いふきのとうは、早春の味です。",
        sources: [KURASHI],
      },
    ],
    tie: "款冬",
    checked: "2026-12-22",
  },
  水沢腹堅: {
    art: {
      file: "kou-sawamizu",
      alt: "枯れた葦に囲まれ、一面に厚い氷の張った沢",
      credit: "ChatGPT（AI 生成）",
    },
    head: "沢に張る、厚い氷",
    parts: [
      {
        stage: "情景",
        text: "沢に、厚い氷が張りつめるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "沢に流れる水さえ凍る、厳しい冬ならではの景色です。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        text: "中国の暦では、この氷の候は大寒の末候にありました。\nここは「鷙鳥厲疾」、鷹のような猛禽の候でした。\n日本の暦は氷の候を一つ前へ移し、大寒の終わりを鶏に渡しました。",
        sources: [KOYOMI_WIKI],
      },
    ],
    tie: "沢",
    checked: "2026-12-22",
  },
  鶏始乳: {
    art: {
      file: "kou-niwatori",
      alt: "藁の巣にうずくまる茶色の鶏と、そばの白い卵",
      credit: "ChatGPT（AI 生成）",
    },
    head: "春を待つ、鶏の卵",
    parts: [
      {
        stage: "情景",
        text: "鶏が鳥屋（とや）に入って、卵を産み始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "昔の鶏は、冬のあいだ卵を産むことが少なく、春が近づくと産みはじめたといいます。\n大寒の終わりの候は、春の近さを卵で知らせています。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        text: "中国の暦では、この鶏の候は大寒の初候にありました。\n日本の暦は、立春のすぐ手前へ移しています。",
        sources: [KOYOMI_WIKI],
      },
    ],
    tie: "鶏",
    checked: "2026-12-22",
  },
};
