// @ts-check
// Every channel between Graal's parts, in one place. The page scripts (features/publish/page/main.js,
// features/orders/page/shop.js) are classic scripts and can't import this; tests/structure.test.js checks that each
// command listed here is handled there.

/** The page scripts injected into a tab for a panel, in order (core/page: the panel's frame and the picker first). */
export const PAGE_SCRIPTS = {
  capture: [
    "core/page/panel-frame.js",
    "core/page/picker.js",
    "features/orders/page/snapshot.js",
    "features/orders/page/shop.js",
  ],
  teach: ["core/page/panel-frame.js", "core/page/picker.js", "features/sell/page/teach.js"],
  // the same page script, opening the fill panel (features/sell/fill) instead of the teaching one
  fill: [
    "core/page/panel-frame.js",
    "core/page/picker.js",
    "features/sell/page/fill-mode.js",
    "features/sell/page/teach.js",
  ],
  // the card counts of a game, on its Card Sets page on BGG
  cards: ["core/page/panel-frame.js", "features/games/page/cards.js"],
  // the rich editor on a forum you recognised (features/forum-editor): also registered for its pages
  forumEditor: ["features/forum-editor/page/editor.js"],
};

/** chrome.runtime messages to background.js: { type, … } */
export const RUNTIME = {
  prepare: "the site panel asks the app to build a publish job (needs folder access): { site, modelId, mode }",
  focusTab: "the app is done preparing: back to the site's tab { tabId } and close the app tab",
  navigate: "open a URL in the sender's tab { url } (https only)",
  teachPortal:
    "the app starts teaching a sale portal: open { url } in a new tab with the teaching panel { teach } (portalTeach)",
  teachClosed: "the teaching panel was closed: stop putting it in again at each page of that tab",
  fillPortal:
    "the app puts an offer up on a sale portal: open { url } in a new tab with the fill panel { fill } (portalFill)",
  fillClosed: "the fill panel was closed: not put in again (the tab's address is still watched for the listing)",
  readCards:
    "the app starts reading card counts from BGG: open { url } (a game's Card Sets page) in a new tab with the reader's panel { read } (cardRead)",
  cardsClosed: "the card reader's panel was closed: not put in again",
  forumEditorOn:
    "a forum was recognised (its profile saved, access given): the editor's page script registered for it and put in { tabId } now",
};

/** The rich editor (features/forum-editor/editor, an iframe) -> the forum's page (features/forum-editor/page/editor.js). */
export const FORUM_EDITOR = {
  init: "-> what the page offers (tags, sizes, smilies, img / url, @mention lookup, stylesheets) and the box's text",
  change: "your text as BBCode { text }: into the forum's box",
  fields: "-> the posting form's fields [[name, value]]",
  post: "the forum's preview { body } -> { status, text } (refused when the body would post, send or save a draft)",
  get: "a lookup on the forum's own address { url } (@mention names) -> { status, text }",
  upload: "Postimages' own upload window (a forum with its button); what you upload there comes back (push: uploaded)",
  native: "the forum's own box and buttons back (a button there returns to Graal's editor)",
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

/** The sale portal teaching panel (features/sell/teach, an iframe) -> the portal's page (features/sell/page/teach.js). */
export const TEACH_PANEL = {
  close: "remove the panel (it isn't put in again)",
  dragStart: "the header was grabbed at { cx, cy } (in the panel): the page moves the panel",
  dragMove: "the pointer moved to { cx, cy } in the panel while dragging its header",
  dragEnd: "the header was let go: the place is saved",
  resizeStart: "a corner grip was grabbed { x, y, side }",
  resetRect: "forget the panel's size and place",
  pickField:
    "-> the field you click { kind: text | file | choice | check, minWords } as a rule, { error }, or null (Esc)",
  pickButton: "-> the button you click { final: the final buttons' words } as { sel, text, looksFinal }",
  tryField:
    "a taught field tried or filled { rule, value, files?, html? }: text typed in, chosen, the photos (or a made-up picture) handed over",
  pressButton: "press a taught button { sel, final } (a screen's next, start over) – refused when it looks final",
  showField: "scroll to a taught field and mark it { sel, drop } -> { found }",
  check: "which taught selectors find something now { sels: { key: sel } } -> { key: bool }",
  readOptions: "-> { options } of the list you opened on the page (the site's own lists exist only while open)",
  where: "-> { url, title } of the page",
};

/** The card reader's panel (features/games/cards, an iframe) -> BGG's Card Sets page (features/games/page/cards.js). */
export const CARDS_PANEL = {
  close: "remove the panel (the reading stops)",
  dragStart: "the header was grabbed at { cx, cy } (in the panel): the page moves the panel",
  dragMove: "the pointer moved to { cx, cy } in the panel while dragging its header",
  dragEnd: "the header was let go: the place is saved",
  read: "tick the game's add-ons, open Detailed Overview -> { state: cards | none | notShown, set, items, totals }",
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
  slicingFolder:
    "where the Graal folder is on this computer, as the slicing script found it: it looks there first (features/slicing/slicing.js)",
  slicingScript:
    "the slicing script kept in the Graal folder: its download, to open it again (features/slicing/script.js)",
  orderRules: "your order reader rules (config folder rules/orders.json, copied by the app)",
  shopProfiles: "site profiles taught in the capture panel (also the config folder's shops.json)",
  shopPanelRect: "the capture panel's size and place",
  portalTeach:
    "teaching a sale portal: { portal, draft (what's picked so far), lang, tabId } (features/sell/teach-sync.js)",
  "portalTaught:<portal>": "what the teaching panel saved, waiting for the app (portals.json `taught`)",
  teachPanelRect: "the teaching panel's size and place",
  cardRead:
    "reading card counts from BGG: { profile, lang, games, at (the place in them), counted, skipped (ids), tabId } (features/games/cards-sync.js)",
  "cardsRead:<time>":
    "card counts read or typed there { profile, items }, waiting for the app (bgg.json items' `cards`)",
  cardsPanelRect: "the card reader's panel's size and place",
  portalFill:
    "an offer being put up on a sale portal: the fill job (features/sell/fill.js fillJob) and its tabId; its photos are in IndexedDB fillfile:<n>",
  "portalListed:<offer>:<portal>":
    "a listing's address seen after a fill (the tab reached the portal's listing page, or you gave it), waiting for the app",
  bggToken: "before profiles: the BGG token, moved to the first profile opened (app/state.js adoptOldKeys)",
  "bggToken:<profile>": "a profile's BGG API token (never in the config folder)",
  profile:
    "the profile open in this browser (its folder's name in the Graal folder's profiles/): every Graal tab, the panels and Graal's next start use it (core/data/profiles.js)",
  restoredAt: "when a backup was last put back (Settings › Backups): every Graal tab opens again on it (app/state.js)",
  theme:
    "light, dark or system (Settings › Look), for every page and panel of Graal's (core/ui/theme.js; the app writes it)",
  updateCheck:
    "the newest Graal release GitHub named, once a day: { at, latest, notes, told } (features/update/update-data.js)",
  reopenAfterUpdate: "the app page to open again after an update started Graal again (background.js)",
  appFeatures:
    "Settings › Features for background.js and the pages: { forumEditor: on / off, quoteSpoilerOver: a quoted post longer than this goes in a spoiler, orders: capturing orders on / off (Orders & prices), models: adding inserts by the right-click item on / off (Models), lang: the app's language } (the app writes it)",
  "insertCaptured:<time>":
    "an insert the right-click item read on a shop's tab { reading } (features/inserts/grab.js) or noted on Printables / MakerWorld { url }, waiting for the Inserts page (features/inserts/inserts-data.js applyCaptured)",
  forumProfiles:
    "the forums the rich editor works on (also the config folder's forums.json): { <host>: profile } (features/forum-editor/profiles.js)",
  forumRecognise:
    "the page you right-clicked to recognise as a forum: { tabId, origin, host, name, phpbb, error } (background.js)",
  "forumRequests:<host>":
    "when the rich editor last asked that forum, and until when it waits after a refusal (features/forum-editor/requests.js)",
};
