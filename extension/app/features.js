// @ts-check
// Settings › Features: the parts of Graal you turn on or off (settings.json `features`). A part that's off is as if
// its data didn't exist: its pages, settings, columns, problems and background work go, but nothing is deleted or
// changed, so turning it on again shows everything as it was. Privacy only hides what's shown (prices, totals, order
// links); the data stays as it is.
//   orders    Orders & prices: the Orders page, capturing orders, prices, totals, currencies' rates
//   sell      Selling: offers, sales (what they gained or lost), the sell and list templates, sale portals
//   buy       Buying: the Buy page (what's missing from your collection: expansions of the games you own); off
//             until you turn it on
//   tips      Tips: Models › Tips (what your models brought); off until you turn it on, and only with My models
//   models    Other people's inserts: the Inserts page (by their link from Printables, MakerWorld or a shop), the
//             right-click "add as an insert" on shops, their filament or price in a game's total
//   myModels  My models: your own – templates, creating models, publishing, sync from the sites, plans
//   slicing   Slicing and presets: exact filament from your slicers, your 3MFs updated with their presets; off until you
//             turn it on, and only with My models. Off: filament is estimated again, what was sliced is kept for later
//   The two are separate (someone designing inserts may not use other people's, and the other way round); the Games
//   page's Insert column and tab show while either is on (`inserts`).
//   privacy   prices, totals and order links hidden (the sidebar's 👁 toggles it too)

/** What a part is when settings.json doesn't say: everything on (as before the switches), privacy off; Buying,
 * Tips and Slicing (newer than the switches) off. */
export const FEATURE_DEFAULTS = {
  orders: true,
  sell: true,
  buy: false,
  tips: false,
  slicing: false,
  models: true,
  myModels: true,
  privacy: false,
};

/** What takes a hidden value's place (privacy). */
export const MASK = "•••";

/**
 * Which parts are on; `inserts`: either kind of insert is (other people's or your models).
 * @param {any} settings @returns {{ orders: boolean, sell: boolean, buy: boolean, tips: boolean, slicing: boolean, models: boolean, myModels: boolean, inserts: boolean, privacy: boolean }}
 */
export function featuresOf(settings) {
  const f = { ...FEATURE_DEFAULTS, ...(settings?.features || {}) };
  const models = f.models !== false;
  const myModels = f.myModels !== false;
  return {
    orders: f.orders !== false,
    sell: f.sell !== false,
    buy: f.buy === true,
    tips: myModels && f.tips === true,
    slicing: myModels && f.slicing === true,
    models,
    myModels,
    inserts: models || myModels,
    privacy: f.privacy === true,
  };
}

/** A text hidden while privacy is on ("" stays ""). @param {any} settings @param {string} text */
export const masked = (settings, text) => (text && featuresOf(settings).privacy ? MASK : text);

/**
 * The part a page belongs to (app/routes.js patterns): a page of a part that's off isn't shown. Templates always is: the
 * summaries' are there whatever is off.
 * @type {Record<string, (f: ReturnType<typeof featuresOf>) => boolean>}
 */
export const ROUTE_FEATURES = {
  "": (f) => f.myModels,
  inserts: (f) => f.models,
  "insert/:id": (f) => f.models,
  "model/:id": (f) => f.myModels,
  "templates/model": (f) => f.myModels,
  "templates/sell": (f) => f.sell,
  "templates/list": (f) => f.sell,
  "templates/want": (f) => f.buy,
  sell: (f) => f.sell,
  "sell/:id": (f) => f.sell,
  import: (f) => f.myModels,
  plans: (f) => f.myModels,
  orders: (f) => f.orders,
  buy: (f) => f.buy,
  sales: (f) => f.sell,
  tips: (f) => f.tips,
  "prepare/:site/:id/:mode?/:tabId?": (f) => f.myModels,
};

/** A page (its route pattern) shown with these settings. @param {any} settings @param {string} pattern */
export const routeOn = (settings, pattern) => ROUTE_FEATURES[pattern]?.(featuresOf(settings)) ?? true;

/** The part that turns a route's page on (Settings › Features names it when it's off). @param {string} pattern */
export const routeFeature = (pattern) =>
  ["sell", "sell/:id", "sales", "templates/sell", "templates/list"].includes(pattern)
    ? "sell"
    : ["orders", "buy", "tips"].includes(pattern) || pattern === "templates/want"
      ? pattern.replace("templates/want", "buy")
      : pattern === "inserts" || pattern === "insert/:id"
        ? "models"
        : "myModels";
