// SPDX-License-Identifier: MPL-2.0
// Local UI only. All labels, including values from the profile, are text nodes.
var BM = (() => {
  const base = "chrome://blatmetro/content/";
  const p = Services.prefs;
  const htmlNS = "http://www.w3.org/1999/xhtml";
  const svgNS = "http://www.w3.org/2000/svg";
  function el(name, cls = "", text) {
    const n = document.createElementNS(htmlNS, name);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function svg(name, attrs, parent) {
    const n = document.createElementNS(svgNS, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    parent?.append(n);
    return n;
  }
  const glyphs = {
    home: "M2 11 12 2l10 9M5 9v12h5v-7h4v7h5V9",
    palette:
      "M12 2C6 2 2 6 2 12s4 10 10 10c4 0-3-7 3-7h3c7 0 4-13-6-13ZM7 10h.2M10 6.8h.2M14 6.8h.2M17 10h.2",
    tab: "M4 3.5h16q2 0 2 2v13q0 2-2 2H4q-2 0-2-2v-13q0-2 2-2ZM2 8h20",
    search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6",
    shield: "M12 2 3.5 5v6c0 6 4.5 9 8.5 11 4-2 8.5-5 8.5-11V5Z",
    down: "M12 2v14m-6-6 6 6 6-6M2 21h20",
    speed: "M3 19a10 10 0 1 1 18 0ZM12 14l5-6M5 13h1m1-5 1 1m4-4v1m6 7h1",
    reload: "M21 11a9 9 0 1 0-2 7M21 4v7h-7",
    info: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 16v-5m0-4v.4",
    settings:
      "M10 2h4l.8 2.8 2 .9 2.5-1.1 2.2 3.5-2 2.2v3.4l2 2.2-2.2 3.5-2.5-1.1-2 .9L14 22h-4l-.8-2.8-2-.9-2.5 1.1-2.2-3.5 2-2.2v-3.4l-2-2.2 2.2-3.5 2.5 1.1 2-.9ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z",
    pen: "M3 21l5-1 13-13a2.3 2.3 0 0 0 0-3l-1-1a2.3 2.3 0 0 0-3 0L4 16ZM14 6l4 4",
    next: "M2 12h19m-8-8 8 8-8 8",
    chevron: "m5 9 7 7 7-7",
    close: "M5 5l14 14m0-14L5 19",
    check: "m4 12 5 5L20 6",
    back: "M21 12H3m8-8-8 8 8 8",
  };
  function icon(id, size = 22) {
    const node = svg("svg", {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": 1.85,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    });
    svg("path", { d: glyphs[id] }, node);
    return node;
  }
  function image(path, cls) {
    const n = el("img", cls);
    n.src = base + path;
    n.alt = "";
    return n;
  }
  function brand() {
    const n = el("div", "brand");
    n.append(image("logo.png", "brandIcon"), el("span", "", "Blatmetro Browser"));
    return n;
  }
  // Keep the installed Firefox icon and the private-window badge intact.
  // The local, embedded logo is the only input to the native window API.
  async function windowIcon() {
    const img = image("logo.png");
    await img.decode();
    return img.getRequest(Ci.nsIImageLoadingContent.CURRENT_REQUEST).image;
  }
  async function applyWindowIdentity() {
    if (Services.appinfo.OS !== "WINNT" || window.closed) return;
    if (window.docShell?.usePrivateBrowsing || window.opener?.docShell?.usePrivateBrowsing) return;
    try {
      const logo = await windowIcon();
      if (window.closed) return;
      const ui = Cc["@mozilla.org/windows-ui-utils;1"].getService(Ci.nsIWindowsUIUtils);
      ui.setWindowIcon(window, logo, logo);
    } catch (e) {
      console.warn("Blatmetro: не удалось установить значок окна", e);
    }
    if (window.closed) return;
    try {
      const taskbar = Cc["@mozilla.org/windows-taskbar;1"].getService(Ci.nsIWinTaskbar);
      taskbar.setGroupIdForWindow(window, "Blatmetro.Browser.Gecko");
    } catch (e) {
      console.warn("Blatmetro: не удалось задать группу окон", e);
    }
  }
  function button(label, cls, click, sym, size) {
    const n = el("button", cls);
    n.type = "button";
    if (sym) n.append(icon(sym, size));
    if (label) n.append(document.createTextNode(label));
    n.addEventListener("click", click);
    return n;
  }
  const engines = globalThis.BlatmetroEngines;
  function provider() {
    return engines.find((e) => e.id === p.getStringPref("blatmetro.provider", "duckduckgo")) || engines[0];
  }
  function url(input) {
    const value = input.trim();
    if (!value) return null;
    if (
      !/\s/.test(value) &&
      /^(?:https?:\/\/|localhost(?:[\/:?#]|$)|\[[0-9a-f:]+\]|[^\s:/@]+\.[^\s:/@]+)/i.test(value)
    ) {
      try {
        const u = new URL(
          /^https?:\/\//i.test(value)
            ? value
            : (/^(localhost|127\.|\[::1\])/i.test(value) ? "http://" : "https://") + value,
        );
        if (["http:", "https:"].includes(u.protocol) && !u.username && !u.password) return u.href;
      } catch {}
    }
    return provider().prefix + encodeURIComponent(value);
  }
  function theme() {
    const pick = p.getStringPref("blatmetro.theme", "system");
    return pick === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : pick;
  }
  function observe(keys, callback) {
    const ob = { observe: (_, topic, name) => callback(name) };
    const media = matchMedia("(prefers-color-scheme: dark)");
    const change = () => callback("blatmetro.theme");
    media.addEventListener("change", change);
    for (const key of keys) p.addObserver(key, ob);
    window.addEventListener(
      "unload",
      () => {
        for (const key of keys) p.removeObserver(key, ob);
        media.removeEventListener("change", change);
      },
      { once: true },
    );
  }
  return { base, p, el, svg, icon, image, brand, button, provider, engines, url, theme, observe,
    windowIcon, applyWindowIdentity };
})();
