// Waits for the page to come to rest, instead of a fixed sleep (#182): no running (finite)
// animation, no request in flight, and nothing that scrolls or slides (strips, sheets, drums)
// moved for `quiet` ms — longer than the strip's settle (140 ms), so a glide that is about to
// be corrected is not taken for rest. Resolves with the ms it took; never later than `max`.
(() => {
  let inflight = 0;
  const f = window.fetch;
  window.fetch = function (...a) {
    inflight++;
    return f.apply(this, a).finally(() => inflight--);
  };
  const movers = ".strip, .sheet, .msheet, .sheet-body, .band-map, .drum-pane, .lt-chart, .compare-summary";
  const sig = () =>
    JSON.stringify(
      [...document.querySelectorAll(movers)].map((e) => {
        const r = e.getBoundingClientRect();
        return [e.scrollLeft | 0, e.scrollTop | 0, r.top | 0, r.left | 0, r.height | 0];
      }),
    );
  const running = () =>
    document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getComputedTiming().iterations !== Infinity).length;
  window.__calm = (max = 3000, quiet = 250) =>
    new Promise((res) => {
      const t0 = performance.now();
      let last = "";
      let since = t0;
      const st = (window.__calmState = { t0, tick: null, guard: false, done: false });
      const tick = () => {
        const now = performance.now();
        st.tick = now;
        const s = sig();
        if (s !== last || running() > 0 || inflight > 0) {
          if (s !== last) last = s;
          since = now;
        }
        if (now - since >= quiet || now - t0 >= max) return done(now);
        requestAnimationFrame(tick);
      };
      // 画面が描かれない間（requestAnimationFrame が止まる）でも、max を過ぎたら必ず返す（11/30：e2e が CI で4回止まった。
      // 止まった場所はどれも、この待ちか、ページの中で動く確かめの最中。rAF だけで待つと、描画が止まると永遠に返らない）。
      let finished = false;
      const done = (now) => {
        if (finished) return;
        finished = true;
        st.done = true;
        clearTimeout(guard);
        res(Math.round(now - t0));
      };
      const guard = setTimeout(() => ((st.guard = true), done(performance.now())), max + 100);
      requestAnimationFrame(tick);
    });
  // 11/30（#624 の続き）：e2e.py は __calm を待ち切らず、始めるだけにして、終わったか（__calmDone）を短い問い合わせで見に行く。
  // 返らないときに、どこが止まっているかを読めるよう、いまの calm の様子を __calmState に残す。
  window.__calmStart = (max = 3000) => {
    window.__calmDone = undefined;
    window.__calm(max).then((t) => (window.__calmDone = t));
  };
})();
