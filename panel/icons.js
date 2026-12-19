/* App-icon library: the app's own logo, drawn big with NO coloured tile around it. Inline SVG - no image
   files, no network. An action's `icon` field is an emoji ("🔒") or "ic:<name>" (e.g. "ic:youtube").
   Logos are simplified original drawings in each service's colours, not official artwork.
   Usage: DOCKLY_ICON("ic:youtube") -> HTML string.   DOCKLY_ICON_LIST -> [{key,label,group}] for pickers. */
(function () {
  const S = (body, extra = "") => `<svg viewBox="0 0 64 64" ${extra} stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  const W = "#fff";
  const FONT = "system-ui,-apple-system,Segoe UI,sans-serif";

  const speaker = `<path d="M8 25h10l16-12.5v39L18 39H8z" fill="${W}"/>`;
  const gear = (() => {
    let t = ""; for (let i = 0; i < 8; i++) t += `<line x1="32" y1="5" x2="32" y2="14" transform="rotate(${i * 45} 32 32)"/>`;
    return `<g stroke="${W}" stroke-width="7" fill="none"><circle cx="32" cy="32" r="15"/>${t}</g>`;
  })();
  const burst = (() => {
    let t = ""; for (let i = 0; i < 6; i++) t += `<line x1="32" y1="5" x2="32" y2="59" transform="rotate(${i * 30} 32 32)"/>`;
    return `<g stroke="#e8855f" stroke-width="6.5">${t}</g>`;
  })();

  // today's date, like the real Calendar icon
  const calendar = () => {
    const d = new Date(), wd = d.toLocaleDateString("en", { weekday: "short" }).toUpperCase();
    return { svg: S(`<rect x="3" y="3" width="58" height="58" rx="13" fill="#fff"/><path d="M3 16a13 13 0 0 1 13-13h32a13 13 0 0 1 13 13v6H3z" fill="#ff3b30"/>
      <text x="32" y="19" font-size="12" font-weight="700" fill="#fff" text-anchor="middle" font-family="${FONT}">${wd}</text>
      <text x="32" y="54" font-size="31" font-weight="300" fill="#1c1c1e" text-anchor="middle" font-family="${FONT}">${d.getDate()}</text>`), label: "Calendar", group: "Apps" };
  };

  // Entries: { label, group, svg, tint? }. `tint` recolours the white glyph (system / media / editor icons).
  const ICONS = {
    // ----- apps / services (own colours) -----
    youtube:  { label: "YouTube", group: "Apps", svg: S(`<rect x="2" y="12" width="60" height="40" rx="13" fill="#ff0033"/><path d="M26 22v20l18-10z" fill="#fff"/>`) },
    ytmusic:  { label: "YouTube Music", group: "Apps", svg: S(`<circle cx="32" cy="32" r="27" fill="#ff0033"/><circle cx="32" cy="32" r="18" fill="none" stroke="#fff" stroke-width="3.5"/><path d="M27 23.5v17l14.5-8.5z" fill="#fff"/>`) },
    spotify:  { label: "Spotify", group: "Apps", svg: S(`<circle cx="32" cy="32" r="29" fill="#1ed760"/><g fill="none" stroke="#0b0b0b" stroke-linecap="round"><path d="M15 23q17-5 34 2" stroke-width="5"/><path d="M17 33q15-4 30 1" stroke-width="4.2"/><path d="M19.5 42q12-3 25 1" stroke-width="3.4"/></g>`) },
    netflix:  { label: "Netflix", group: "Apps", svg: S(`<rect x="13" y="3" width="10" height="58" fill="#b20710"/><rect x="41" y="3" width="10" height="58" fill="#b20710"/><path d="M13 3h10l28 58H41z" fill="#e50914"/>`, 'stroke="none"') },
    twitch:   { label: "Twitch", group: "Apps", svg: S(`<path d="M8 4h50v34L44 52H32l-9 9v-9H8z" fill="#9146ff"/><rect x="29" y="16" width="5.5" height="16" rx="1" fill="#fff" stroke="none"/><rect x="42" y="16" width="5.5" height="16" rx="1" fill="#fff" stroke="none"/>`, 'stroke="none"') },
    appletv:  { label: "Apple TV", group: "Apps", svg: S(`<rect x="3" y="3" width="58" height="58" rx="14" fill="#0b0b0d" stroke="#3a3a3c" stroke-width="1.5"/><g transform="translate(0 -4)"><path d="M32 24C29 21.500 23 21 20 26C16.500 31.500 19.500 42 24.500 46C26.500 47.500 28.500 46.500 30 46C31.500 45.500 33 45.500 34.500 46C36.500 46.800 38.500 47 40.500 44C42 42 43 40 43.500 38.500C40 37 38.500 32.500 41 29C42 27.500 43 27 44 26.500C41.500 23 36 21.500 32 24Z" fill="#fff" stroke="none"/><path d="M32 22C31.500 18 34 14.500 38 14C38.500 18 36 21.500 32 22Z" fill="#fff" stroke="none"/></g><text x="32" y="56.500" font-size="15" font-weight="700" fill="#fff" text-anchor="middle" font-family="${FONT}" letter-spacing="1">tv</text>`) },
    yahoo:    { label: "Yahoo", group: "Apps", svg: S(`<rect x="4" y="4" width="56" height="56" rx="14" fill="#6001d2" stroke="none"/><path d="M14 20l9 0 6 11 6-11h9l-12 21v10h-8V41z" fill="#fff" stroke="none"/><path d="M45 18h6l-3 12h-6z" fill="#fff" stroke="none"/><circle cx="45" cy="38" r="3.500" fill="#fff" stroke="none"/>`) },
    whatsapp: { label: "WhatsApp", group: "Apps", svg: S(`<circle cx="32" cy="32" r="29" fill="#25d366" stroke="none"/><path d="M32 13.500a18.500 18.500 0 0 0-15.900 27.800L13.500 50.500l9.600-2.500A18.500 18.500 0 1 0 32 13.500z" fill="#fff" stroke="none"/><path d="M25.200 23.500c-1.100.5-2.100 1.800-2.100 3.700 0 5.900 7.800 14 14.700 14 1.900 0 3.300-1.100 3.700-2.300.3-.8-.2-1.500-.9-1.900l-3.100-1.600c-.7-.4-1.600-.2-2.100.4l-1 1.300c-3.100-1.400-5.100-3.500-6.400-6.500l1.200-1.100c.6-.5.8-1.400.4-2.100l-1.600-3.100c-.4-.7-1.200-1-2.100-.6z" fill="#25d366" stroke="none"/>`) },
    prime:    { label: "Prime Video", group: "Apps", svg: S(`<text x="32" y="29" font-size="22" font-weight="800" fill="#1fb6ff" text-anchor="middle" font-family="${FONT}" textLength="56" lengthAdjust="spacingAndGlyphs">prime</text><text x="32" y="45" font-size="15" font-weight="700" fill="#fff" text-anchor="middle" font-family="${FONT}" textLength="40" lengthAdjust="spacingAndGlyphs">video</text><path d="M9 51q23 8 46 0" fill="none" stroke="#ffa31a" stroke-width="3.6"/><path d="M49 47.500l6.500 3-4 5.500" fill="none" stroke="#ffa31a" stroke-width="3.4"/>`) },
    gmail:    { label: "Gmail", group: "Apps", svg: S(`<rect x="3" y="11" width="58" height="42" rx="6" fill="#fff"/><rect x="3" y="11" width="9" height="42" rx="3" fill="#4285f4"/><rect x="52" y="11" width="9" height="42" rx="3" fill="#34a853"/><path d="M6 15l26 20 26-20" fill="none" stroke="#ea4335" stroke-width="8"/>`) },
    calendar: calendar,
    notion:   { label: "Notion", group: "Apps", svg: S(`<rect x="7" y="4" width="50" height="56" rx="7" fill="#fff"/><rect x="7" y="4" width="50" height="56" rx="7" fill="none" stroke="#1c1c1e" stroke-width="3.5"/><text x="32" y="46" font-size="38" font-weight="700" fill="#1c1c1e" text-anchor="middle" font-family="Georgia,'Times New Roman',serif">N</text>`) },
    teams:    { label: "Microsoft Teams", group: "Apps", svg: S(`<circle cx="46" cy="17" r="7.500" fill="#7b83eb" stroke="none"/><path d="M34 28h22a3 3 0 0 1 3 3v12a9 9 0 0 1-9 9h-2a9 9 0 0 1-9-9z" fill="#5059c9" stroke="none"/><circle cx="25" cy="14" r="9" fill="#7b83eb" stroke="none"/><rect x="5" y="19" width="36" height="36" rx="7" fill="#4b53bc" stroke="none"/><path d="M14 28.500h18M23 28.500v18" fill="none" stroke="#fff" stroke-width="5.500"/>`) },
    outlook:  { label: "Outlook", group: "Apps", svg: S(`<rect x="22" y="12" width="38" height="40" rx="5" fill="#28a8ea" stroke="none"/><path d="M22 20l19 15 19-15" fill="none" stroke="#0f78d4" stroke-width="4"/><rect x="22" y="40" width="38" height="12" rx="5" fill="#0364b8" stroke="none"/><rect x="4" y="18" width="30" height="30" rx="5" fill="#0f78d4" stroke="none"/><circle cx="19" cy="33" r="7" fill="none" stroke="#fff" stroke-width="4"/>`) },
    slack:    { label: "Slack", group: "Apps", svg: S(`<g stroke-width="0"><rect x="20" y="4" width="11" height="56" rx="5.5" fill="#e01e5a"/><rect x="35" y="8" width="11" height="56" rx="5.5" fill="#36c5f0" transform="translate(0 -4)"/><rect x="4" y="20" width="56" height="11" rx="5.5" fill="#2eb67d"/><rect x="8" y="35" width="56" height="11" rx="5.5" fill="#ecb22e" transform="translate(-4 0)"/></g>`) },
    epic:     { label: "Epic Games", group: "Apps", svg: S(`<path d="M10 6h44v36q0 6-5 9L32 60 15 51q-5-3-5-9z" fill="#2a2a2a"/><path d="M21 17h22v5.500H27.500v5.500h13v5.500h-13v5.500H43V45H21z" fill="#fff" stroke="none"/>`, 'stroke="none"') },
    gamepad:  { label: "Game controller", group: "Apps", svg: S(`<rect x="4" y="16" width="56" height="34" rx="17" fill="#6c5ce7"/><path d="M19 27v12M13 33h12" stroke="#fff" stroke-width="4.500" fill="none"/><circle cx="43" cy="30" r="3.200" fill="#fff" stroke="none"/><circle cx="50" cy="37" r="3.200" fill="#fff" stroke="none"/>`) },
    discord:  { label: "Discord", group: "Apps", svg: S(`<path d="M13 17q5-4 13-5l1.6 3.4q4.4-.8 8.8 0L38 12q8 1 13 5 6 9 7 21-5.5 4.6-12 6l-2.6-4.4q-2.2 1-4.4 1.6l-1.2-3.4q-6 1-12 0l-1.2 3.4q-2.200-.6-4.400-1.600L18 49q-6.500-1.400-12-6 1-12 7-26z" fill="#5865f2" stroke="none"/><ellipse cx="23.500" cy="33" rx="4.200" ry="5" fill="#fff" stroke="none"/><ellipse cx="40.500" cy="33" rx="4.200" ry="5" fill="#fff" stroke="none"/>`) },
    vscode:   { label: "VS Code", group: "Apps", svg: S(`<path d="M47 3L20 27 9 19l-6 4v18l6 4 11-8 27 24 11-5V8z" fill="#2aa6ff" stroke="none"/><path d="M47 18v28L29 32z" fill="#0b5fb8" stroke="none"/>`, 'stroke="none"') },
    terminal: { label: "Terminal", group: "Apps", svg: S(`<path d="M10 14l22 18-22 18" fill="none" stroke="#fff" stroke-width="8"/><path d="M36 52h22" fill="none" stroke="#34d399" stroke-width="8"/>`) },
    claude:   { label: "Claude", group: "Apps", svg: S(burst) },
    github:   { label: "GitHub", group: "Apps", svg: S(`<path transform="translate(3.2 3.2) scale(3.6)" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" fill="#fff" stroke="none"/>`) },
    chrome:   { label: "Chrome", group: "Browsers", svg: S(`<path d="M32 32L7 17.5A29 29 0 0 1 57 17.5z" fill="#ea4335"/><path d="M32 32L57 17.5A29 29 0 0 1 32 61z" fill="#fbbc05"/><path d="M32 32L32 61A29 29 0 0 1 7 17.5z" fill="#34a853"/><circle cx="32" cy="32" r="13" fill="#fff"/><circle cx="32" cy="32" r="9.5" fill="#4285f4"/>`, 'stroke="none"') },
    // web browsers (the Browser button shows the one it opens)
    edge:     { label: "Edge", group: "Browsers", svg: S(`<circle cx="32" cy="32" r="29" fill="#0f78d4" stroke="none"/><path d="M6 34C6 17 20 6 35 6c14 0 24 9 24 22 0 9-6 14-14 14H25c0 6 5 9 11 9 6 0 11-2 15-6-4 10-14 16-25 16C15 61 6 49 6 34z" fill="#35c1a0" stroke="none"/><path d="M25 38c0-7 5-12 11-12s11 4 11 12z" fill="#0f78d4" stroke="none"/>`) },
    firefox:  { label: "Firefox", group: "Browsers", svg: S(`<circle cx="32" cy="33" r="27" fill="#ff8a1f" stroke="none"/><path d="M14 18c2 6 6 8 12 8-4 3-6 7-6 12 0 10 8 18 18 18C24 62 6 52 6 33c0-6 3-12 8-15z" fill="#7a2de0" stroke="none"/><path d="M50 22c-3-3-7-4-11-4 5 3 8 8 8 14 0 8-6 14-14 14 7 4 18 0 21-10 2-6 0-11-4-14z" fill="#ffd23f" stroke="none"/>`) },
    brave:    { label: "Brave", group: "Browsers", svg: S(`<path d="M16 4H48L57 14L53 21L58 28L53 47L32 61L11 47L6 28L11 21L7 14Z" fill="#fb542b" stroke="none"/><path d="M32 17l8-3 7 7-2 9 3 4-5 9-11 7-11-7-5-9 3-4-2-9 7-7z" fill="#fff" stroke="none"/><path d="M20 27l8 3-2 4zM44 27l-8 3 2 4z" fill="#fb542b" stroke="none"/><path d="M26 39h12l-6 8z" fill="#fb542b" stroke="none"/>`) },
    opera:    { label: "Opera", group: "Browsers", svg: S(`<circle cx="32" cy="32" r="29" fill="#ff1b2d" stroke="none"/><ellipse cx="32" cy="32" rx="9.500" ry="17" fill="#fff" stroke="none"/><ellipse cx="32" cy="32" rx="5" ry="13" fill="#ff1b2d" stroke="none"/>`) },
    vivaldi:  { label: "Vivaldi", group: "Browsers", svg: S(`<circle cx="32" cy="32" r="29" fill="#ef3939" stroke="none"/><path d="M18 22l14 24 14-24" fill="none" stroke="#fff" stroke-width="7"/>`) },
    safari:   { label: "Safari", group: "Browsers", svg: S(`<circle cx="32" cy="32" r="29" fill="#2f9bff" stroke="none"/><circle cx="32" cy="32" r="24" fill="none" stroke="#fff" stroke-width="1.800" stroke-dasharray="1.500 4.700"/><path d="M45 19L35 35 19 45l10-16z" fill="#fff" stroke="none"/><path d="M45 19L35 35 29 29z" fill="#ff3b30" stroke="none"/>`) },
    arc:      { label: "Arc", group: "Browsers", svg: S(`<rect x="4" y="4" width="56" height="56" rx="16" fill="#3b5bff" stroke="none"/><path d="M32 12c10 0 18 8 18 18 0 12-8 22-18 22H18l8-14c-4-3-6-8-6-13 0-8 5-13 12-13z" fill="#fff" stroke="none"/><circle cx="40" cy="26" r="4" fill="#ff5d8f" stroke="none"/>`) },
    drive:    { label: "Google Drive", group: "Apps", svg: S(`<g fill="none" stroke-width="12"><path d="M32 12L9 52" stroke="#0f9d58"/><path d="M9 52h46" stroke="#4285f4"/><path d="M55 52L32 12" stroke="#fbbc05"/></g>`, 'stroke-linejoin="round"') },
    meet:     { label: "Meet / Video", group: "Apps", svg: S(`<rect x="3" y="14" width="40" height="36" rx="8" fill="#00ac47" stroke="none"/><path d="M45 26l16-10v32L45 38z" fill="#00ac47" stroke="none"/>`) },
    docs:     { label: "Docs", group: "Apps", svg: S(`<path d="M12 3h27l16 16v42H12z" fill="#4285f4" stroke="none"/><path d="M39 3v16h16z" fill="#a8c7fa" stroke="none"/><g stroke="#fff" stroke-width="4"><path d="M21 33h24"/><path d="M21 42h24"/><path d="M21 51h14"/></g>`) },
    globe:    { label: "Web / localhost", group: "Apps", svg: S(`<g fill="none" stroke="#3ea0ff" stroke-width="5"><circle cx="32" cy="32" r="27"/><ellipse cx="32" cy="32" rx="12" ry="27"/><path d="M5 32h54"/></g>`) },
    folder:   { label: "Files", group: "Apps", svg: S(`<path d="M3 17a6 6 0 0 1 6-6h17l7 8h22a6 6 0 0 1 6 6v28a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6z" fill="#2f9bff" stroke="none"/><path d="M3 27h58v27a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6z" fill="#6cc0ff" stroke="none"/>`) },
    // simple shapes in each brand's colours (not the official artwork)
    telegram: { label: "Telegram", group: "Apps", svg: S(`<circle cx="32" cy="32" r="29" fill="#2aabee"/><path d="M13 31l35-14-6 31-11-8-6 6 1-10 14-13-18 11z" fill="#fff"/>`, 'stroke="none"') },
    zoom:     { label: "Zoom", group: "Apps", svg: S(`<rect x="3" y="3" width="58" height="58" rx="16" fill="#2d8cff"/><rect x="12" y="21" width="28" height="22" rx="5" fill="#fff"/><path d="M42 29l11-7v20l-11-7z" fill="#fff"/>`, 'stroke="none"') },
    figma:    { label: "Figma", group: "Apps", svg: S(`<rect x="18" y="4" width="14" height="18" rx="7" fill="#f24e1e"/><rect x="32" y="4" width="14" height="18" rx="7" fill="#ff7262"/><rect x="18" y="23" width="14" height="18" rx="7" fill="#a259ff"/><circle cx="39" cy="32" r="7.5" fill="#1abcfe"/><rect x="18" y="42" width="14" height="18" rx="7" fill="#0acf83"/><rect x="25" y="4" width="14" height="18" fill="#ff7262"/><rect x="25" y="4" width="7" height="18" fill="#f24e1e"/><rect x="25" y="23" width="7" height="18" fill="#a259ff"/><rect x="25" y="42" width="7" height="9" fill="#0acf83"/>`, 'stroke="none"') },
    obsidian: { label: "Obsidian", group: "Apps", svg: S(`<path d="M30 3l20 15-3 31-19 12-15-21 5-26z" fill="#7c3aed"/><path d="M30 3l-12 11 10 23 19 12 3-31z" fill="#a78bfa"/><path d="M28 37l19 12-19 12z" fill="#5b21b6"/>`, 'stroke="none"') },
    steam:    { label: "Steam", group: "Apps", svg: S(`<circle cx="32" cy="32" r="29" fill="#1b2838"/><circle cx="41" cy="24" r="9" fill="none" stroke="#fff" stroke-width="4"/><circle cx="41" cy="24" r="4" fill="#fff"/><path d="M34 31L22 41" stroke="#fff" stroke-width="5"/><circle cx="21" cy="42" r="6" fill="#fff"/>`) },
    linear:   { label: "Linear", group: "Apps", svg: S(`<circle cx="32" cy="32" r="28" fill="#5e6ad2"/><g stroke="#fff" stroke-width="4.5" fill="none"><path d="M10 34l20 20"/><path d="M11 24l29 29"/><path d="M16 15l33 33"/><path d="M25 8l31 31"/></g>`) },
    notioncal:{ label: "Notion Calendar", group: "Apps", svg: S(`<rect x="7" y="7" width="50" height="50" rx="9" fill="#fff" stroke="#1c1c1e" stroke-width="3.5"/><path d="M7 16a9 9 0 0 1 9-9h32a9 9 0 0 1 9 9v6H7z" fill="#1c1c1e"/><text x="32" y="50" font-size="24" font-weight="700" fill="#1c1c1e" text-anchor="middle" font-family="${FONT}">31</text>`) },
    postman:  { label: "Postman", group: "Apps", svg: S(`<circle cx="32" cy="32" r="29" fill="#ff6c37"/><circle cx="29" cy="35" r="12" fill="none" stroke="#fff" stroke-width="4"/><path d="M37 27l12-12" stroke="#fff" stroke-width="5"/><circle cx="49" cy="15" r="4" fill="#fff"/>`) },
    docker:   { label: "Docker", group: "Apps", svg: S(`<g fill="#2496ed" stroke="none"><rect x="9" y="26" width="8" height="7" rx="1"/><rect x="18" y="26" width="8" height="7" rx="1"/><rect x="27" y="26" width="8" height="7" rx="1"/><rect x="36" y="26" width="8" height="7" rx="1"/><rect x="18" y="18" width="8" height="7" rx="1"/><rect x="27" y="18" width="8" height="7" rx="1"/><rect x="36" y="18" width="8" height="7" rx="1"/><rect x="27" y="10" width="8" height="7" rx="1"/><path d="M4 35h45c2-5 6-7 11-6-1 6-5 8-10 9-5 12-15 17-28 17C11 55 5 47 4 35z"/></g>`) },
    obs:      { label: "OBS Studio", group: "Apps", svg: S(`<circle cx="32" cy="32" r="29" fill="#302e31"/><circle cx="32" cy="32" r="20" fill="none" stroke="#fff" stroke-width="3"/><circle cx="32" cy="17" r="7" fill="#fff"/><circle cx="45" cy="39.5" r="7" fill="#fff"/><circle cx="19" cy="39.5" r="7" fill="#fff"/>`) },
    trello:   { label: "Trello", group: "Apps", svg: S(`<rect x="4" y="4" width="56" height="56" rx="12" fill="#0c66e4"/><rect x="13" y="13" width="16" height="34" rx="4" fill="#fff"/><rect x="35" y="13" width="16" height="22" rx="4" fill="#fff"/>`, 'stroke="none"') },
    signal:   { label: "Signal", group: "Apps", svg: S(`<circle cx="32" cy="32" r="29" fill="#3a76f0"/><path d="M32 14a18 18 0 0 0-15.5 27.2L14 50l9-2.4A18 18 0 1 0 32 14z" fill="#fff"/>`, 'stroke="none"') },

    // ----- media keys (white glyph, tinted) -----
    playpause:{ label: "Play / Pause", group: "Media", tint: "#ff5577", svg: S(`<path d="M5 12v40l27-20z" fill="${W}"/><rect x="38" y="12" width="9" height="40" rx="3" fill="${W}"/><rect x="51" y="12" width="9" height="40" rx="3" fill="${W}"/>`, 'stroke="none"') },
    next:     { label: "Next", group: "Media", tint: "#8c89ff", svg: S(`<path d="M5 12v40l36-20z" fill="${W}"/><rect x="47" y="12" width="10" height="40" rx="3" fill="${W}"/>`, 'stroke="none"') },
    prev:     { label: "Previous", group: "Media", tint: "#8c89ff", svg: S(`<path d="M59 12v40L23 32z" fill="${W}"/><rect x="7" y="12" width="10" height="40" rx="3" fill="${W}"/>`, 'stroke="none"') },
    volup:    { label: "Volume up", group: "Media", tint: "#4db5ff", svg: S(`${speaker}<g fill="none" stroke="${W}" stroke-width="5.5"><path d="M42 22q10 10 0 20"/><path d="M50 13q16 19 0 38"/></g>`) },
    voldown:  { label: "Volume down", group: "Media", tint: "#4db5ff", svg: S(`${speaker}<g fill="none" stroke="${W}" stroke-width="5.5"><path d="M42 22q10 10 0 20"/></g>`) },
    mute:     { label: "Mute", group: "Media", tint: "#c7c7cc", svg: S(`${speaker}<g stroke="${W}" stroke-width="6"><path d="M42 24l16 16"/><path d="M58 24L42 40"/></g>`) },

    // ----- system -----
    lock:     { label: "Lock", group: "System", tint: "#d1d1d6", svg: S(`<rect x="10" y="27" width="44" height="33" rx="8" fill="${W}" stroke="none"/><path d="M17 27v-8a15 15 0 0 1 30 0v8" fill="none" stroke="${W}" stroke-width="7"/>`) },
    moon:     { label: "Sleep", group: "System", tint: "#8c89ff", svg: S(`<path d="M40 4a29 29 0 1 0 20 38A24 24 0 0 1 40 4z" fill="${W}" stroke="none"/>`) },
    gear:     { label: "Settings", group: "System", tint: "#d1d1d6", svg: S(gear) },
    chart:    { label: "Task Manager", group: "System", tint: "#43e07c", svg: S(`<g fill="${W}" stroke="none"><rect x="6" y="34" width="13" height="26" rx="3.5"/><rect x="25.5" y="19" width="13" height="41" rx="3.5"/><rect x="45" y="4" width="13" height="56" rx="3.5"/></g>`) },

    // ----- editor shortcuts -----
    search:   { label: "Search / Palette", group: "Editor", tint: "#4db5ff", svg: S(`<g fill="none" stroke="${W}" stroke-width="7"><circle cx="27" cy="27" r="18"/><path d="M41 41l17 17"/></g>`) },
    save:     { label: "Save", group: "Editor", tint: "#43e07c", svg: S(`<path d="M7 7h40l10 10v40H7z" fill="none" stroke="${W}" stroke-width="6"/><rect x="17" y="7" width="26" height="17" fill="${W}" stroke="none"/><rect x="16" y="35" width="32" height="22" rx="3" fill="${W}" stroke="none"/>`) },
    run:      { label: "Run / Debug", group: "Editor", tint: "#43e07c", svg: S(`<circle cx="32" cy="32" r="28" fill="none" stroke="${W}" stroke-width="6"/><path d="M25 19v26l22-13z" fill="${W}" stroke="none"/>`) },
    sidebar:  { label: "Sidebar", group: "Editor", tint: "#64d2ff", svg: S(`<rect x="6" y="9" width="52" height="46" rx="8" fill="none" stroke="${W}" stroke-width="6"/><rect x="6" y="9" width="19" height="46" rx="5" fill="${W}" stroke="none"/>`) },
    window:   { label: "Toggle panel", group: "Editor", tint: "#c779ff", svg: S(`<rect x="6" y="9" width="52" height="46" rx="8" fill="none" stroke="${W}" stroke-width="6"/><rect x="6" y="35" width="52" height="20" rx="5" fill="${W}" stroke="none"/>`) },
    star:     { label: "Star", group: "Other", tint: "#ffd60a", svg: S(`<path d="M32 3l8.6 18.4 20.2 2.4-14.9 13.8 4 19.9L32 47.7 14.1 57.5l4-19.9L3.2 23.8l20.2-2.4z" fill="${W}" stroke="none"/>`) },
    apps:     { label: "Generic app", group: "Other", tint: "#d1d1d6", svg: S(`<g fill="${W}" stroke="none"><rect x="6" y="6" width="22" height="22" rx="6"/><rect x="36" y="6" width="22" height="22" rx="6"/><rect x="6" y="36" width="22" height="22" rx="6"/><rect x="36" y="36" width="22" height="22" rx="6"/></g>`) },
  };

  const escA = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /** icon string -> HTML for one bare logo (sized by CSS: .app-ic fills its parent) */
  window.DOCKLY_ICON = function (icon, hue) {
    const name = typeof icon === "string" && icon.startsWith("ic:") ? icon.slice(3) : null;
    let def = name && ICONS[name];
    if (typeof def === "function") def = def();
    if (def && def.img) return `<span class="app-ic" data-ic="${name}"><img src="${escA(def.img)}" alt="" draggable="false"></span>`;   // a real logo file
    if (def) return `<span class="app-ic" data-ic="${name}">${def.tint ? def.svg.split(W).join(def.tint) : def.svg}</span>`;
    // emoji / short text: shown big on its own, no tile
    return `<span class="app-ic emoji" data-ic="emoji"><b>${escA(icon || "▶")}</b></span>`;
  };
  window.DOCKLY_ICON_LIST = Object.entries(ICONS).map(([key, v]) => {
    const d = typeof v === "function" ? v() : v;
    return { key: "ic:" + key, label: d.label || key, group: d.group || "Other" };
  });
  /** Extension point: icons.local.js (not part of the repo) can add logos with DOCKLY_ICON_REGISTER(key, {label, group, svg, tint?}). */
  window.DOCKLY_ICON_REGISTER = function (key, def) {
    ICONS[key] = def;
    window.DOCKLY_ICON_LIST.push({ key: "ic:" + key, label: def.label || key, group: def.group || "Other" });
  };
})();
