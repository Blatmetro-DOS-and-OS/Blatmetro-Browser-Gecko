// SPDX-License-Identifier: MPL-2.0
(() => {
  const { p, el, image, icon, button, provider, brand, base } = BM;
  const $ = (id) => document.getElementById(id);
  const localPages = new Set(["about:newtab", "about:home"]);
  const drafts = new WeakMap();
  const errors = new WeakMap();
  try {
    ChromeUtils.registerWindowActor("BlatmetroFailure", {
      child: { esModuleURI: base + "BlatmetroFailureChild.sys.mjs" },
      matches: ["about:certerror?*", "about:neterror?*"],
      allFrames: false,
      safeForUntrustedWebProcess: true,
    });
  } catch (e) {
    if (e.name !== "NotSupportedError") console.warn("BlatmetroFailure", e.name);
  }

  const dismissed = new WeakMap();
  let host, root, active, rendered;
  // Register before session restore. Keep each window's tabs separate,
  // especially between private and regular browsing.
  const { settingsURL } = ChromeUtils.importESModule(base + "SettingsPage.sys.mjs");
  const isSettings = (uri) => uri?.specIgnoringRef === settingsURL;
  let opening = null;
  function openSettings(section) {
    const target = settingsURL + (section === "appearance" ? "#appearance" : "");
    const pending = opening?.isConnected && !opening.closing ? opening : null;
    let tab = pending || Array.from(gBrowser.tabs).find(
      (t) => !t.closing && isSettings(t.linkedBrowser?.currentURI),
    );
    if (!tab) {
      tab = gBrowser.addTrustedTab(target, { relatedToCurrent: true });
      // During the initial navigation currentURI may still be about:blank.
      if (!isSettings(tab.linkedBrowser.currentURI)) opening = tab;
    } else if (section === "appearance" && tab.linkedBrowser.currentURI?.spec !== target) {
      tab.linkedBrowser.loadURI(Services.io.newURI(target), {
        triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
      });
    }
    gBrowser.selectedTab = tab;
    tab.linkedBrowser.focus();
  }
  function browse(url, where = "current") {
    if (!url || !/^https?:\/\//i.test(url)) return;
    window.openLinkIn(url, where, {
      triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal({
        userContextId: gBrowser.selectedBrowser.getAttribute("usercontextid") | 0,
      }),
    });
  }
  function homePage() {
    const main = el("main", "home"),
      hero = el("div", "hero"),
      form = el("form", "bar");
    const waves = el("div", "waves");
    waves.hidden = !p.getBoolPref("blatmetro.waves", true);
    const input = el("input");
    input.type = "text";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.maxLength = 8192;
    input.placeholder = "Поиск в " + provider().name;
    input.setAttribute("aria-label", "Адрес или поисковый запрос");
    const menu = el("div", "providers");
    menu.hidden = true;
    const toggle = button("", "engine", () => show(menu.hidden));
    toggle.title = "Выбрать поисковую систему";
    toggle.setAttribute("aria-label", toggle.title);
    toggle.setAttribute("aria-expanded", "false");
    toggle.append(image("icons/" + provider().id + ".png", "engineImg"), icon("chevron"));
    function show(value) {
      menu.hidden = !value;
      toggle.setAttribute("aria-expanded", String(value));
      if (value) menu.querySelector("[aria-pressed=true]").focus();
    }
    for (const e of BM.engines) {
      const option = button(e.name, "", () => {
        show(false);
        p.setStringPref("blatmetro.provider", e.id);
        root.querySelector("input")?.focus();
      });
      option.setAttribute("aria-pressed", String(provider() === e));
      option.prepend(image("icons/" + e.id + ".png", "engineImg"));
      menu.append(option);
    }
    const go = button("", "primary go", () => submit(), "next", 30);
    go.title = "Найти";
    go.setAttribute("aria-label", "Найти");
    function submit() {
      if (input.value.trim().toLowerCase() === settingsURL) {
        show(false);
        openSettings();
        return;
      }
      const dest = BM.url(input.value);
      if (dest) {
        show(false);
        browse(dest);
      } else input.focus();
    }
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      submit();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        submit();
      }
    });
    main.addEventListener("pointerdown", (e) => {
      if (!menu.contains(e.target) && !toggle.contains(e.target)) show(false);
    });
    main.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !menu.hidden) {
        e.preventDefault();
        show(false);
        toggle.focus();
      }
    });
    main.addEventListener("focusout", (e) => {
      if (!menu.contains(e.relatedTarget) && !toggle.contains(e.relatedTarget)) show(false);
    });
    form.append(toggle, el("span", "divider"), input, go, menu);
    hero.append(brand(), form);
    main.append(
      waves,
      hero,
      button("Настроить", "customize", () => openSettings("appearance"), "pen"),
    );
    return main;
  }
  function refresh(force = false) {
    const b = gBrowser.selectedBrowser;
    const uri = b.currentURI?.spec;
    const start = localPages.has(uri);
    const err = errors.get(b);
    const state = start ? "home" : err?.code || "";
    if (!force && b === active && rendered === state) return;
    if (active && rendered === "home") {
      if (localPages.has(active.currentURI?.spec))
        drafts.set(active, root.querySelector("input")?.value || "");
      else drafts.delete(active);
    }
    const value = drafts.get(b);
    active = b;
    rendered = state;
    root.querySelector("main")?.remove();
    host.hidden = !state;
    if (start) {
      root.append(homePage());
      if (value) root.querySelector("input").value = value;
    } else if (err) {
      root.append(
        BMErrors.render(
          err,
          () => gBrowser.reload(),
          () => window.openTrustedLinkIn("about:newtab", "current"),
          () => {
            dismissed.set(b, err.uri);
            errors.delete(b);
            refresh();
            b.focus();
          },
        ),
      );
    }
  }
  function record(b, code, uri, reason) {
    if (!code || !Object.hasOwn(BMErrors.data, code) || dismissed.get(b) === uri) return;
    errors.set(b, { code, uri, reason });
    if (b === gBrowser.selectedBrowser) refresh();
  }
  async function detectError(b) {
    if (!b?.isConnected) return;
    const doc = b.documentURI?.spec || "";
    const uri = b.currentURI?.spec;
    if (!/^about:(neterror|certerror)\?/i.test(doc)) return;
    const kind = new URL(doc).searchParams.get("e");
    const cert = b.securityUI?.secInfo;
    let reason = cert?.errorCodeString;
    if (doc.startsWith("about:certerror") || kind === "nssBadCert") {
      const page = b.browsingContext?.currentWindowGlobal;
      try {
        reason = (await page.getActor("BlatmetroFailure").sendQuery("FailureCode")) || reason;
      } catch {} // Keep Gecko's connection blocked even when details are unavailable.
      if (b.browsingContext?.currentWindowGlobal !== page || b.documentURI?.spec !== doc) return;
    }
    if (typeof reason !== "string" || !/^[A-Z0-9_]{1,90}$/.test(reason)) reason = null;
    const code = BMErrors.detect(
      kind,
      doc.startsWith("about:certerror"),
      reason,
      Services.io.offline || !Services.io.connectivity,
    );
    record(b, code, uri, reason);
  }
  // Remote tabs send a lightweight request to the progress listener. Read
  // only the status and URI of the main GET before the document commits.
  const pending = new WeakMap();
  const topics = [
    "http-on-examine-response",
    "http-on-examine-cached-response",
    "http-on-examine-merged-response",
  ];
  const observer = {
    observe(subject) {
      const c = subject.QueryInterface(Ci.nsIHttpChannel);
      if (c.loadInfo.externalContentPolicyType !== Ci.nsIContentPolicy.TYPE_DOCUMENT) return;
      const b = c.loadInfo.browsingContext?.topFrameElement || c.loadInfo.topFrameElement;
      if (!b || b.ownerDocument !== document) return;
      pending.delete(b);
      if (c.requestMethod !== "GET" || !p.getBoolPref("blatmetro.httpErrors", true)) return;
      const code = String(c.responseStatus);
      if (BMErrors.http.includes(code)) pending.set(b, { uri: c.URI, code });
    },
  };
  function commitResponse(browser, location) {
    // A previous document can finish after the next response arrives.
    // Consume a pending status only once its own location is visible.
    const answer = pending.get(browser);
    if (!answer || !location?.equalsExceptRef(answer.uri)) return;
    pending.delete(browser);
    if (p.getBoolPref("blatmetro.httpErrors", true)) record(browser, answer.code, location.spec);
  }
  const progress = {
    onLocationChange(b, wp, req, loc, flags) {
      if (!wp?.isTopLevel) return;
      if (!(flags & Ci.nsIWebProgressListener.LOCATION_CHANGE_SAME_DOCUMENT)) {
        errors.delete(b);
        dismissed.delete(b);
        if (flags & Ci.nsIWebProgressListener.LOCATION_CHANGE_ERROR_PAGE) {
          setTimeout(() => detectError(b), 30);
        } else {
          commitResponse(b, loc);
        }
      }
      const tab = gBrowser.getTabForBrowser(b);
      if (tab === opening && loc?.spec !== "about:blank") opening = null;
      if (tab) tab.toggleAttribute("bm-start", localPages.has(loc?.spec) || isSettings(loc));
      if (b === gBrowser.selectedBrowser) refresh();
    },
    onStateChange(b, wp, req, flags, status) {
      const L = Ci.nsIWebProgressListener;
      if (!wp?.isTopLevel || !(flags & L.STATE_IS_WINDOW)) return;
      if (flags & L.STATE_STOP) {
        if (/^about:(neterror|certerror)\?/.test(b.documentURI?.spec)) detectError(b);
        else commitResponse(b, b.currentURI);
      }
    },
  };
  async function search() {
    const e = provider();
    const { SearchService: s } = ChromeUtils.importESModule(
      "moz-src:///toolkit/components/search/SearchService.sys.mjs",
    );
    await s.init();
    let engine = (await s.getEngines()).find(
      (x) => x.isAppProvided && x.name.toLowerCase() === e.name.toLowerCase(),
    );
    const name = "Blatmetro • " + e.name;
    if (!engine) engine = s.getEngineByName(name);
    if (!engine)
      engine = await s.addUserEngine({ name, url: e.prefix + "{searchTerms}", method: "GET", alias: "" });
    if (e !== provider()) return;
    if ((await s.getDefault())?.id !== engine.id) await s.setDefault(engine, s.CHANGE_REASON.USER);
  }
  function prefs(key) {
    const theme = BM.theme();
    const doc = document.documentElement;
    doc.setAttribute("bm-theme", theme);
    host.dataset.theme = theme;
    doc.toggleAttribute("bm-nohome", !p.getBoolPref("blatmetro.homeButton", true));
    doc.toggleAttribute("bm-compact", p.getBoolPref("blatmetro.compact", false));
    if (!key || key === "blatmetro.provider") search().catch((e) => console.error("Blatmetro search", e));
    if (key === "blatmetro.httpErrors" && !p.getBoolPref(key)) {
      for (const b of gBrowser.browsers) if (BMErrors.http.includes(errors.get(b)?.code)) errors.delete(b);
    }
    refresh(true);
  }
  function init() {
    if (!window.gBrowser || $("bm-view")) return;
    // Keep the Home button independent of what a fresh session opens.
    window.BrowserCommands.home = (event) => {
      if (event?.button === 2) return;
      const engine = BM.engines.find((e) => e.id === p.getStringPref("blatmetro.home", "duckduckgo"));
      let where = (event && window.BrowserUtils.whereToOpenLink(event, false, true)) || "current";
      if (where === "current" && gBrowser.selectedTab.pinned) where = "tab";
      if (engine) browse(new URL(engine.prefix).origin + "/", where);
      else window.openTrustedLinkIn("about:newtab", where);
      event?.preventDefault();
    };
    const box = $("tabbrowser-tabbox");
    if (!box) return;
    host = el("div");
    host.id = "bm-view";
    host.hidden = true;
    root = host.attachShadow({ mode: "open" });
    const link = el("link");
    link.rel = "stylesheet";
    link.href = base + "page.css";
    root.append(link);
    box.append(host);
    try {
      const toolbar = "nav-bar";
      if (!CustomizableUI.getPlacementOfWidget("home-button"))
        CustomizableUI.addWidgetToArea("home-button", toolbar, 3);
      if (!CustomizableUI.getPlacementOfWidget("downloads-button"))
        CustomizableUI.addWidgetToArea("downloads-button", toolbar);
    } catch (e) {
      console.error("Blatmetro toolbar", e);
    }
    for (const tab of gBrowser.tabs) {
      const uri = tab.linkedBrowser.currentURI;
      tab.toggleAttribute("bm-start", localPages.has(uri?.spec) || isSettings(uri));
    }
    gBrowser.tabContainer.addEventListener("TabClose", (e) => {
      if (e.target === opening) opening = null;
    });
    for (const topic of topics) Services.obs.addObserver(observer, topic);
    window.addEventListener(
      "unload",
      () => {
        for (const topic of topics) Services.obs.removeObserver(observer, topic);
      },
      { once: true },
    );
    gBrowser.addTabsProgressListener(progress);
    gBrowser.tabContainer.addEventListener("TabSelect", () => refresh());
    window.addEventListener(
      "unload",
      () => {
        gBrowser?.removeTabsProgressListener(progress);
      },
      { once: true },
    );
    window.addEventListener(
      "command",
      (e) => {
        if (["appMenu-settings-button", "menu_preferences", "cmd_preferences"].includes(e.target.id)) {
          e.preventDefault();
          e.stopImmediatePropagation();
          window.PanelUI?.hide();
          openSettings();
        }
      },
      true,
    );
    window.addEventListener(
      "keydown",
      (e) => {
        if (e.ctrlKey && !e.altKey && !e.shiftKey && e.code === "Comma") {
          e.preventDefault();
          e.stopImmediatePropagation();
          openSettings();
        }
      },
      true,
    );
    BM.observe(["blatmetro."], prefs);
    prefs();
    window.Blatmetro = { openSettings, browse };
    BM.applyWindowIdentity().catch(console.warn);
  }
  window.addEventListener(
    "load",
    () => {
      if (window.gBrowserInit?.delayedStartupFinished) init();
      else {
        const after = (w) => {
          if (w === window) {
            Services.obs.removeObserver(after, "browser-delayed-startup-finished");
            init();
          }
        };
        Services.obs.addObserver(after, "browser-delayed-startup-finished");
      }
    },
    { once: true },
  );
})();
