// Catches what `node --check` cannot: a name that is used but never defined (that is how "WX is not defined" shipped).
// Run from the repo root:  npx eslint@9 -c tests/eslint.config.mjs "panel/*.js" "settings/*.js"
const browser = Object.fromEntries([
  "window", "document", "navigator", "location", "history", "localStorage", "sessionStorage", "console", "fetch", "setTimeout", "clearTimeout",
  "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame", "performance", "Date", "Math", "JSON", "Promise", "URL",
  "URLSearchParams", "WebSocket", "Image", "Audio", "Notification", "Intl", "Event", "CustomEvent", "KeyboardEvent", "MouseEvent", "PointerEvent",
  "AbortController", "FormData", "Blob", "FileReader", "ResizeObserver", "MutationObserver", "IntersectionObserver", "HTMLElement", "Element", "Node",
  "getComputedStyle", "matchMedia", "screen", "atob", "btoa", "encodeURIComponent", "decodeURIComponent", "encodeURI", "alert", "confirm", "prompt",
  "TextEncoder", "TextDecoder", "AudioContext", "webkitAudioContext", "crypto", "queueMicrotask", "structuredClone", "devicePixelRatio", "innerWidth",
  "innerHeight", "scrollTo", "open", "close", "addEventListener", "removeEventListener", "dispatchEvent", "caches", "indexedDB", "Worker", "Path2D",
  "DOMParser", "XMLSerializer", "OffscreenCanvas", "CSS", "SVGElement", "Touch", "TouchEvent", "ClipboardItem", "BroadcastChannel", "WakeLock",
].map((n) => [n, "readonly"]));

export default [{
  files: ["**/*.js"],
  languageOptions: { ecmaVersion: 2022, sourceType: "script", globals: browser },
  rules: { "no-undef": "error" },
}];
