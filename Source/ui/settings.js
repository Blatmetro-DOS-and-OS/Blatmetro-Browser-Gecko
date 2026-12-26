// SPDX-License-Identifier: MPL-2.0
(() => {
  const { p, el, image, button, icon, brand, engines, provider } = BM;
  const sections = [
    ["general", "Основные", "home"],
    ["appearance", "Внешний вид", "palette"],
    ["tabs", "Вкладки", "tab"],
    ["search", "Поиск", "search"],
    ["privacy", "Приватность и безопасность", "shield"],
    ["downloads", "Загрузки", "down"],
    ["performance", "Производительность", "speed"],
    ["updates", "Обновления", "reload"],
    ["about", "О браузере", "info"],
  ];
  const by = (id) => document.getElementById(id);
  // Resolve the tab's actual owner each time, including after a tab move.
  const host = () => window.browsingContext.topChromeWindow;
  const engineChoices = engines.map((x) => [x.id, x.name]);
  const homeKey = "blatmetro.home";
  const pageKey = "browser.startup.page";
  function status(s) {
    by("status").textContent = s;
  }
  function action(text, fn) {
    return button(text, "outline", () => {
      try {
        fn();
      } catch (e) {
        status("Не удалось выполнить действие. " + e.message);
      }
    });
  }
  function card(...rows) {
    const c = el("div", "card");
    c.append(...rows);
    by("section").append(c);
  }
  function row(title, desc, control) {
    const r = el("div", "row"),
      copy = el("div", "copy");
    copy.append(el("strong", "", title));
    if (desc) copy.append(el("span", "desc", desc));
    r.append(copy);
    if (control) {
      (control.querySelector("select") || control).setAttribute("aria-label", title);
      r.append(control);
    }
    return r;
  }
  function choice(key, values, current, change, logos = false) {
    const box = el("div", "choice"),
      s = el("select");
    s.id = key;
    for (const [id, label] of values) {
      const o = el("option", "", label);
      o.value = id;
      s.append(o);
    }
    s.value = current;
    function logo() {
      box.querySelector("img")?.remove();
      if (logos && engines.some((e) => e.id === s.value)) box.prepend(image("icons/" + s.value + ".png", ""));
    }
    s.addEventListener("change", () => {
      logo();
      change(s.value);
    });
    box.append(s, icon("chevron"));
    logo();
    return box;
  }
  function toggle(key, get, set) {
    const b = button("", "switch", () => {
      set(!get());
      sync();
    });
    function sync() {
      b.setAttribute("aria-checked", String(get()));
    }
    b.setAttribute("role", "switch");
    b.id = key;
    sync();
    return b;
  }
  const bool = (k, f = false, invert = false) =>
    toggle(
      k,
      () => p.getBoolPref(k, f) !== invert,
      (v) => p.setBoolPref(k, v !== invert),
    );
  function native(url) {
    host().openTrustedLinkIn(url, "tab");
    host().focus();
  }
  function tabs() {
    return choice(
      "start",
      [
        [1, "Открыть новую вкладку"],
        [3, "Восстановить вкладки"],
        [0, "Пустая страница"],
      ],
      p.getIntPref(pageKey, 1),
      (v) => {
        p.setIntPref(pageKey, +v);
        by("restore").setAttribute("aria-checked", String(v === "3"));
      },
    );
  }
  function register() {
    if (Services.appinfo.OS !== "WINNT") {
      status("Регистрация доступна в Windows.");
      return;
    }
    const path = Services.env.get("BLATMETRO_LAUNCHER");
    if (!path || !/\\Blatmetro\.exe$/i.test(path)) {
      status("Запусти приложение через Blatmetro.exe.");
      return;
    }
    if (
      !Services.prompt.confirm(
        window,
        "Браузер по умолчанию",
        "Добавить Blatmetro в список приложений для ссылок HTTP и HTTPS? Затем выбери его в параметрах Windows.",
      )
    )
      return;
    const exe = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
    exe.initWithPath(path);
    const task = Cc["@mozilla.org/process/util;1"].createInstance(Ci.nsIProcess);
    task.init(exe);
    task.runwAsync(["--register"], 1);
    status("Выбери Blatmetro Browser Gecko в параметрах Windows.");
  }
  const pages = {
    general() {
      const homes = [["new", "Новая вкладка"], ...engineChoices];
      const home = p.getStringPref(homeKey, "duckduckgo");
      card(row("Запуск браузера", "Выбери, что открывать при запуске Blatmetro Browser", tabs()));
      card(
        row(
          "Домашняя страница",
          "Страница, которая открывается по кнопке «Домой»",
          choice(
            "home",
            homes,
            home,
            (v) => {
              p.setStringPref(homeKey, v);
            },
            true,
          ),
        ),
      );
      card(
        row(
          "Язык интерфейса",
          "В этой версии страницы Blatmetro доступны на русском",
          el("span", "language", "Русский (Россия)"),
        ),
      );
      card(
        row(
          "Продолжать с места остановки",
          "Восстанавливать открытые вкладки после перезапуска",
          toggle(
            "restore",
            () => p.getIntPref(pageKey, 1) === 3,
            (v) => {
              p.setIntPref(pageKey, v ? 3 : 1);
              by("start").value = v ? "3" : "1";
            },
          ),
        ),
        row("Показывать кнопку «Домой» на панели инструментов", "", bool("blatmetro.homeButton", true)),
      );
      card(
        row("Сделать Blatmetro Browser браузером по умолчанию", "", action("Сделать по умолчанию", register)),
      );
    },
    appearance() {
      card(
        row(
          "Тема",
          "Цвет вкладок, панели и страниц Blatmetro",
          choice(
            "theme",
            [
              ["system", "Как в системе"],
              ["light", "Светлая"],
              ["dark", "Тёмная"],
            ],
            p.getStringPref("blatmetro.theme", "system"),
            (v) => p.setStringPref("blatmetro.theme", v),
          ),
        ),
      );
      card(
        row("Цветные волны", "Фон новой вкладки", bool("blatmetro.waves", true)),
        row("Компактная панель", "Уменьшить высоту вкладок и адресной строки", bool("blatmetro.compact")),
        row("Показывать кнопку «Домой»", "", bool("blatmetro.homeButton", true)),
      );
      card(
        row(
          "Страницы ошибок Blatmetro",
          "Показывать для ответов HTTP 403, 404, 500, 502 и 503",
          bool("blatmetro.httpErrors", true),
        ),
      );
    },
    tabs() {
      card(
        row(
          "Восстановление вкладок",
          "Продолжать работу после перезапуска",
          toggle(
            "restore",
            () => p.getIntPref(pageKey, 1) === 3,
            (v) => p.setIntPref(pageKey, v ? 3 : 1),
          ),
        ),
        row("Предупреждать при закрытии нескольких вкладок", "", bool("browser.tabs.warnOnClose", true)),
        row(
          "Открывать ссылки в фоне",
          "Для ссылок, открытых средней кнопкой мыши",
          bool("browser.tabs.loadInBackground", true),
        ),
        row(
          "Переключать вкладки в порядке использования",
          "Сочетание Ctrl + Tab",
          bool("browser.ctrlTab.sortByRecentlyUsed"),
        ),
      );
      card(
        row(
          "Новые окна сайтов",
          "",
          choice(
            "pop",
            [
              [3, "Открывать во вкладке"],
              [2, "В отдельном окне"],
            ],
            p.getIntPref("browser.link.open_newwindow", 3),
            (v) => p.setIntPref("browser.link.open_newwindow", +v),
          ),
        ),
      );
    },
    search() {
      card(
        row(
          "Поисковая система",
          "Для новой вкладки и адресной строки",
          choice(
            "provider",
            engineChoices,
            provider().id,
            (v) => p.setStringPref("blatmetro.provider", v),
            true,
          ),
        ),
      );
      card(
        row(
          "Подсказки поисковой системы",
          "При вводе в адресную строку текст может передаваться поисковику",
          toggle(
            "suggest",
            () =>
              p.getBoolPref("browser.search.suggest.enabled") &&
              p.getBoolPref("browser.urlbar.suggest.searches"),
            (v) => {
              p.setBoolPref("browser.search.suggest.enabled", v);
              p.setBoolPref("browser.urlbar.suggest.searches", v);
            },
          ),
        ),
        row("Предлагать страницы из истории", "", bool("browser.urlbar.suggest.history", true)),
        row("Предлагать закладки", "", bool("browser.urlbar.suggest.bookmark", true)),
      );
    },
    privacy() {
      card(
        row(
          "Защита от отслеживания",
          "Блокировать известные трекеры в обычных окнах",
          bool("privacy.trackingprotection.enabled"),
        ),
        row(
          "Режим «Только HTTPS»",
          "Запрашивать подтверждение перед загрузкой HTTP",
          bool("dom.security.https_only_mode"),
        ),
        row("Блокировать всплывающие окна", "", bool("dom.disable_open_during_load", true)),
      );
      card(
        row(
          "Данные сайтов и разрешения",
          "Удаление cookie, управление доступом к камере и микрофону",
          action("Открыть", () => native("about:preferences#privacy")),
        ),
      );
    },
    downloads() {
      card(
        row("Спрашивать, куда сохранить файл", "", bool("browser.download.useDownloadDir", true, true)),
        row("Показывать список при загрузке", "", bool("browser.download.alwaysOpenPanel", true)),
        row("Оставлять кнопку загрузок на панели", "", bool("browser.download.autohideButton", false, true)),
      );
      card(
        row(
          "Папка загрузок",
          "Изменить стандартный каталог сохранения",
          action("Выбрать в Gecko", () => native("about:preferences#general")),
        ),
        row(
          "Скачанные файлы",
          "",
          action("Открыть список", () => native("about:downloads")),
        ),
      );
    },
    performance() {
      card(
        row(
          "Аппаратное ускорение",
          "Изменение вступит в силу после перезапуска",
          bool("layers.acceleration.disabled", false, true),
        ),
        row(
          "Выгружать неактивные вкладки",
          "При нехватке оперативной памяти",
          bool("browser.tabs.unloadOnLowMemory", true),
        ),
        row(
          "Уменьшить анимацию",
          "Также запрашивает сокращение анимации на сайтах",
          toggle(
            "motion",
            () => p.getIntPref("ui.prefersReducedMotion", -1) === 1,
            (v) => {
              if (v) p.setIntPref("ui.prefersReducedMotion", 1);
              else p.clearUserPref("ui.prefersReducedMotion");
            },
          ),
        ),
      );
      card(
        row(
          "Нагрузка на процессор и память",
          "",
          action("Диспетчер процессов", () => native("about:processes")),
        ),
      );
    },
    updates() {
      card(row("Blatmetro Browser", "Версия 0.2.2 Alpha · Обновляется вручную из нового архива."));
      card(
        row(
          "Gecko " + Services.appinfo.platformVersion,
          "Если используется установленный Firefox, обнови его в обычном окне Firefox. Для отдельной копии закрой Blatmetro и снова запусти Get-Gecko.cmd.",
          action("Сайт Mozilla", () => {
            host().Blatmetro.browse("https://www.mozilla.org/firefox/all/", "tab");
            host().focus();
          }),
        ),
      );
    },
    about() {
      card(
        row(
          "Blatmetro Browser 0.2.2 Alpha",
          "Самостоятельный интерфейс на Gecko. Проект Blatmetro создан с помощью ChatGPT и Codex.",
        ),
      );
      card(
        row(
          "Gecko " + Services.appinfo.platformVersion,
          "Сборка " + Services.appinfo.platformBuildID,
          action("Диагностика", () => native("about:support")),
        ),
        row(
          "Лицензии компонентов",
          "Mozilla Public License 2.0 и другие лицензии",
          action("Посмотреть", () => native("about:license")),
        ),
      );
    },
  };
  function showSection() {
    const name = window.location.hash.slice(1);
    const item = sections.find(([key]) => key === name) || sections[0];
    const heading = el("h2", "", item[1]);
    heading.id = "section-title";
    by("section").replaceChildren(heading);
    status("");
    for (const b of document.querySelectorAll("nav button")) {
      if (b.dataset.name === item[0]) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    }
    pages[item[0]]();
    document.querySelector("main").scrollTop = 0;
  }
  window.addEventListener(
    "DOMContentLoaded",
    () => {
      const apply = () => (document.documentElement.dataset.theme = BM.theme());
      apply();
      BM.observe(["blatmetro.theme"], apply);
      by("brand").append(brand());
      document.querySelector("h1").prepend(icon("settings", 34));
      for (const [key, title, sym] of sections) {
        const b = button("", "", () => {
          if (window.location.hash.slice(1) !== key) window.location.hash = key;
        }, sym);
        b.setAttribute("aria-label", title);
        b.append(el("span", "", title));
        b.title = title;
        b.dataset.name = key;
        document.querySelector("nav").append(b);
      }
      window.addEventListener("hashchange", showSection);
      showSection();
    },
    { once: true },
  );
})();
