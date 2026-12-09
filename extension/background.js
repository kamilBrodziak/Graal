import { kvGet, clearJob } from "./core/data/store.js";
import { PAGE_SCRIPTS } from "./core/messages.js";

// Clicking the toolbar icon opens (or focuses) the MyGrail app tab.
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

// The site panel asks for a job it couldn't prepare itself (folder access needs a click in a MyGrail tab):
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
  } else if (msg?.type === "teachClosed") {
    chrome.storage.local.get("portalTeach").then(({ portalTeach: t }) => {
      if (t && (!sender.tab || t.tabId === sender.tab.id))
        chrome.storage.local.set({ portalTeach: { ...t, tabId: null } });
    });
  }
  reply?.({ ok: true });
});

// "Capture this order" on any page (a shop's order page): right-click menu or the keyboard shortcut. Chrome
// gives access to that one tab, at that moment (activeTab) – MyGrail doesn't run on shops otherwise.
const CAPTURE = "mg-capture-order";
// on the page (right-click anywhere) and on the toolbar icon (right-click it)
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CAPTURE,
      title: "MyGrail: capture this order",
      contexts: ["page", "selection", "link", "image"],
    });
    chrome.contextMenus.create({
      id: `${CAPTURE}-icon`,
      title: "Capture this order (shop page)",
      contexts: ["action"],
    });
  });
});
async function capture(tab) {
  if (!tab?.id || !/^https?:/.test(tab.url || "")) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: PAGE_SCRIPTS.capture,
    });
  } catch (e) {
    console.warn("MyGrail: can't open the order panel here:", e.message);
  }
}
chrome.contextMenus.onClicked.addListener((info, tab) => String(info.menuItemId).startsWith(CAPTURE) && capture(tab));
chrome.commands.onCommand.addListener(async (cmd, tab) => {
  if (cmd !== "capture-order") return;
  capture(tab || (await chrome.tabs.query({ active: true, currentWindow: true }))[0]);
});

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
    console.warn("MyGrail: can't open the teaching panel here:", e.message);
  }
}
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const { portalTeach: t } = await chrome.storage.local.get("portalTeach");
  if (t?.tabId === tabId) await chrome.storage.local.set({ portalTeach: { ...t, tabId: null } });
});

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
      console.warn("MyGrail: clearing the publish job", e);
    }
  }
});
