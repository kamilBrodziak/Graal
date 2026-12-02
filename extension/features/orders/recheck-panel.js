// Orders page · "↻ Recheck all orders": every saved order link opened in a background tab, read like the capture
// panel reads it (page/snapshot.js + reader), and compared with what you saved (recheck.js). For each order: why
// it couldn't be read (signed out, moved, gone), what differs, and what to do – open it, retry it, use the page's
// price, fill missing dates. Results stay while the app is open; each run goes into the activity log.
import { h, clear } from "../../core/ui/dom.js";
import { state, saveBgg } from "../../app/state.js";
import { readOrder, rulesFor } from "./reader/index.js";
import { compareOrder, unreadableReason } from "./recheck.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// kept while the app is open: { running, stop, done, total, results: [{ url, saved, …compareOrder, reason }] }
/** Order pages read at the same time (each in its own background tab; one per shop). */
const RECHECK_TABS = 3;
const recheck = { running: false, stop: false, done: 0, total: 0, results: [], note: "" };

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
    const r = compareOrder(readOrder(snap, { userRules: state.orderRules }), saved, {
      shippingTaxRate: Number(state.settings.shippingTax ?? 23),
    });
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

const problems = (r) =>
  !r.readable ||
  (r.check && !r.check.ok) ||
  r.newOnPage.length ||
  r.pairs.some((p) => p.priceDiff != null && Math.abs(p.priceDiff) > 0.05) ||
  r.missingDates.length;
const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/**
 * The Recheck box of the Orders page.
 * @param {{ links: () => { url: string, saved: any[] }[], onChanged: () => void }} opts links: everything saved
 *   with an order link, by link; onChanged: after a fix was saved (the page redraws its orders)
 */
export function recheckPanel({ links, onChanged }) {
  const box = h("div.recheck");

  async function run(only = null) {
    const all = links().filter((x) => /^https?:/.test(x.url));
    const todo = only ? all.filter((x) => only.includes(x.url)) : all;
    const origins = [...new Set(todo.map((x) => `${new URL(x.url).origin}/*`))];
    // the extension only reads shops when you ask: this asks for these sites once (Chrome remembers it)
    const granted = await chrome.permissions.request({ origins }).catch(() => false);
    if (!granted) {
      recheck.note =
        "Chrome didn't allow reading those shops' sites, so nothing was checked. Recheck asks for it again.";
      return draw();
    }
    Object.assign(recheck, { running: true, stop: false, done: 0, total: todo.length, note: "" });
    if (!only) recheck.results = [];
    draw();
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
          const r = await check(link);
          const i = recheck.results.findIndex((x) => x.url === r.url);
          if (i >= 0) recheck.results[i] = r;
          else recheck.results.push(r);
          recheck.done++;
          draw();
        } finally {
          busy.delete(hostOf(link.url));
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(RECHECK_TABS, todo.length) }, worker));
    recheck.running = false;
    draw();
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

  /** Applies a fix to your data, saves, redraws. */
  async function fix(fn) {
    fn();
    await saveBgg();
    onChanged();
    draw();
  }

  function orderBox(r) {
    const bits = [];
    if (!r.readable) bits.push(h("div.warn", r.reason?.text || "Not readable."));
    if (r.check && !r.check.ok)
      bits.push(
        h(
          "div.warn",
          `Products + shipping = ${r.check.counted}, the page's total is ${r.check.total}: open it and capture it again to see which line differs.`,
        ),
      );
    for (const p of r.pairs)
      if (p.priceDiff != null && Math.abs(p.priceDiff) > 0.05)
        bits.push(
          h(
            "div.rline",
            `${p.saved.name}: saved ${p.saved.price}, on the page ${p.gross} `,
            h(
              "button.link.small",
              {
                title: "Save the page's price on this item (your saved one is in the backups)",
                onclick: () =>
                  fix(() => {
                    p.saved.item.paid.price = p.gross;
                    p.priceDiff = 0;
                    state.store.log(
                      "recheck",
                      `${p.saved.name}: price ${p.saved.price} -> ${p.gross} (from its order page)`,
                      { url: r.url },
                    );
                  }),
              },
              "use the page's price",
            ),
          ),
        );
    if (r.newOnPage.length)
      bits.push(
        h(
          "div",
          `On the page, not saved: ${r.newOnPage.map((l) => `${l.name} (${l.price})`).join("; ")} – open it and capture it to add them.`,
        ),
      );
    if (r.readable && r.notOnPage.length)
      bits.push(h("div.muted", `Saved, not found on the page: ${r.notOnPage.map((x) => x.name).join("; ")}`));
    if (r.missingDates.length)
      bits.push(h("div", `No date saved: ${r.missingDates.map((x) => x.name).join("; ")} (the page says ${r.date})`));
    return h(
      "div.ritem",
      h(
        "div.rhead2",
        h("strong", hostOf(r.url)),
        h(
          "a.small",
          {
            href: r.url,
            target: "_blank",
            rel: "noopener",
            title: r.reason?.kind === "signin" ? "Sign in there, then Retry" : "",
          },
          "open",
        ),
        h("button.link.small", { disabled: recheck.running, onclick: () => run([r.url]) }, "retry"),
      ),
      bits,
    );
  }

  function draw() {
    const R = recheck.results;
    const datesToFill = R.flatMap((r) => r.missingDates.map((s) => ({ s, date: r.date })));
    const unreadable = R.filter((r) => !r.readable);
    const signin = [...new Set(unreadable.filter((r) => r.reason?.kind === "signin").map((r) => hostOf(r.url)))];
    const head = h(
      "div.rhead",
      h(
        "button",
        {
          disabled: recheck.running,
          title:
            "Open every order link in a background tab, read it like the capture panel does and compare it with what you saved. Chrome asks once for access to those shops' sites.",
          onclick: () => run(),
        },
        recheck.running ? `Checking ${recheck.done + 1} of ${recheck.total}…` : "↻ Recheck all orders",
      ),
      recheck.running ? h("button", { onclick: () => (recheck.stop = true) }, "Stop") : null,
      R.length
        ? h(
            "span.small.muted",
            `${R.filter((r) => !problems(r)).length} fine · ${R.filter((r) => r.readable && problems(r)).length} with differences · ${unreadable.length} not readable`,
          )
        : null,
      unreadable.length && !recheck.running
        ? h(
            "button",
            { title: "After signing in to those shops", onclick: () => run(unreadable.map((r) => r.url)) },
            `Retry the ${unreadable.length} not readable`,
          )
        : null,
      datesToFill.length && !recheck.running
        ? h(
            "button",
            {
              title: "Set the order's date (from its page) on the items saved without one",
              onclick: () =>
                fix(() => {
                  for (const { s, date } of datesToFill) if (s.item.paid && !s.item.paid.date) s.item.paid.date = date;
                  for (const r of R) r.missingDates = [];
                  state.store.log(
                    "recheck",
                    `Filled ${datesToFill.length} missing purchase date(s) from the order pages`,
                  );
                }),
            },
            `Fill ${datesToFill.length} missing date${datesToFill.length === 1 ? "" : "s"}`,
          )
        : null,
      recheck.note ? h("span.warn.small", recheck.note) : null,
    );
    const hint = signin.length
      ? h(
          "div.hint",
          `Sign in to ${signin.join(", ")} in this browser (open one of its orders), then "Retry the ${unreadable.length} not readable".`,
        )
      : !R.length
        ? h(
            "div.hint.small",
            "Reads each order page again and lists what's different from what you saved: prices, items, totals, missing dates.",
          )
        : null;
    clear(box, head, hint, R.filter(problems).length ? h("div.rlist", R.filter(problems).map(orderBox)) : null);
  }

  draw();
  return box;
}
