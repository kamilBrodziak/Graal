import { kvGet, clearJob } from "./core/data/store.js";
import { PAGE_SCRIPTS } from "./core/messages.js";
import { activeForums, looksPhpbb } from "./features/forum-editor/profiles.js";
import { grab } from "./features/inserts/grab.js";

// Clicking the toolbar icon opens (or focuses) the Graal app tab.
chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL("app/app.html");
  const [tab] = await chrome.tabs.query({ url: `${url}*` });
  if (tab) {
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url });
  }
});

// The site panel asks for a job it couldn't prepare itself (folder access needs a click in a Graal tab):
// open the app on #/prepare/<site>/<model>/<mode>, which builds the job and sends you back (focusTab).
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type === "prepare" && sender.tab) {
    const url = chrome.runtime.getURL(
      `app/app.html#/prepare/${msg.site}/${encodeURIComponent(msg.modelId)}/${msg.mode || "new"}/${sender.tab.id}`,
    );
    chrome.tabs.create({ url, index: sender.tab.index + 1 });
  } else if (msg?.type === "focusTab" && msg.tabId) {
    chrome.tabs.update(Number(msg.tabId), { active: true });
    if (sender.tab) chrome.tabs.remove(sender.tab.id);
  } else if (msg?.type === "navigate" && sender.tab && /^https:\/\//.test(msg.url)) {
    chrome.tabs.update(sender.tab.id, { url: msg.url });
  } else if (msg?.type === "teachPortal" && /^https?:\/\//.test(msg.url)) {
    openTeaching(msg, sender.tab);
  } else if (msg?.type === "fillPortal" && /^https?:\/\//.test(msg.url)) {
    openFill(msg, sender.tab);
  } else if (msg?.type === "fillClosed") {
    chrome.storage.local.get("portalFill").then(({ portalFill: f }) => {
      if (f && (!sender.tab || f.tabId === sender.tab.id))
        chrome.storage.local.set({ portalFill: { ...f, closed: true } });
    });
  } else if (msg?.type === "readCards" && msg.url?.startsWith("https://boardgamegeek.com/")) {
    openCards(msg, sender.tab);
    // (a background from before this message existed answers without it: cards-sync.js)
    reply?.({ ok: true, opening: true });
    return;
  } else if (msg?.type === "cardsClosed") {
    cardsLeft(sender.tab?.id);
  } else if (msg?.type === "forumEditorOn") {
    forumEditorOn(msg.tabId);
  } else if (msg?.type === "teachClosed") {
    chrome.storage.local.get("portalTeach").then(({ portalTeach: t }) => {
      if (t && (!sender.tab || t.tabId === sender.tab.id))
        chrome.storage.local.set({ portalTeach: { ...t, tabId: null } });
    });
  }
  reply?.({ ok: true });
});

// "Capture this order" on any page (a shop's order page): right-click menu or the keyboard shortcut. Chrome
// After an update from Settings (features/update/update-data.js): starting again closed the app's tabs, so the app
// opens again where you were, and shows What's new.
chrome.runtime.onInstalled.addListener(async () => {
  const { reopenAfterUpdate } = await chrome.storage.local.get("reopenAfterUpdate");
  if (!reopenAfterUpdate) return;
  await chrome.storage.local.remove("reopenAfterUpdate");
  await chrome.tabs.create({ url: chrome.runtime.getURL(`app/app.html${reopenAfterUpdate}`) });
});

// gives access to that one tab, at that moment (activeTab) – Graal doesn't run on shops otherwise.
const CAPTURE = "mg-capture-order";
// on the page (right-click anywhere) and on the toolbar icon (right-click it)
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CAPTURE,
      title: "Graal: capture this order",
      contexts: ["page", "selection", "link", "image"],
    });
    chrome.contextMenus.create({
      id: `${CAPTURE}-icon`,
      title: "Capture this order (shop page)",
      contexts: ["action"],
    });
    chrome.contextMenus.create({
      id: FORUM,
      title: "Graal: use the rich editor on this forum",
      contexts: ["page", "editable"],
      visible: false,
    });
    chrome.contextMenus.create({
      id: `${FORUM}-icon`,
      title: "Use the rich editor on this forum (phpBB)",
      contexts: ["action"],
      visible: false,
    });
    chrome.contextMenus.create({
      id: INSERT,
      title: "Graal: add this insert",
      contexts: ["page", "link", "image"],
    });
    forumSetup();
    captureSetup();
  });
});
/** Orders & prices turned off (Settings › Features): no "capture this order" items, the shortcut does nothing. */
const capturing = async () => (await chrome.storage.local.get("appFeatures")).appFeatures?.orders !== false;
async function captureSetup() {
  const on = await capturing();
  for (const id of [CAPTURE, `${CAPTURE}-icon`])
    chrome.contextMenus.update(id, { visible: on }, () => chrome.runtime.lastError);
  const models = (await chrome.storage.local.get("appFeatures")).appFeatures?.models !== false;
  chrome.contextMenus.update(INSERT, { visible: models }, () => chrome.runtime.lastError);
}
chrome.runtime.onStartup.addListener(captureSetup);
chrome.storage.onChanged.addListener((ch, area) => area === "local" && ch.appFeatures && captureSetup());
async function capture(tab) {
  if (!tab?.id || !/^https?:/.test(tab.url || "") || !(await capturing())) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: PAGE_SCRIPTS.capture,
    });
  } catch (e) {
    console.warn("Graal: can't open the order panel here:", e.message);
  }
}
chrome.contextMenus.onClicked.addListener((info, tab) => {
  const id = String(info.menuItemId);
  if (id.startsWith(CAPTURE)) capture(tab);
  else if (id.startsWith(FORUM)) recognise(tab);
  else if (id === INSERT) addInsert(tab, info.linkUrl);
});
chrome.commands.onCommand.addListener(async (cmd, tab) => {
  if (cmd !== "capture-order") return;
  capture(tab || (await chrome.tabs.query({ active: true, currentWindow: true }))[0]);
});

// "Add this insert" (Models turned on): someone else's insert into the Inserts page. A Printables / MakerWorld model (the
// page, or a link to one you right-clicked) is noted by its address – the app reads it through the sites' APIs; a
// shop's product page is read right here, in the tab (activeTab: that tab, at that moment – a shop that turns Graal's
// own requests away shows you the page), by features/inserts/grab.js. The app then opens on the Inserts page, which adds it.
const INSERT = "mg-add-insert";
const MODEL_LINK =
  /^https:\/\/([a-z0-9-]+\.)?(printables\.com\/model\/\d+|makerworld\.com(\.cn)?\/[a-z-]*\/?models\/\d+)/i;
async function addInsert(tab, linkUrl) {
  const key = `insertCaptured:${Date.now()}`;
  const url = MODEL_LINK.test(linkUrl || "") ? linkUrl : tab?.url || "";
  if (MODEL_LINK.test(url)) await chrome.storage.local.set({ [key]: { url } });
  else if (tab?.id && /^https?:/.test(tab.url || ""))
    try {
      // (shops.json read here: the worker can't import JSON modules or wait at a module's top level)
      const shops = await (await fetch(chrome.runtime.getURL("features/inserts/shops.json"))).json();
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: grab,
        args: [shops],
      });
      await chrome.storage.local.set({ [key]: { reading: result } });
    } catch (e) {
      console.warn("Graal: can't read this page", e.message);
      return;
    }
  else return;
  const app = chrome.runtime.getURL("app/app.html");
  const [open] = await chrome.tabs.query({ url: `${app}*` });
  if (open) {
    await chrome.tabs.update(open.id, { active: true, url: `${app}#/inserts` });
    await chrome.windows.update(open.windowId, { focused: true });
  } else await chrome.tabs.create({ url: `${app}#/inserts`, ...(tab ? { index: tab.index + 1 } : {}) });
}

// Teaching a sale portal (Settings › Portals › Teach…): its "new offer" page in a new tab, and the teaching panel put
// in at every page load of that tab – a form of several pages, a login first – until the panel or the tab is closed.
// The app asked for access to the portal's pages with your click (features/sell/teach-sync.js).
async function openTeaching(msg, from) {
  const tab = await chrome.tabs.create({ url: msg.url, ...(from ? { index: from.index + 1 } : {}) });
  await chrome.storage.local.set({ portalTeach: { ...msg.teach, tabId: tab.id } });
  // the page may have loaded before its tab was noted
  if ((await chrome.tabs.get(tab.id)).status === "complete") await teachIn(tab.id);
}
chrome.tabs.onUpdated.addListener((tabId, info) => info.status === "complete" && teachIn(tabId));
async function teachIn(tabId) {
  const { portalTeach: t } = await chrome.storage.local.get("portalTeach");
  if (!t?.tabId || t.tabId !== tabId) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: PAGE_SCRIPTS.teach });
  } catch (e) {
    console.warn("Graal: can't open the teaching panel here:", e.message);
  }
}
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const { portalTeach: t, portalFill: f } = await chrome.storage.local.get(["portalTeach", "portalFill"]);
  if (t?.tabId === tabId) await chrome.storage.local.set({ portalTeach: { ...t, tabId: null } });
  if (f?.tabId === tabId) await chrome.storage.local.set({ portalFill: { ...f, tabId: null } });
});

// Putting an offer up on a sale portal (the offer page's "Put up on…"): the portal's "new offer" page in a new tab,
// the fill panel put in at every page load of that tab until you close it. Once you publish, the tab's address
// reaching the portal's listing page (its `listingUrl` pattern) is noted for the offer (portalListed:<offer>:<portal>):
// the app records the listing. Graal never presses the form's final button.
async function openFill(msg, from) {
  const tab = await chrome.tabs.create({ url: msg.url, ...(from ? { index: from.index + 1 } : {}) });
  await chrome.storage.local.set({ portalFill: { ...msg.fill, tabId: tab.id } });
  if ((await chrome.tabs.get(tab.id)).status === "complete") await fillIn(tab.id);
}
chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (info.status !== "complete") return;
  const { portalFill: f } = await chrome.storage.local.get("portalFill");
  if (!f?.tabId || f.tabId !== tabId) return;
  if (listingOf(f, tab.url)) {
    await chrome.storage.local.set({
      [`portalListed:${f.offerId}:${f.portal.id}`]: { url: tab.url, at: new Date().toISOString() },
      portalFill: { ...f, closed: true, listed: tab.url },
    });
    return;
  }
  await fillIn(tabId);
});
/** The tab is on the portal's page of a listing (features/sell/fill.js isListing). */
function listingOf(f, url) {
  try {
    return !!f.portal.listingUrl && new RegExp(f.portal.listingUrl, "i").test(url || "");
  } catch {
    return false;
  }
}
async function fillIn(tabId) {
  const { portalFill: f } = await chrome.storage.local.get("portalFill");
  if (!f?.tabId || f.tabId !== tabId || f.closed) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: PAGE_SCRIPTS.fill });
  } catch (e) {
    console.warn("Graal: can't open the fill panel here:", e.message);
  }
}

// Reading card counts from BGG (the Games page's Card counts…): one tab, the reader's panel put in on each game's Card
// Sets page (features/games/page/cards.js; the panel goes to the next one) until the panel or the tab is closed.
async function openCards(msg, from) {
  const tab = await chrome.tabs.create({ url: msg.url, ...(from ? { index: from.index + 1 } : {}) });
  await chrome.storage.local.set({ cardRead: { ...msg.read, tabId: tab.id } });
  if ((await chrome.tabs.get(tab.id)).status === "complete") await cardsIn(tab.id);
}
async function cardsLeft(tabId) {
  const { cardRead: r } = await chrome.storage.local.get("cardRead");
  if (r?.tabId && r.tabId === tabId) await chrome.storage.local.set({ cardRead: { ...r, tabId: null } });
}
chrome.tabs.onRemoved.addListener(cardsLeft);
chrome.tabs.onUpdated.addListener((tabId, info) => info.status === "complete" && cardsIn(tabId));
async function cardsIn(tabId) {
  const { cardRead: r } = await chrome.storage.local.get("cardRead");
  const game = r?.tabId === tabId && r.games[r.at];
  // only on the page of the game it's at (you may go somewhere else in that tab)
  if (
    !game ||
    !new RegExp(`^https://boardgamegeek\\.com/[a-z]+/${game.id}/.*sleeves`).test((await chrome.tabs.get(tabId)).url)
  )
    return;
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: PAGE_SCRIPTS.cards });
  } catch (e) {
    console.warn("Graal: can't open the card reader here:", e.message);
  }
}

// A publish recorded on a site (`result:<site>:<model>`, page/main.js): its job is done, so the job's stored files
// (IndexedDB, possibly hundreds of MB) are dropped now, not when the next job replaces them. The site page can't
// reach the extension's IndexedDB; this worker can.
chrome.storage.onChanged.addListener(async (ch, area) => {
  if (area !== "local") return;
  for (const [k, c] of Object.entries(ch)) {
    const r = c.newValue;
    if (!k.startsWith("result:") || !r?.site || r.mode === "found" || r.mode === "foundUpdate") continue;
    try {
      const job = await kvGet(`job:${r.site}`);
      if (job?.modelId === r.modelId) await clearJob(r.site);
    } catch (e) {
      console.warn("Graal: clearing the publish job", e);
    }
  }
});

// The rich editor on phpBB forums (Settings › Features; features/forum-editor). Its right-click items show while it's
// on. Recognising a forum: the page you right-clicked is read for phpBB's signs (activeTab: that tab, at that moment),
// then a small window asks for access to the forum's pages (features/forum-editor/recognise) – with your click, which
// a right-click menu can't give – and saves the forum. From then on the editor's page script is registered for each
// forum's pages; turned off, or a forum taken off, it's unregistered (its open pages put the forum's editor back).
const FORUM = "mg-forum-editor";
const FORUM_SCRIPT = "mg-forum-editor";

async function forumSetup() {
  const { appFeatures, forumProfiles } = await chrome.storage.local.get(["appFeatures", "forumProfiles"]);
  const on = !!appFeatures?.forumEditor;
  for (const id of [FORUM, `${FORUM}-icon`])
    chrome.contextMenus.update(id, { visible: on }, () => chrome.runtime.lastError);
  const matches = [];
  if (on)
    for (const p of activeForums(forumProfiles))
      if (await chrome.permissions.contains({ origins: [`${p.origin}/*`] })) matches.push(`${p.origin}/*`);
  try {
    const had = await chrome.scripting.getRegisteredContentScripts({ ids: [FORUM_SCRIPT] });
    if (had.length) await chrome.scripting.unregisterContentScripts({ ids: [FORUM_SCRIPT] });
    if (matches.length)
      await chrome.scripting.registerContentScripts([
        { id: FORUM_SCRIPT, matches, js: PAGE_SCRIPTS.forumEditor, runAt: "document_idle" },
      ]);
  } catch (e) {
    console.warn("Graal: the rich editor's page script", e);
  }
}
chrome.runtime.onStartup.addListener(forumSetup);
// Graal reloaded or updated: the page script registered again, so the forums get the new one
chrome.runtime.onInstalled.addListener(forumSetup);
chrome.storage.onChanged.addListener((ch, area) => {
  if (area === "local" && (ch.appFeatures || ch.forumProfiles)) forumSetup();
});
chrome.permissions.onRemoved.addListener(forumSetup);

/** The page you right-clicked: phpBB or not, then the window that turns the editor on there. */
async function recognise(tab) {
  if (!tab?.id) return;
  let found = { tabId: tab.id, error: true };
  if (/^https?:/.test(tab.url || ""))
    try {
      const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: phpbbSigns });
      found = { tabId: tab.id, origin: result.origin, host: result.host, name: result.name, phpbb: looksPhpbb(result) };
    } catch (e) {
      console.warn("Graal: can't read this page", e.message);
    }
  await chrome.storage.local.set({ forumRecognise: found });
  await chrome.windows.create({
    url: chrome.runtime.getURL("features/forum-editor/recognise/recognise.html"),
    type: "popup",
    width: 480,
    height: 360,
  });
}

/** Run on the page (no imports): what tells a phpBB forum, its address and its name. */
function phpbbSigns() {
  const board = document.querySelector("#site-description h1, .site-description h1")?.textContent?.trim();
  const og = document.querySelector('meta[property="og:site_name"]')?.getAttribute("content");
  return {
    bodyId: document.body?.id || "",
    generator: document.querySelector('meta[name="generator"]')?.getAttribute("content") || "",
    links: Array.from(document.querySelectorAll("a[href], form[action]"))
      .slice(0, 400)
      .map((a) => a.getAttribute("href") || a.getAttribute("action") || ""),
    scripts: Array.from(document.scripts)
      .map((s) => s.src)
      .filter(Boolean)
      .slice(0, 60),
    hasBbtags: Array.from(document.querySelectorAll("script:not([src])")).some((s) =>
      /\bbbtags\s*=/.test(s.textContent || ""),
    ),
    origin: location.origin,
    host: location.host,
    name: (board || og || document.title.split(" - ")[0] || location.host).slice(0, 80),
  };
}

/** A forum was recognised: its pages get the editor, and the page you're on gets it now. */
async function forumEditorOn(tabId) {
  await forumSetup();
  if (!tabId) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId: Number(tabId) }, files: PAGE_SCRIPTS.forumEditor });
  } catch (e) {
    console.warn("Graal: can't put the rich editor in here:", e.message);
  }
}
