// SPDX-License-Identifier: MPL-2.0
var BMErrors = (() => {
  const { el, svg, button, icon, brand } = BM;
  const http = ["403", "404", "500", "502", "503"];
  const data = {
    offline: [
      "Отсутствует подключение к интернету",
      "Проверь подключение к сети и попробуй снова.",
      "ERR_INTERNET_DISCONNECTED",
      "Браузер не может подключиться к сети.",
    ],
    timeout: [
      "Время ожидания ответа сервера истекло",
      "Сайт слишком долго не отвечает. Попробуй обновить страницу.",
      "ERR_TIMED_OUT",
      "Сервер не ответил за отведённое время.",
    ],
    dns: [
      "Не удалось найти IP-адрес сайта",
      "Возможно, сайт недоступен или адрес указан с ошибкой.",
      "ERR_NAME_NOT_RESOLVED",
      "Не удалось получить IP-адрес через DNS.",
    ],
    cert: [
      "Имя сайта не совпадает с именем в сертификате",
      "Сертификат выдан для другого адреса. Соединение заблокировано.",
      "ERR_CERT_COMMON_NAME_INVALID",
      "Сертификат не подтверждает подлинность этого сайта.",
    ],
    tls: [
      "Не удалось установить защищённое соединение",
      "Не удалось подтвердить безопасность соединения.",
      "ERR_SSL_HANDSHAKE_FAILED",
      "Gecko остановил подключение. Подробности есть в исходном предупреждении.",
    ],
    refused: [
      "Сервер отклонил подключение",
      "Не удалось установить соединение с сервером.",
      "ERR_CONNECTION_REFUSED",
      "Подключение к указанному адресу не удалось.",
    ],
    404: [
      "Страница не найдена",
      "Страница, которую ты ищешь, не существует или была удалена.",
      "HTTP 404",
      "Запрашиваемая страница не найдена на сервере.",
    ],
    403: [
      "Доступ запрещён",
      "У тебя нет прав для просмотра этой страницы.",
      "HTTP 403",
      "Сервер отказал в доступе к ресурсу.",
    ],
    500: [
      "Внутренняя ошибка сервера",
      "На сервере произошла непредвиденная ошибка.",
      "HTTP 500",
      "Сервер не смог обработать запрос.",
    ],
    502: [
      "Ошибка шлюза",
      "Сервер получил неверный ответ от другого сервера.",
      "HTTP 502",
      "Шлюз не смог обработать ответ вышестоящего сервера.",
    ],
    503: [
      "Сервис временно недоступен",
      "Сайт сейчас недоступен. Попробуй позже.",
      "HTTP 503",
      "Сервис временно не может обработать запрос.",
    ],
  };
  function detect(kind, cert, reason, offline) {
    if (kind === "netOffline" || (kind === "dnsNotFound" && offline)) return "offline";
    if (cert || kind === "nssBadCert" || kind === "nssFailure2")
      return reason === "SSL_ERROR_BAD_CERT_DOMAIN" ? "cert" : "tls";
    return { netTimeout: "timeout", dnsNotFound: "dns", connectionFailure: "refused" }[kind] || null;
  }
  function illustration(k) {
    const pic = svg("svg", { viewBox: "0 0 310 124", class: "illustration", "aria-hidden": "true" });
    const defs = svg("defs", {}, pic);
    function gradient(id, colors) {
      const gr = svg("linearGradient", { id, x1: "0", x2: ".75", y1: "0", y2: "1" }, defs);
      colors.forEach((v, i) => svg("stop", { offset: i / (colors.length - 1), "stop-color": v }, gr));
    }
    gradient("bm-hot", ["#ffa300", "#ff6800", "#ff1420"]);
    gradient("bm-alert", ["#ff4a26", "#ff001a"]);
    const hot = "url(#bm-hot)";
    const cloud = "M16 50C-5 50-5 23 14 23C17-5 55-5 59 22C84 18 89 50 68 50Z";
    for (const t of ["translate(8 53) scale(1.11)", "translate(212 14) scale(.98)"])
      svg("path", { d: cloud, transform: t, fill: hot, opacity: ".12" }, pic);
    const g = svg(
      "g",
      {
        transform: "translate(94 4)",
        fill: "none",
        stroke: hot,
        "stroke-width": 9,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      },
      pic,
    );
    const path = (d, a = {}) => svg("path", { d, ...a }, g);
    const round = (cx, cy, r, a = {}) => svg("circle", { cx, cy, r, ...a }, g);
    const rect = (x, y, width, height, rx, a = {}) => svg("rect", { x, y, width, height, rx, ...a }, g);
    const text = (x, y, s, size = 21, fill = "white") => {
      svg(
        "text",
        {
          x,
          y,
          "font-size": size,
          "font-weight": 800,
          "font-family": "Segoe UI,Arial,sans-serif",
          fill,
          stroke: "none",
          "text-anchor": "middle",
        },
        g,
      ).textContent = s;
    };
    function alert(sign) {
      round(103, 90, 25, { fill: "url(#bm-alert)", stroke: "var(--bg)", "stroke-width": 3 });
      path(sign === "x" ? "M95 82l16 16M111 82 95 98" : "M103 78v13m0 9v.4", {
        stroke: "white",
        "stroke-width": 6,
      });
    }
    function badge(s) {
      rect(65, 74, 68, 39, 10, { fill: "url(#bm-alert)", stroke: "var(--bg)", "stroke-width": 3 });
      text(99, 101, s, 23);
    }
    if (k === "offline") {
      path("M0 37Q60-16 120 37M20 60Q60 25 100 60M40 82Q60 65 80 82", { "stroke-width": 15 });
      round(60, 102, 9, { fill: hot, stroke: "none" });
      alert("x");
    } else if (k === "timeout") {
      round(58, 65, 41);
      path("M58 6v16M47 6h22M23 23l-5 5m76-5 5 5M58 46v19l15 10", { "stroke-width": 8 });
      path("M58 34v1M58 95v1M28 65h1M88 65h1", { "stroke-width": 5 });
      alert("!");
    } else if (k === "dns") {
      round(56, 58, 50);
      path("M6 57h100M15 30q41 13 82 0M15 85q41-13 82 0M56 8c-32 19-32 81 0 100M56 8c32 19 32 81 0 100", {
        "stroke-width": 7,
      });
      badge("DNS");
    } else if (k === "cert" || k === "tls") {
      const small = k === "cert";
      if (small) path("M59 6Q32 21 12 23v30Q12 91 59 109Q106 91 106 53V23Q86 21 59 6Z");
      const attrs = small ? { transform: "translate(27 24) scale(.53)", "stroke-width": 11 } : {};
      path("M24 50V36a31 31 0 0 1 62 0v14", attrs);
      rect(10, 48, 90, 57, 9, attrs);
      path("M55 71v15", { ...attrs, "stroke-width": 10, stroke: "#ff5500" });
      round(55, 70, 6, attrs);
      if (small) alert("x");
      else {
        path("M98 54q4-6 8 0l30 52q4 8-5 8H73q-8 0-5-8Z", {
          fill: "url(#bm-alert)",
          stroke: "var(--bg)",
          "stroke-width": 3,
        });
        path("M102 73v15m0 12v.2", { stroke: "white", "stroke-width": 6 });
      }
    } else if (k === "404") {
      path("M17 7h64l25 24v75H17ZM81 7v24h25", { "stroke-width": 8 });
      text(61, 80, "404", 37, hot);
    } else if (k === "403") {
      path("M38 6h44l31 31v43L82 111H38L7 80V37Z", { fill: hot });
      path(
        "M44 62V35m10 22V26m11 31V22m11 35V31M44 57l-7-8q-8-4-7 5l11 25q8 17 26 12q14-3 17-17l5-19q0-9-8-3l-5 8",
        { stroke: "white", "stroke-width": 8, fill: "white" },
      );
    } else if (k === "502") {
      path("M27 89C-2 89-5 47 26 44C30 4 85-1 94 37C130 30 134 88 103 89Z");
      path("M42 52v22m-9-9 9 9 9-9M72 65V42m-9 9 9-9 9 9", { "stroke-width": 7 });
      badge(k);
    } else {
      for (const y of [10, 43, 76]) {
        rect(6, y, 104, 28, 8, { "stroke-width": 8 });
        path("M20 " + (y + 14) + "h.1m12 0h.1m62 0h.1", { "stroke-width": 6, stroke: "#ff7511" });
      }
      if (k === "refused") alert("x");
      else badge(k);
    }
    return pic;
  }
  function render(error, retry, home, original) {
    const k = error.code,
      [title, hint, code, description] = data[k];
    const main = el("main", "error"),
      wrap = el("div", "problem"),
      actions = el("div", "actions");
    main.append(wrap);
    actions.append(
      button("Повторить", "primary", retry, "reload"),
      button("На главную", "outline", home, "home"),
    );
    const details = el("details"),
      sum = el("summary", "", "Подробности об ошибке");
    sum.append(icon("chevron", 18));
    details.open = true;
    details.append(sum);
    function pair(key, value) {
      const pair = el("div", "pair");
      pair.append(el("span", "", key), el("span", "", value));
      details.append(pair);
    }
    pair("Код ошибки", code);
    if (error.reason && /^[A-Z0-9_]+$/.test(error.reason)) pair("Код Gecko", error.reason);
    pair("Описание", description);
    try {
      pair("Сайт", new URL(error.uri).host);
    } catch {}
    const native = button(
      http.includes(k) ? "Показать ответ сайта" : "Показать сообщение Gecko",
      "native",
      original,
    );
    wrap.append(brand(), illustration(k), el("h1", "", title), el("p", "", hint), actions, details, native);
    return main;
  }
  return { detect, render, http, data };
})();
