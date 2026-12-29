// The sidebar as its components see it: the page shown, whether it's narrow (icons only) and which side of the Market
// you were on. It's narrow by itself in a small window; the button beside Graal's name makes it narrow or wide whatever the window
// until you put it back to what the window would get. That choice is this browser's (localStorage: it depends on the
// screen, and it's there before the profile is read, so the menu doesn't jump).
import { reactive, effect } from "../core/vendor/reactivity.js";

/** localStorage: "narrow" or "wide", nothing by the window */
const KEY = "menu";
/** The window's width (px) under which the sidebar shows only its icons. */
const small = matchMedia("(max-width: 1200px)");

export const menu = reactive({
  /** the page shown: its route's pattern (app/routes.js); null for the profiles' screen */
  page: /** @type {string | null} */ (null),
  /** the page you were on last of the items that have two (the item opens it again): its route */
  last: { library: "", market: "buy" },
  small: small.matches,
  /** what you chose: "narrow", "wide", or "" (by the window) */
  choice: localStorage.getItem(KEY) || "",
  get narrow() {
    return this.choice ? this.choice === "narrow" : this.small;
  },
});

small.addEventListener("change", () => (menu.small = small.matches));
effect(() => document.querySelector(".shell")?.classList.toggle("narrow", menu.narrow));

export function flipMenu() {
  const narrow = !menu.narrow;
  menu.choice = narrow === menu.small ? "" : narrow ? "narrow" : "wide";
  if (menu.choice) localStorage.setItem(KEY, menu.choice);
  else localStorage.removeItem(KEY);
}

/** Another page is shown. @param {string | null} pattern */
export function showInMenu(pattern) {
  menu.page = pattern;
  if (pattern === "" || pattern === "model/:id") menu.last.library = "";
  if (pattern === "inserts" || pattern === "insert/:id") menu.last.library = "inserts";
  if (pattern === "tips") menu.last.library = "tips";
  if (pattern === "buy") menu.last.market = "buy";
  if (pattern === "sell" || pattern === "sell/:id") menu.last.market = "sell";
  if (pattern === "sales") menu.last.market = "sales";
}
