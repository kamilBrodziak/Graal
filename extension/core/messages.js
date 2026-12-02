// @ts-check
// Every channel between MyGrail's parts, in one place. The page scripts (features/publish/page/main.js,
// features/orders/page/shop.js) are classic scripts and can't import this; tests/structure.test.js checks that each
// command listed here is handled there.

/** chrome.runtime messages to background.js: { type, … } */
export const RUNTIME = {
  prepare: "the site panel asks the app to build a publish job (needs folder access): { site, modelId, mode }",
  focusTab: "the app is done preparing: back to the site's tab { tabId } and close the app tab",
  navigate: "open a URL in the sender's tab { url } (https only)",
};

/** The publish panel (features/publish/panel.js, an iframe) -> the site page (features/publish/page/main.js). */
export const PUBLISH_PANEL = {
  close: "collapse the panel to its launcher (the job stays)",
  endJob: "forget the job and collapse",
  navigate: "go to { url } in this tab",
  resize: "{ minimized }",
  fillText: "type into a field found by its label",
  fillRich: "the description into a rich editor { html, text }",
  fillField: "{ selector, value, label } (the forum's reply form)",
  attach: "hand files to a file field { files, kind, label, near?, prefer?, oneByOne?, waitDialog? }",
  addTags: "add tag chips (existing ones are skipped)",
  choose: "a radio / dropdown answer to a question { question, answer, label }",
  chooseChain: "several choose steps in a row",
  pickPath: "a category, level by level { levels, search? }",
  scanPosts: "the forum topic's posts by you (for 'Find my posts')",
  confirmSubmit: "record the noted click on the site's Publish / Update now { byHand } (the site stayed on the form)",
};

/** The capture panel (features/orders/capture, an iframe) -> the shop page (features/orders/page/shop.js). */
export const CAPTURE_PANEL = {
  close: "remove the panel",
  dragStart: "the header was grabbed at { cx, cy } (in the panel): the page moves the panel",
  dragMove: "the pointer moved to { cx, cy } in the panel while dragging its header",
  dragEnd: "the header was let go: the place is saved",
  resizeStart: "a corner grip was grabbed { x, y, side }",
  resetRect: "forget the panel's size and place",
  snapshot: "-> the page's reading (snapshot.js) or { __error }",
  pick: "-> the text of the element you click (Esc: null)",
  pickEl: "-> { token, text } of the element you click (kept while the page is open)",
  itemRule: "site profile: products' block from picked name / price { name, price, … }",
  memberRule: "site profile: a bundle's products { first, second, container }",
  fieldRule: "site profile: an order value { token }",
  applyLayout: "site profile: read the page with a layout -> raw texts",
};

/** chrome.storage.local keys shared between the app, the panels and the page scripts. */
export const STORAGE = {
  "job:<site>":
    "a prepared publish job { modelId, mode } (the job is in IndexedDB job:<site>, each file jobfile:<site>:<n>)",
  "submit:<site>":
    "your click on the site's Publish / Update, noted until the site leaves the form (page/main.js confirmSubmit)",
  "result:<site>:<modelId>":
    "what the site's own Publish / Update button did (page/main.js); the app writes it to the model",
  modelIndex: "your models for the site panel: titles, links, small thumbnails (app/state.js writeModelIndex)",
  gamesIndex: "your collection for the capture panel (features/orders/purchases.js gamesIndex)",
  "purchase:<time>": "a captured order waiting for the app (features/orders/capture/session.js purchase)",
  "ruleChange:<time>": "a reading rule taught in the capture panel, waiting for the app (rules/orders.json)",
  "training:<time>": "a practice page from the capture panel, waiting for the app (training/)",
  bggChangedAt: "the capture panel saved straight into bgg.json / orders.json: open app tabs read them again",
  orderRules: "your order reader rules (config folder rules/orders.json, copied by the app)",
  shopProfiles: "site profiles taught in the capture panel (also the config folder's shops.json)",
  shopPanelRect: "the capture panel's size and place",
  bggToken: "your BGG API token (never in the config folder)",
};
