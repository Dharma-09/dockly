/* Dockly docs: copy buttons, phone gallery tabs, scroll-spy table of contents, lightbox, mobile menu. No dependencies. */
(function () {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // copy buttons on code blocks
  $$(".code").forEach((box) => {
    const b = document.createElement("button"); b.textContent = "Copy"; box.appendChild(b);
    b.onclick = async () => {
      const text = $("pre", box).innerText.replace(/^\$ /gm, "");
      try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); }
      b.textContent = "Copied ✓"; setTimeout(() => (b.textContent = "Copy"), 1500);
    };
  });

  // phone gallery
  const gal = $("#gallery");
  if (gal) {
    const img = $("img", gal), caption = $("#galCap");
    // Preload every screenshot and only swap the picture once the new one has loaded (on a slow connection the old page
    // used to stay visible under the newly selected tab).
    const cache = {};
    const preload = (src) => cache[src] || (cache[src] = new Promise((res) => { const im = new Image(); im.onload = im.onerror = () => res(src); im.src = src; }));
    let token = 0;
    $$("[data-shot]", gal).forEach((b) => (b.onclick = () => {
      $$("[data-shot]", gal).forEach((x) => x.classList.toggle("on", x === b));
      const my = ++token; img.style.opacity = 0; if (caption) caption.textContent = b.dataset.cap || "";
      Promise.all([preload(b.dataset.shot), new Promise((r) => setTimeout(r, 160))]).then(() => {
        if (my !== token) return;             // a newer tab was chosen meanwhile
        img.src = b.dataset.shot; img.alt = b.textContent; img.style.opacity = 1;
      });
    }));
    setTimeout(() => $$("[data-shot]", gal).forEach((b) => preload(b.dataset.shot)), 800);
    img.style.transition = "opacity .16s";
    let i = 0; const btns = $$("[data-shot]", gal);
    const auto = setInterval(() => { if (document.hidden) return; i = (i + 1) % btns.length; btns[i].click(); }, 4200);
    gal.addEventListener("pointerdown", () => clearInterval(auto));
  }

  // scroll-spy
  const links = $$(".toc a"), secs = links.map((a) => $(a.getAttribute("href"))).filter(Boolean);
  const spy = () => {
    let cur = secs[0];
    for (const s of secs) if (s.getBoundingClientRect().top < 140) cur = s;
    links.forEach((a) => a.classList.toggle("on", cur && a.getAttribute("href") === "#" + cur.id));
  };
  addEventListener("scroll", spy, { passive: true }); spy();

  // lightbox
  const lb = document.createElement("div"); lb.className = "lightbox"; lb.innerHTML = "<img alt=''>"; document.body.appendChild(lb);
  document.addEventListener("click", (e) => {
    const s = e.target.closest(".shot img"); if (s) { $("img", lb).src = s.src; lb.classList.add("on"); }
    else if (lb.classList.contains("on")) lb.classList.remove("on");
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape") lb.classList.remove("on"); });

  // mobile menu
  const menu = $(".menu-btn"), nav = $(".top nav");
  if (menu) { menu.onclick = () => nav.classList.toggle("open"); $$("a", nav).forEach((a) => (a.onclick = () => nav.classList.remove("open"))); }
})();
