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
    $$("[data-shot]", gal).forEach((b) => (b.onclick = () => {
      $$("[data-shot]", gal).forEach((x) => x.classList.toggle("on", x === b));
      img.style.opacity = 0; setTimeout(() => { img.src = b.dataset.shot; img.alt = b.textContent; if (caption) caption.textContent = b.dataset.cap || ""; img.style.opacity = 1; }, 160);
    }));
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
