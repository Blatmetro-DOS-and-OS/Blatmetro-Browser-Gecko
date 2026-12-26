// Provider order and endpoints from Blatmetro Browser 0.4.8, MainWindow.xaml.cs.
globalThis.BlatmetroEngines = Object.freeze(
  [
    {
      id: "duckduckgo",
      name: "DuckDuckGo",
      prefix: "https://duckduckgo.com/?q=",
    },
    {
      id: "google",
      name: "Google",
      prefix: "https://www.google.com/search?q=",
    },
    {
      id: "bing",
      name: "Microsoft Bing",
      prefix: "https://www.bing.com/search?q=",
    },
    {
      id: "brave",
      name: "Brave Search",
      prefix: "https://search.brave.com/search?q=",
    },
    {
      id: "yandex",
      name: "Яндекс",
      prefix: "https://yandex.ru/search/?text=",
    },
    {
      id: "ecosia",
      name: "Ecosia",
      prefix: "https://www.ecosia.org/search?q=",
    },
    {
      id: "qwant",
      name: "Qwant",
      prefix: "https://www.qwant.com/?q=",
    },
    {
      id: "startpage",
      name: "Startpage",
      prefix: "https://www.startpage.com/sp/search?query=",
    },
    {
      id: "yahoo",
      name: "Yahoo",
      prefix: "https://search.yahoo.com/search?p=",
    },
    {
      id: "privacywall",
      name: "PrivacyWall",
      prefix: "https://www.privacywall.org/search/secure/?q=",
    },
    {
      id: "perplexity",
      name: "Perplexity",
      prefix: "https://www.perplexity.ai/search?q=",
    },
    {
      id: "mailru",
      name: "@MAIL.RU",
      prefix: "https://go.mail.ru/search?q=",
    },
  ].map((item) => Object.freeze(item)),
);
