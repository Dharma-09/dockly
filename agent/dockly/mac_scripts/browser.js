// Reuse a matching tab in the default browser. A root URL matches any page on
// that host. A full URL matches the same resource, with or without a fragment.
ObjC.import("Foundation");

function locationParts(value) {
  const url = $.NSURLComponents.componentsWithString(value);
  if (!url) return null;
  const host = ObjC.unwrap(url.host);
  if (!host) return null;
  return {
    host: host.toLowerCase().replace(/^www\./, ""),
    path: (ObjC.unwrap(url.percentEncodedPath) || "/").replace(/\/$/, ""),
    query: ObjC.unwrap(url.percentEncodedQuery) || "",
  };
}

function run([bundleId, requested]) {
  const app = Application(bundleId);
  if (!app.running()) return false;
  const target = locationParts(requested);
  if (!target) return false;
  const safari = bundleId === "com.apple.Safari";
  for (const window of app.windows()) {
    const tabs = window.tabs();
    for (let i = 0; i < tabs.length; i++) {
      const url = locationParts(tabs[i].url() || "");
      if (!url || url.host !== target.host) continue;
      if ((target.path || target.query) && (url.path !== target.path || url.query !== target.query)) continue;
      if (safari) {
        window.currentTab = tabs[i];
        window.visible = true;
      } else {
        window.activeTabIndex = i + 1;
        window.minimized = false;
      }
      window.index = 1;
      app.activate();
      return true;
    }
  }
  return false;
}
