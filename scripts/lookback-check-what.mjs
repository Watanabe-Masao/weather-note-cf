// 記事の検査のうち、数が「何の数か」を材料の JSON で照らす物（docs/lookback.md 2-2章「何の数か」）。
// 数の照らしは「その数が材料のどこかにあるか」だけを見るので、一日の最高に 11 時の値を書いても、2 地点の値を入れ替えても通る。
// ここは、数のすぐ隣に「一日の最高」「宿毛」「10時」と書いてある決まった形だけを読み、その項目の値と違えば落とす。
// 読めない形は黙って通す（落ちが 0 でも、全部を照らしたことにはならない。残りはレビュー役が見る）。

const PLACES = "後免|安芸|須崎|本山|窪川|江川崎|宿毛|室戸岬";
/** 高知市のほかの、記事に出る地点（周りの地点・県の南西の端・上空の観測がある所）。名前が出た文の値は、高知の値と比べない。 */
const AWAY = new RegExp(`${PLACES}|足摺|清水|福岡|松江|潮岬`);
const NUM = "(-?\\d+(?:\\.\\d+)?)";
/** 一日の値は、小数まで書いた物だけを読む（「17℃台」「5℃未満」は、その日の値ではない）。 */
const EXACT = "(-?\\d+\\.\\d)";
/** この文字が数より前にあれば、別の日・予報・まとめた値の話かもしれないので読まない（日付は、その記事の日だけ通す）。 */
const ELSEWHERE = /前の日|前日|次の日|翌日|予報|見込み|平均|ぶり|平年|記録で|上空/;
const near = (a, b) => Math.abs(a - b) < 0.051;
const num = (v) => typeof v === "number";

function otherDay(before, date) {
  const own = `${+date.slice(5, 7)}月${+date.slice(8)}日`;
  return ELSEWHERE.test(before) || (before.match(/\d+月\d+日/g) ?? []).some((d) => d !== own);
}

/** 一日の値と、地点の日照。[形, 名前, 値を取る関数, 単位]。地点の日照のほかは高知の値なので、前にほかの地点の名前があれば読まない（「宿毛では最高気温は…」）。「3.2℃から8.1℃へ」は前の日からの動き、「17.0℃ではなく」は打ち消しなので読まない。 */
const SINGLE = [
  [new RegExp(`(?:一日の最高(?:気温)?|(?<![のでた])最高気温)は?${EXACT}℃(?!から|では)`, "g"), () => "一日の最高", (d) => d.day?.max, "℃"],
  [new RegExp(`(?:一日の最低(?:気温)?|(?<![のでた])最低気温)は?${EXACT}℃(?!から|では)`, "g"), () => "一日の最低", (d) => d.day?.min, "℃"],
  [new RegExp(`(?:雨量?は一日で|一日の雨量?は)${EXACT}mm`, "g"), () => "一日の雨", (d) => d.day?.rain, "mm"],
  [new RegExp(`(?<!の)日照は${EXACT}時間(?!から|では)`, "g"), () => "一日の日照", (d) => d.day?.sun, "時間"],
  [new RegExp(`(${PLACES})(?:は|が)?(?:日照)?${EXACT}時間`, "g"), (m) => `${m[1]}の日照`, (d, m) => d.neighbors?.find((n) => n.name === m[1])?.sunTotal, "時間"],
];
const HOURLY = [["露点", "dew", "℃"], ["湿度", "humidity", "%"], ["気温", "temp", "℃"]];

/**
 * 「前の日より」の差が何の差かを、文の言葉だけで 1 つに決める（値からは探さない）。決められなければ null。
 * 決めるのは、前の日と直に比べ（「この時季の真ん中より」は別の比べ）、言葉が 1 種類だけのとき：「最高」か「最低」、または「13時の露点」。
 */
function subjectOf(seg, prevName) {
  if (!new RegExp(`(?:前の?日|${prevName})(?:[（(][^）)]*[）)])?(?:の(?:一日の)?(?:最高|最低|同じ時刻|\\d+時)(?:気温|の気温|の露点)?)?$`).test(seg) || /1時間ごと|記録の|時から|時まで/.test(seg)) return null;
  const one = (re) => { const all = new Set(Array.from(seg.matchAll(re), (m) => m[1])); return all.size === 1 ? [...all][0] : null; };
  if (/最高|最低/.test(seg)) { const k = one(/(最高|最低)/g); return k && { name: `一日の${k}`, day: k === "最高" ? "max" : "min" }; }
  const h = one(/(\d+)時(?!間)/g), k = one(/(気温|露点)/g);
  return h && k ? { name: `${h}時の${k}`, key: k === "露点" ? "dew" : "temp", hour: +h } : null;
}

/** 書かれた差（「前の日より3.5℃高い」）。何の差かが文で決まれば、その差と照らす。決まらなければ、大きさが合う物の向きが、どれも逆のときだけ落とす。 */
function gapOf(s, data) {
  const prev = data.days?.filter((d) => d.date < data.date).at(-1);
  if (!prev || Date.parse(data.date) - Date.parse(prev.date) !== 864e5) return [];
  const prevName = `${+prev.date.slice(5, 7)}月${+prev.date.slice(8)}日`;
  if (!(/前の?日/.test(s) || s.includes(prevName)) || AWAY.test(s) || /上空|高さ|予報|平均/.test(s)) return [];
  if ((s.match(/\d+月\d+日/g) ?? []).some((d) => d !== prevName && d !== `${+data.date.slice(5, 7)}月${+data.date.slice(8)}日`)) return [];
  const diff = (k, h) => (num(data.hours?.[k]?.[h - 1]) && num(data.prevHours?.[k]?.[h - 1]) ? data.hours[k][h - 1] - data.prevHours[k][h - 1] : null);
  const out = [];
  const dayDiff = (k) => (num(data.day?.[k]) && num(prev[k]) ? data.day[k] - prev[k] : null);
  // 幅：「1時から18時の…0.6〜6.7℃高く」。その時間の気温（露点の文なら露点）の差の、いちばん小さい物と大きい物。
  for (const m of s.matchAll(/(\d+)時から(\d+)時(?:(?!\d時)[^。])*?(\d+\.\d)〜(\d+\.\d)℃(高|低)/g)) {
    const dew = s.slice(0, m.index + m[0].length).match(/気温|露点/g)?.at(-1) === "露点";
    const span = [];
    for (let h = +m[1]; h <= +m[2]; h++) span.push(diff(dew ? "dew" : "temp", h));
    if (!span.length || span.some((v) => v == null)) continue;
    const [lo, hi] = [Math.min(...span), Math.max(...span)];
    const up = near(lo, +m[3]) && near(hi, +m[4]);
    const down = near(-hi, +m[3]) && near(-lo, +m[4]);
    // 「前の日の同じ時刻より」と直に比べた幅は、大きさも合わなければ落とす。それ以外は、向きが逆のときだけ。
    const direct = new RegExp(`(?:前の?日|${prevName})(?:[（(][^）)]*[）)])?の同じ時刻より(?:も)?$`).test(m[0].slice(0, m[0].lastIndexOf(`${m[3]}〜`)));
    if (direct && !up && !down) out.push(`${m[0].slice(-12)}：${m[1]}時から${m[2]}時の${dew ? "露点" : "気温"}の、前の日との差は ${lo.toFixed(1)}〜${hi.toFixed(1)}℃`);
    if (m[5] === "高" ? down && !up : up && !down) out.push(`${m[0].slice(-12)}：${m[1]}時から${m[2]}時の${dew ? "露点" : "気温"}は、前の日より${up ? "高い" : "低い"}`);
  }
  // 1 つの差。何の差か決まらない文は、一日の最高・最低と、文に出てくる時刻の気温・露点を候補にする。
  const hours = [...s.matchAll(/(\d+)時(?!間)/g)].map((m) => +m[1]);
  const gaps = [dayDiff("max"), dayDiff("min"), ...hours.flatMap((h) => [diff("temp", h), diff("dew", h)])].filter(num);
  let from = 0;
  for (const m of s.matchAll(/より(?:も)?(\d+\.\d)℃(高|低)/g)) {
    const of = subjectOf(s.slice(from, m.index), prevName);
    from = m.index + m[0].length;
    const real = of && (of.day ? dayDiff(of.day) : diff(of.key, of.hour));
    if (num(real)) {
      if (!near(real, m[2] === "高" ? +m[1] : -m[1])) out.push(`「${m[0]}」：${of.name}は、前の日より ${Math.abs(real).toFixed(1)}℃${real > 0 ? "高い" : real < 0 ? "低い" : "（同じ）"}`);
      continue;
    }
    const hit = gaps.filter((g) => near(Math.abs(g), +m[1]));
    if (hit.length && hit.every((g) => (m[2] === "高" ? g < 0 : g > 0))) out.push(`「${m[0]}」：この大きさの差は、前の日より${hit[0] > 0 ? "高い" : "低い"}側`);
  }
  return out;
}

/** 1 つの文を照らす。返すのは、食い違いの言葉の並びと、照らした数。 */
export function whatOf(s, data) {
  const bad = [];
  let seen = 0;
  for (const [re, name, value, unit] of SINGLE)
    for (const m of s.matchAll(re)) {
      const before = s.slice(0, m.index), ofPlace = re.source.startsWith(`(${PLACES}`);
      if (otherDay(before, data.date) || (!ofPlace && AWAY.test(before))) continue;
      if (ofPlace && !/日照|日ざし|日差し/.test(s)) continue;
      const v = value(data, m);
      if (!num(v)) continue;
      seen++;
      if (!near(v, +m.at(-1))) bad.push(`「${m[0]}」：材料の${name(m)}は ${v}${unit}`);
    }
  for (const [word, key, unit] of HOURLY)
    for (const m of s.matchAll(new RegExp(`${word}は(\\d+)時の${NUM}${unit}から、?(\\d+)時の${NUM}${unit}`, "g"))) {
      if (otherDay(s.slice(0, m.index), data.date) || AWAY.test(s.slice(0, m.index))) continue;
      for (const [h, v] of [[+m[1], +m[2]], [+m[3], +m[4]]]) {
        const real = data.hours?.[key]?.[h - 1];
        if (!num(real)) continue;
        seen++;
        if (!near(real, v)) bad.push(`「${h}時の${v}${unit}」：材料の${h}時の${word}は ${real}${unit}`);
      }
    }
  bad.push(...gapOf(s, data));
  return { bad, seen };
}
