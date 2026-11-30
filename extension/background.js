import { kvGet, clearJob } from "./core/data/store.js";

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
      files: ["features/orders/page/snapshot.js", "features/orders/page/shop.js"],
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
