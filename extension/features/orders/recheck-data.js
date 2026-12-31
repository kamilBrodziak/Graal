// Orders page · Recheck (<g-order-recheck>, the Recheck tab): every saved order link opened in a background tab, read
// like the capture panel reads it (page/snapshot.js + reader), and compared with what you saved (recheck.js). For each
// order: why it couldn't be read (signed out, moved, gone), what differs, and the fixes – the page's price, the missing
// dates. Results stay while the app is open; each run goes into the activity log.
import { reactive, markRaw } from "../../core/vendor/reactivity.js";
import { state, saveBgg } from "../../app/state.js";
import { bumpData } from "../../app/reactive-state.js";
import { readOrder, rulesFor } from "./reader/index.js";
import { compareOrder, unreadableReason } from "./recheck.js";
import { savedByLink } from "./orders-data.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Order pages read at the same time (each in its own background tab; one per shop). */
const RECHECK_TABS = 3;

/**
 * What the Recheck tab shows: the run (running, done of total, stop asked), its results ({ url, saved, …compareOrder,
 * reason }, raw: they hold your saved items) and the filter picked. note: "denied" when Chrome didn't allow the shops.
 */
export const recheck = reactive({
  running: false,
  stop: false,
  done: 0,
  total: 0,
  results: [],
  note: "",
  filter: "problems",
  ranAt: "",
});

/** Opens the order page in a background tab, reads it, closes it. -> { snap, finalUrl } */
async function readPage(url) {
  const tab = await chrome.tabs.create({ url, active: false });
  try {
    for (let t = 0; t < 60; t++) {
      if ((await chrome.tabs.get(tab.id)).status === "complete") break;
      await sleep(500);
    }
    const read = async () => {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["features/orders/page/snapshot.js"] });
      const [r] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: (sym) => globalThis.__mgSnapshot({ sym }),
        args: [rulesFor(url, state.orderRules).money.sym],
      });
      return r?.result || { rows: [], lines: [] };
    };
    // pages that build themselves (Gamefound) need a moment after loading
    await sleep(2500);
    let snap = await read();
    if (!(snap.rows || []).length) {
      await sleep(4000);
      snap = await read();
    }
    const finalUrl = (await chrome.tabs.get(tab.id)).url || url;
    return { snap, finalUrl };
  } finally {
    chrome.tabs.remove(tab.id).catch(() => {});
  }
}

/** One order link: read and compared. */
async function check({ url, saved }) {
  try {
    const { snap, finalUrl } = await readPage(url);
    const r = compareOrder(
      readOrder(snap, { userRules: state.orderRules, dateOrder: state.settings.dateOrder }),
      saved,
      {
        shippingTaxRate: Number(state.settings.shippingTax ?? 23),
      },
    );
    return { url, saved, ...r, reason: r.readable ? null : unreadableReason(snap, url, finalUrl) };
  } catch (e) {
    return {
      url,
      saved,
      readable: false,
      reason: { kind: "error", text: e.message },
      pairs: [],
      newOnPage: [],
      notOnPage: saved,
      missingDates: [],
    };
  }
}

/** A saved price that differs from the page's by more than rounding. */
export const priceOff = (p) => p.priceDiff != null && Math.abs(p.priceDiff) > 0.05;

/** Something to look at in this result: not readable, a total that doesn't add up, lines or prices or dates. */
export const problems = (r) =>
  !r.readable || (r.check && !r.check.ok) || r.newOnPage.length || r.pairs.some(priceOff) || r.missingDates.length;

export const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/** Reads the order links again: all of them, or `only` these. Chrome asks once for access to those shops' sites. */
export async function runRecheck(only = null) {
  const all = savedByLink().filter((x) => /^https?:/.test(x.url));
  const todo = only ? all.filter((x) => only.includes(x.url)) : all;
  if (!todo.length) return;
  const origins = [...new Set(todo.map((x) => `${new URL(x.url).origin}/*`))];
  // the extension only reads shops when you ask: this asks for these sites once (Chrome remembers it)
  const granted = await chrome.permissions.request({ origins }).catch(() => false);
  if (!granted) {
    recheck.note = "denied";
    return;
  }
  Object.assign(recheck, { running: true, stop: false, done: 0, total: todo.length, note: "" });
  if (!only) recheck.results = [];
  // a few pages at a time, but one at a time per shop (no burst of tabs on one site)
  const queue = [...todo];
  const busy = new Set();
  const worker = async () => {
    for (;;) {
      if (recheck.stop) return;
      const at = queue.findIndex((x) => !busy.has(hostOf(x.url)));
      if (at < 0) {
        if (!queue.length) return;
        await sleep(300); // only links of shops being read now are left
        continue;
      }
      const [link] = queue.splice(at, 1);
      busy.add(hostOf(link.url));
      try {
        const r = markRaw(await check(link));
        recheck.results = [...recheck.results.filter((x) => x.url !== r.url), r];
        recheck.done++;
      } finally {
        busy.delete(hostOf(link.url));
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(RECHECK_TABS, todo.length) }, worker));
  recheck.running = false;
  recheck.ranAt = new Date().toISOString();
  const R = recheck.results;
  await state.store.log(
    "recheck",
    `Rechecked ${todo.length} order link${todo.length === 1 ? "" : "s"}: ${R.filter((r) => !problems(r)).length} fine, ${R.filter((r) => r.readable && problems(r)).length} with differences, ${R.filter((r) => !r.readable).length} not readable`,
    {
      notReadable: R.filter((r) => !r.readable).map((r) => ({ url: r.url, why: r.reason?.text })),
      differences: R.filter((r) => r.readable && problems(r)).map((r) => r.url),
    },
    { attention: R.some((r) => !r.readable || problems(r)) },
  );
}

export function stopRecheck() {
  recheck.stop = true;
}

/** Applies a fix to your data, saves; the Orders page and the results show it. */
async function fix(fn) {
  fn();
  recheck.results = [...recheck.results];
  await saveBgg();
  bumpData();
}

/** Saves the page's price on an item (your saved one is in the backups). */
export function usePagePrice(r, p) {
  return fix(() => {
    p.saved.item.paid.price = p.gross;
    p.priceDiff = 0;
    state.store.log("recheck", `${p.saved.name}: price ${p.saved.price} -> ${p.gross} (from its order page)`, {
      url: r.url,
    });
  });
}

/** The items saved without a date: the date of their order's page. */
export const datesToFill = () => recheck.results.flatMap((r) => r.missingDates.map((s) => ({ s, date: r.date })));

export function fillDates() {
  const todo = datesToFill();
  return fix(() => {
    for (const { s, date } of todo) if (s.item.paid && !s.item.paid.date) s.item.paid.date = date;
    for (const r of recheck.results) r.missingDates = [];
    state.store.log("recheck", `Filled ${todo.length} missing purchase date(s) from the order pages`);
  });
}
