/* Makes the Claude Code cards (claude.js) fit ANY card size and ANY phone: it measures how much room each row/section really has and
   switches the card to a denser layout (cc-l1 .. cc-l3) and a narrower one (cc-narrow, cc-xnarrow) so nothing ever overlaps.
   Pure layout helper: it only adds CSS classes. */
(function () {
  const SEL = ".cc-list, .cc-ap, .cc-use";
  function level(per, steps) { let l = 0; for (const s of steps) if (per < s) l++; return l; }   // steps: row heights below which to get denser
  function fit(el) {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    el.classList.toggle("cc-narrow", w < 430); el.classList.toggle("cc-xnarrow", w < 300);
    const box = el.querySelector(SEL); if (!box) return;
    const avail = box.clientHeight;
    let l = 0;
    if (box.classList.contains("cc-list")) {                       // agents: one row per session
      const n = box.querySelectorAll(".cc-row").length;
      if (n) l = level((avail - (n - 1) * 8) / n, [106, 80, 58]);   // 0 full, 1 no snippet, 2 + no numbers, 3 single line
    } else if (box.classList.contains("cc-ap")) {                  // approvals
      l = level(avail, [118, 88, 62]);
    } else if (box.classList.contains("cc-use")) {                 // usage: two blocks
      const n = box.querySelectorAll(".cc-u").length || 2;
      l = level((avail - 8) / n, [58, 40, 28]);
    }
    for (let i = 1; i <= 3; i++) el.classList.toggle("cc-l" + i, l === i);
    el.classList.toggle("cc-short", h < 130);
  }
  const ro = window.ResizeObserver ? new ResizeObserver((es) => es.forEach((e) => fit(e.target))) : null;
  const watched = new WeakSet();
  function attach(el) {
    if (watched.has(el)) return; watched.add(el);
    if (ro) ro.observe(el);
    const box = el.querySelector(SEL);
    if (box) new MutationObserver(() => requestAnimationFrame(() => fit(el))).observe(box, { childList: true });   // rows came or went
    requestAnimationFrame(() => fit(el));
  }
  const scan = () => document.querySelectorAll(".cc").forEach(attach);
  let pending = false;   // one scan per frame at most (the page redraws widgets every second)
  new MutationObserver(() => { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; scan(); }); }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("resize", () => document.querySelectorAll(".cc").forEach(fit));
  scan();
})();
