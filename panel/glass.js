import { createGlass } from "./vendor/liquidglass/liquid-glass.js";

const grid = document.getElementById("grid");
const reducedTransparency = matchMedia("(prefers-reduced-transparency: reduce)");
const lenses = new Map();
let frame = 0;

function align() {
  frame = 0;
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = window.innerHeight;
  for (const [card, { sample, lens }] of lenses) {
    const { left, top, width, height } = card.getBoundingClientRect();
    if (!width || !height) continue;
    sample.style.setProperty("--sample-x", `${-left - card.clientLeft}px`);
    sample.style.setProperty("--sample-y", `${-top - card.clientTop}px`);
    sample.style.setProperty("--sample-w", `${viewportWidth}px`);
    sample.style.setProperty("--sample-h", `${viewportHeight}px`);
    const radius = parseFloat(getComputedStyle(card).borderTopLeftRadius);
    lens.update({ radius: Math.max(0, radius - 1) });
  }
}

function schedule() {
  if (!frame && lenses.size) frame = requestAnimationFrame(align);
}

function mount() {
  const { classList, dataset } = document.body;
  const enabled = classList.contains("has-wallpaper") && dataset.card === "glass" && !reducedTransparency.matches;
  for (const [card, { sample, lens }] of lenses) {
    if (enabled && grid.contains(card)) continue;
    lens.destroy();
    sample.remove();
    lenses.delete(card);
  }
  if (!enabled) return;
  for (const card of grid.querySelectorAll(".clock, .weather, .timer")) {
    if (lenses.has(card)) continue;
    const sample = document.createElement("div");
    sample.className = "glass-sample";
    sample.setAttribute("aria-hidden", "true");
    sample.append(document.createElement("div"));
    const lens = createGlass(sample, {
      fit: true, refraction: 12, bezel: .22, curvature: 4,
      chroma: .06, specular: .17, specularWidth: 2, mapScale: .75,
    });
    card.prepend(sample);
    lenses.set(card, { sample, lens });
  }
  schedule();
}

if (grid && window.ResizeObserver && window.HTMLImageElement.prototype.decode) {
  const mutations = new MutationObserver(mount);
  mutations.observe(grid, { childList: true });
  mutations.observe(document.body, { attributes: true, attributeFilter: ["class", "data-card"] });
  grid.addEventListener("animationend", schedule);
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  window.visualViewport?.addEventListener("resize", schedule, { passive: true });
  reducedTransparency.addEventListener?.("change", mount);
  mount();
}
