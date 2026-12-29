// The Graal tab's pages (#/…): pattern -> the page's module, loaded the first time it's opened (with the components
// it uses). Patterns: core/ui/router.js ("model/:id", "settings/:tab?"). Each module exports `page`
// (app/app.js › route): { tag, open?(at), refresh?() } – structure.test.js checks every one.
export const ROUTES = {
  "": () => import("../features/models/models-page.js"),
  tips: () => import("../features/earnings/tips-page.js"),
  "model/:id": () => import("../features/models/model-page.js"),
  templates: () => import("../features/templates/templates-page.js"),
  "templates/model": () => import("../features/templates/model-template-page.js"),
  "templates/sell": () => import("../features/templates/sell-template-page.js"),
  "templates/list": () => import("../features/templates/list-template-page.js"),
  "templates/month": () => import("../features/templates/month-template-page.js"),
  "templates/year": () => import("../features/templates/year-template-page.js"),
  "templates/want": () => import("../features/templates/want-template-page.js"),
  inserts: () => import("../features/inserts/inserts-page.js"),
  "insert/:id": () => import("../features/inserts/insert-page.js"),
  stats: () => import("../features/stats/stats-page.js"),
  "stats/plays": () => import("../features/stats/plays-page.js"),
  "stats/posts": () => import("../features/posts/posts-page.js"),
  buy: () => import("../features/buy/buy-page.js"),
  sell: () => import("../features/sell/sell-page.js"),
  "sell/:id": () => import("../features/sell/offer-page.js"),
  sales: () => import("../features/earnings/sales-page.js"),
  import: () => import("../features/models/import-page.js"),
  plans: () => import("../features/models/plans-page.js"),
  games: () => import("../features/games/games-page.js"),
  orders: () => import("../features/orders/orders-page.js"),
  log: () => import("../features/log/log-page.js"),
  "settings/:tab?": () => import("../features/settings/settings-page.js"),
  "prepare/:site/:id/:mode?/:tabId?": () => import("./prepare.js"),
};

/** The page Graal opens on: the menu's first, on whatever parts are turned off. ("#/" is the Models page's address.) */
export const START = "#/games";
