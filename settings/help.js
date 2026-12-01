/* Help for the control panel: hover tips on everything, and short guided tours ("show me how").
   Pure add-on: it only reads the page, so it never changes your settings. */
(function () {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // ---------------------------------------------------------------- hover tips
  // Anything with a data-tip (or a normal title) shows a styled tip; RULES give tips to the parts the editor draws itself.
  const RULES = [
    ["#save", "Save your changes. The phone updates within a second."],
    ["#phoneChip", "Shows whether a phone is connected. Click to open Connect phone."],
    ["#helpBtn", "Short guided tours: change an icon, edit a card, change colours, connect a phone."],
    ["#tabs [data-tab=layout]", "Layout: place cards and buttons on your phone's pages."],
    ["#tabs [data-tab=actions]", "Control Deck: the buttons on your phone. Change their name, icon and what they do."],
    ["#tabs [data-tab=look]", "Look: colours, card style, and phone behaviour like dimming."],
    ["#tabs [data-tab=connect]", "Connect phone: pair a phone with a QR code and manage paired phones."],
    ["#openTemplates", "Ready-made pages (Desk, Coding, System...). Add keeps your pages; Replace starts fresh."],
    ["#palSearch", "Type to find a card, for example “clock” or “github”."],
    [".pal", (el) => `Click to add the “${(el.querySelector("span") || el).textContent.trim()}” card to this page. Then drag it where you want it.`],
    ["#pageChips .chip", "Click to edit this page. Each page is one screen you swipe to on the phone."],
    ["#addPage", "Add another page (swipe left or right on the phone to change pages)."],
    ["#undo", "Undo the last change (Ctrl+Z)."], ["#redo", "Redo (Ctrl+Y)."],
    ["#renamePage", "Rename this page."], ["#delPage", "Delete this page."],
    ["#orientSeg [data-v=land]", "Preview the phone lying down (landscape)."], ["#orientSeg [data-v=port]", "Preview the phone held upright (portrait)."],
    ["#editor .w .rz", "Drag this corner to resize the card."],
    ["#editor .w", "Click to select and edit its options. Drag to move it. Drag the corner to resize. Press Delete to remove."],
    ["#props [data-geo]", "Position and size on the grid (X across, Y down, W wide, H tall)."],
    ["#props [data-opt]", "An option for this card. Changes show in the live preview straight away."],
    ["#props #pAction", "Which Control Deck button this card runs when tapped."],
    ["#pDup", "Make a copy of this card."], ["#pDel", "Remove this card from the page."],
    ["#addAction", "Create a new button, then give it an icon and tell it what to do."],
    ["#actSearch", "Search your buttons by name, website or command."],
    ["#actKinds .kchip", "Show only this kind of button."],
    [".act .a-iconbtn", "Click to change this button's icon: pick a logo or type any emoji."],
    [".act .act-name", "The button's name. It shows under the icon on the phone (you can hide names in Look)."],
    [".act select[data-f=kind]", "What the button does: open a website (url), start a program (app), open a browser (browser), run a command, press a hotkey, a media key, or lock/sleep the PC."],
    [".act [data-f=value]", "What to open or run, for example https://github.com or code or ctrl+shift+p."],
    [".act [data-test]", "Run this button now on this PC to check that it works."],
    [".act [data-del]", "Delete this button."],
    [".act .a-id", "Which pages use this button."],
    ["#accentSwatches .sw", "Use this accent colour on the phone."], ["#bgSwatches .sw", "Use this background colour on the phone."],
    ["#cardSeg button", "How the cards look: Glass (see-through), Solid, or Outline."],
    ["#densitySeg button", "Space between cards."],
    ["#radius", "How round the card corners are."],
    ["#dimSel", "Dim the phone to a dark clock when you are not using it, to save battery. Tap to wake."],
    ["#labelsOn", "Show the button's name under its icon."], ["#hapticsOn", "The phone vibrates when you tap a button and when the PC has done it."], ["#soundOn", "A soft click sound when you tap a button."], ["#islandOn", "A small now-playing pill at the top of the phone."],
    ["#lan", "Lets a phone on your Wi-Fi connect. Save and restart Dockly after turning this on."],
    ["#newCode", "Make a fresh pairing code (each code works once for 10 minutes)."],
    ["#rotate", "Sign every phone out. They each need to pair again."],
    ["#deviceList [data-rm]", "Remove this phone. It will need to pair again."],
  ];
  const tip = document.createElement("div"); tip.id = "tip"; document.body.appendChild(tip);
  let tipFor = null;
  function textFor(el) {
    if (el.dataset && el.dataset.tip) return el.dataset.tip;
    if (el.hasAttribute("title")) { el.dataset.tip = el.getAttribute("title"); el.removeAttribute("title"); return el.dataset.tip; }
    return null;
  }
  function find(target) {
    for (let el = target; el && el !== document.body; el = el.parentElement) {
      const direct = textFor(el); if (direct) return [el, direct];
      for (const [sel, t] of RULES) if (el.matches && el.matches(sel)) return [el, typeof t === "function" ? t(el) : t];
    }
    return null;
  }
  function show(el, text) {
    tipFor = el; tip.textContent = text; tip.classList.add("on");
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    let x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    let y = r.top - h - 10, below = false; if (y < 8) { y = r.bottom + 10; below = true; }
    tip.style.left = x + "px"; tip.style.top = y + "px"; tip.classList.toggle("below", below);
    tip.style.setProperty("--ax", Math.max(14, Math.min(w - 14, r.left + r.width / 2 - x)) + "px");
  }
  const hide = () => { tipFor = null; tip.classList.remove("on"); };
  let timer = null;
  document.addEventListener("mouseover", (e) => {
    clearTimeout(timer);
    const f = find(e.target); if (!f) return hide();
    if (f[0] === tipFor) return;
    timer = setTimeout(() => show(f[0], f[1]), 380);
  });
  document.addEventListener("mouseout", (e) => { if (!e.relatedTarget || !tipFor || !tipFor.contains(e.relatedTarget)) { clearTimeout(timer); hide(); } });
  document.addEventListener("pointerdown", () => { clearTimeout(timer); hide(); }, true);
  document.addEventListener("focusin", (e) => { const f = find(e.target); if (f) show(f[0], f[1]); });
  document.addEventListener("focusout", hide);
  addEventListener("scroll", hide, true);

  // ---------------------------------------------------------------- guided tours
  const tab = (name) => () => { const b = $(`#tabs [data-tab="${name}"]`); if (b && !b.classList.contains("on")) b.click(); };
  const TOURS = [
    { id: "icon", icon: "🖼️", name: "Change a button's icon", hint: "Pick a logo or any emoji for a button",
      steps: [
        { pre: tab("actions"), sel: "#actionList .act .a-iconbtn", title: "1. Click the icon", text: "Every button has an icon on its left. Click it to open the icon picker, then choose a logo (YouTube, Gmail...) or type any emoji." },
        { pre: tab("actions"), sel: "#actionList .act .act-name", title: "2. Name it", text: "The name shows under the icon on the phone. You can hide all names in the Look tab." },
        { pre: tab("actions"), sel: "#actionList .act .act-row", title: "3. Say what it does", text: "Choose the kind (website, app, hotkey...) and type the value, for example https://github.com or ctrl+s." },
        { pre: tab("actions"), sel: "#actionList .act [data-test]", title: "4. Try it", text: "Test runs the button right now on this PC, so you know it works before you use it on the phone." },
        { pre: tab("layout"), sel: "#palette .pal[data-type=button]", title: "5. Put it on a page", text: "Add a “Control Deck button” card, then pick your button in the card's options on the right." },
        { pre: tab("layout"), sel: "#save", title: "6. Save", text: "Press Save. The phone shows the new icon within a second." },
      ] },
    { id: "card", icon: "🧩", name: "Move, resize and edit a card", hint: "Drag cards around and change their options",
      steps: [
        { pre: tab("layout"), sel: "#editor .w", title: "1. Click a card", text: "This grid is your phone's screen. Click a card to select it. Drag it to move it; drag its bottom-right corner to resize it." },
        { pre: () => { tab("layout")(); const w = $("#editor .w"); if (w && !$("#editor .w.sel")) { w.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: 5, clientY: 5, button: 0 })); document.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })); } }, sel: "#props", title: "2. Edit its options", text: "The selected card's options appear here: its size, style, text and more. Every change shows in the preview straight away." },
        { pre: tab("layout"), sel: ".phone", title: "3. Watch the preview", text: "This is what the phone shows right now. Switch between landscape and portrait with the buttons above it." },
        { pre: tab("layout"), sel: "#palette", title: "4. Add more cards", text: "Click any card in this list to add it to the page, then drag it into place. Use the search box to find one." },
        { pre: tab("layout"), sel: "#openTemplates", title: "5. Or start from a template", text: "Templates are ready-made pages. Add keeps what you have; Replace starts fresh." },
        { pre: tab("layout"), sel: "#save", title: "6. Save", text: "Press Save and the phone updates within a second." },
      ] },
    { id: "look", icon: "🎨", name: "Change colours and style", hint: "Accent colour, card style, dimming",
      steps: [
        { pre: tab("look"), sel: "#accentSwatches", title: "1. Pick an accent colour", text: "The accent colour is used for highlights on every card. Choose one or make your own." },
        { pre: tab("look"), sel: "#cardSeg", title: "2. Card style", text: "Glass is see-through, Solid is flat, Outline shows just a border. Spacing and roundness are next to it." },
        { pre: tab("look"), sel: "#dimSel", title: "3. Save battery", text: "Dim the phone to a dark clock after a while. Tap the phone to wake it." },
        { pre: tab("look"), sel: "#labelsOn", title: "4. Names under icons", text: "Turn names off for bigger, icon-only buttons." },
      ] },
    { id: "connect", icon: "📱", name: "Connect my phone", hint: "Scan a QR code to pair a phone",
      steps: [
        { pre: tab("connect"), sel: "#lan", title: "1. Allow Wi-Fi", text: "Switch this on so a phone on your Wi-Fi can connect. Save and restart Dockly after turning it on." },
        { pre: tab("connect"), sel: "#qrWrap", title: "2. Scan the QR", text: "Open the phone's camera and point it here. On an iPhone, then tap Share → Add to Home Screen for a full-screen app." },
        { pre: tab("connect"), sel: "#pairCode", title: "3. Or type the code", text: "If you can't scan, type this code on the phone. Each code works once and expires in 10 minutes." },
        { pre: tab("connect"), sel: "#deviceList", title: "4. Your phones", text: "Connected phones appear here. You can remove one at any time." },
      ] },
  ];

  const modal = $("#helpModal"), hole = $("#tourHole"), box = $("#tourBox");
  function renderHelp() {
    $("#helpList").innerHTML = TOURS.map((t) => `<button class="help-item" data-tour="${t.id}"><i>${t.icon}</i><span><b>${t.name}</b><small>${t.hint}</small></span><em>Show me ›</em></button>`).join("");
    $$("#helpList [data-tour]").forEach((b) => b.onclick = () => { modal.hidden = true; startTour(b.dataset.tour); });
  }
  let cur = null, idx = 0;
  function place() {
    if (!cur) return;
    const st = cur.steps[idx]; const el = $(st.sel);
    if (!el) { hole.style.display = "none"; box.style.left = "50%"; box.style.top = "30%"; box.style.transform = "translateX(-50%)"; return; }
    el.scrollIntoView({ block: "center", behavior: "instant" });
    const r = el.getBoundingClientRect(), pad = 6;
    Object.assign(hole.style, { display: "block", left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + pad * 2 + "px", height: r.height + pad * 2 + "px" });
    box.style.transform = "none";
    const bw = box.offsetWidth, bh = box.offsetHeight;
    let x = Math.max(12, Math.min(innerWidth - bw - 12, r.left + r.width / 2 - bw / 2));
    let y = r.bottom + 16; if (y + bh > innerHeight - 12) y = Math.max(12, r.top - bh - 16);
    if (y < 12) y = 12;
    box.style.left = x + "px"; box.style.top = y + "px";
  }
  function step(i) {
    idx = Math.max(0, Math.min(cur.steps.length - 1, i)); const st = cur.steps[idx];
    try { st.pre && st.pre(); } catch (e) {}
    setTimeout(() => {
      $("#tourTitle").textContent = st.title; $("#tourText").textContent = st.text;
      $("#tourCount").textContent = `${idx + 1} / ${cur.steps.length}`;
      $("#tourBack").style.visibility = idx ? "visible" : "hidden";
      $("#tourNext").textContent = idx === cur.steps.length - 1 ? "Done" : "Next ›";
      place();
    }, 140);
  }
  function startTour(id) {
    cur = TOURS.find((t) => t.id === id); if (!cur) return;
    $("#tour").hidden = false; step(0);
  }
  function endTour() { cur = null; $("#tour").hidden = true; }
  $("#tourNext").onclick = () => (idx >= cur.steps.length - 1 ? endTour() : step(idx + 1));
  $("#tourBack").onclick = () => step(idx - 1);
  $("#tourSkip").onclick = endTour;
  addEventListener("resize", place);
  addEventListener("keydown", (e) => { if (!cur) return; if (e.key === "Escape") endTour(); else if (e.key === "ArrowRight") $("#tourNext").click(); else if (e.key === "ArrowLeft") $("#tourBack").click(); });

  $("#helpBtn").onclick = () => { renderHelp(); modal.hidden = false; };
  $("#closeHelp").onclick = () => (modal.hidden = true);
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.hidden = true; });
  window.DOCKLY_TOUR = startTour;
})();
