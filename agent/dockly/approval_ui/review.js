"use strict";

const requests = document.getElementById("requests");
const notice = document.getElementById("notice");
const queue = document.getElementById("queue");
const previousButton = document.getElementById("previous");
const nextButton = document.getElementById("next");
const position = document.getElementById("position");
const embedded = document.body.classList.contains("island-view");
const panelOrigin = document.querySelector("main").dataset.panelOrigin;
const entries = new Map();
let selectedId;
let selectedIndex = 0;
let polling = false;
let available = true;

async function api(path, body) {
  const options = body ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  } : {};
  const response = await fetch(path, { ...options, cache: "no-store" });
  const data = await response.json();
  return { ok: response.ok, status: response.status, data };
}

function element(tag, content, className) {
  const el = document.createElement(tag);
  if (content) el.textContent = String(content).replace(/[\u0000-\u0008\u000b-\u001f\u007f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,
    (character) => "\\u" + character.charCodeAt(0).toString(16).padStart(4, "0"));
  if (className) el.className = className;
  return el;
}

function glyph(name) {
  const ns = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(ns, "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(ns, "use");
  use.setAttribute("href", "/icons.svg#" + name);
  icon.append(use);
  return icon;
}

function selectRequest(offset = 0) {
  if (!embedded) return;
  const items = Array.from(entries);
  const current = items.findIndex(([id]) => id === selectedId);
  selectedIndex = Math.max(0, Math.min(items.length - 1, (current < 0 ? selectedIndex : current) + offset));
  selectedId = items[selectedIndex]?.[0];
  for (const [id, entry] of items) entry.card.hidden = id !== selectedId;
  queue.hidden = items.length < 2;
  position.textContent = items.length ? `Request ${selectedIndex + 1} of ${items.length}` : "";
  previousButton.disabled = selectedIndex === 0;
  nextButton.disabled = selectedIndex >= items.length - 1;
}

function tellPanel(type, decision) {
  if (embedded && panelOrigin) window.parent.postMessage({ type, decision }, panelOrigin);
}

if (embedded) {
  previousButton.textContent = "‹";
  nextButton.textContent = "›";
  previousButton.onclick = () => selectRequest(-1);
  nextButton.onclick = () => selectRequest(1);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") tellPanel("dockly-approval-close");
  });
}

const requestTypes = {
  command: { title: "Shell request", field: "Shell command", icon: "terminal" },
  patch: { title: "File change request", field: "Proposed patch", icon: "folder" },
  input: { field: "Tool input", icon: "shield-alert" },
};
const choiceStyles = {
  deny: ["deny", "x", "Denial sent to Codex."],
  allow: ["approve", "check", "Approval sent to Codex."],
  defer: ["defer", "arrow-up-right", "Returned to Codex for review."],
};

function addRequest(item) {
  const card = element("article");
  const time = element("span");
  const countdown = element("span", "", "time");
  countdown.append(glyph("clock"), time);
  const heading = element("div", "", "request-title");
  const { kind, reason, content, extra } = item.review;
  const type = requestTypes[kind];
  const badge = element("span", "", "tool-icon");
  badge.append(glyph(type.icon));
  heading.append(badge, element("h2", type.title || item.tool_name), countdown);

  const body = element("div", "", "request-body");
  body.tabIndex = 0;
  body.setAttribute("role", "region");
  body.setAttribute("aria-label", "Codex request");
  const payload = element("pre", content, "payload");
  payload.setAttribute("aria-label", type.field);
  body.append(element("h3", type.field), payload);
  if (reason) body.append(element("p", reason, "request-reason"));
  if (typeof item.cwd === "string" && item.cwd) {
    const directory = element("div", "", "directory");
    directory.setAttribute("role", "group");
    directory.setAttribute("aria-label", "Working directory");
    directory.append(glyph("folder"), element("span", item.cwd));
    body.append(directory);
  }
  if (extra !== null) body.append(element("h3", "Additional inputs"), element("pre", extra));
  const context = element("details", "", "request-context");
  const metadata = element("dl");
  for (const [label, value] of [["Tool", item.tool_name], ["Codex session", item.session_id], ["Turn", item.turn_id]]) {
    if (typeof value === "string" && value) metadata.append(element("dt", label), element("dd", value));
  }
  context.append(element("summary", "Request details"), metadata);
  body.append(context);
  const buttons = element("footer", "", "buttons");
  card.append(heading, body, buttons);

  for (const choice of item.choices) {
    const [style, icon, confirmation] = choiceStyles[choice.id];
    const button = element("button", "", style);
    button.type = "button";
    button.append(glyph(icon), element("span", choice.label));
    buttons.append(button);
    button.onclick = async () => {
      for (const sibling of buttons.children) sibling.disabled = true;
      try {
        const result = await api("/api/requests/" + encodeURIComponent(item.id), { decision: choice.id });
        if (result.ok || result.status === 409) {
          card.remove();
          entries.delete(item.id);
          selectRequest();
        }
        if (result.ok) tellPanel("dockly-approval-result", choice.id);
        notice.textContent = result.ok ? confirmation
          : result.data.detail || "Dockly could not send your decision.";
        await refresh(false);
      } catch {
        notice.textContent = "Could not reach Dockly. Check the request before trying again.";
      } finally {
        for (const sibling of buttons.children) sibling.disabled = false;
      }
    };
  }
  requests.append(card);
  const entry = { card, time };
  entries.set(item.id, entry);
  return entry;
}

async function refresh(showEmpty = true) {
  if (!available || polling || document.hidden) return;
  polling = true;
  try {
    const result = await api("/api/requests");
    if (result.status === 401) {
      available = false;
      requests.replaceChildren();
      entries.clear();
      selectRequest();
      notice.textContent = result.data.detail;
      return;
    }
    if (!result.ok) throw Error();
    const visible = new Set(result.data.requests.map((item) => item.id));
    for (const [id, entry] of entries) {
      if (!visible.has(id)) {
        entry.card.remove();
        entries.delete(id);
      }
    }
    for (const item of result.data.requests) {
      const entry = entries.get(item.id) || addRequest(item);
      entry.time.textContent = Math.max(0, item.seconds_left) + "s left";
    }
    selectRequest();
    if (showEmpty) notice.textContent = entries.size ? "" : "No pending requests.";
  } catch {
    requests.replaceChildren();
    entries.clear();
    selectRequest();
    notice.textContent = "Dockly is disconnected. Retrying…";
  } finally {
    polling = false;
  }
}

async function start() {
  const code = new URLSearchParams(location.hash.slice(1)).get("code");
  if (code) {
    history.replaceState(null, "", "/");
    try {
      const result = await api("/api/pair", { code });
      if (!result.ok) { notice.textContent = result.data.detail; return; }
    } catch { notice.textContent = "Could not pair. Generate a new link on your Mac."; return; }
  }
  await refresh();
  setInterval(refresh, 1800);
  document.addEventListener("visibilitychange", () => refresh());
}

start();
