// @ts-check
// Light, dark or as the system (Settings › Look): put on <html data-theme>, which tokens.css turns into the page's
// color-scheme (its colours are light-dark()). A classic script in every page's <head>, so the page is never drawn in
// the other one first: the last choice is copied to localStorage, read at once; chrome.storage `theme` (the app
// writes it) is the one that counts, and a change there reaches every open page and panel.
(() => {
  const show = (/** @type {unknown} */ theme) => {
    const own = theme === "light" || theme === "dark" ? theme : "";
    if (own) document.documentElement.dataset.theme = own;
    else delete document.documentElement.dataset.theme;
    try {
      localStorage.setItem("theme", own);
    } catch {
      // a panel in a site's page, where the browser blocks it: chrome.storage alone
    }
  };
  try {
    show(localStorage.getItem("theme"));
  } catch {
    // (blocked, as above)
  }
  chrome.storage.local.get("theme").then((s) => show(s.theme));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.theme) show(changes.theme.newValue);
  });
})();
