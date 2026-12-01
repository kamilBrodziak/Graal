// Orders page: what was bought together, its items and its shipping. The order is the one place for a purchase's
// link, date and currency (items keep copies, data.js syncPaid); its shipping is split equally over its items and
// the Games page counts it only with its Shipping switch on. Orders come from the capture panel on a shop's page,
// and from the editor here (+ New order, ✎ Edit: the same panel in the app, ?app=1; text pasted from a PDF too).
// Regrouping: an item moves to another order, an order merges into another.
import { h, clear, toggle, confirmModal } from "../../core/ui/dom.js";
import { orderProblems } from "../games/problems.js";
import { state, saveBgg, reloadBgg } from "../../app/state.js";
import { formatMoney, priced, effectivePrice } from "../games/costs.js";
import { ordersOf, shippingShare, orderKey, addToOrder, newOrder, itemOf } from "./data.js";
import { recheckPanel } from "./recheck-panel.js";
import { indexed } from "../games/lookup.js";

const open = new Set(); // expanded orders, kept while the app is open
let problemsOnly = false; // "Problems only", kept while the app is open
let query = "";

/** "#/orders?add=bgg:123" (the Games page's "+ add to an order…") / "?open=<order id>" (its "→ order"). */
const hashParams = () => new URLSearchParams((location.hash.split("?")[1] || "").trim());

/**
 * The order editor: the capture panel inside the app (no shop page). params: "mode=new[&add=kind:id]" or
 * "mode=edit&order=<id>". It saves into the config folder itself; then the data is read again.
 */
function orderEditor(params, onSaved) {
  const frame = h("iframe.oeframe", {
    src: chrome.runtime.getURL(`features/orders/capture/capture.html?app=1&${params}`),
    title: "Order editor",
  });
  const back = h("div.modal-back.oeback", frame);
  const close = () => (back.remove(), window.removeEventListener("message", onMsg));
  async function onMsg(e) {
    if (e.source !== frame.contentWindow || !e.data?.modelMakerShop) return;
    if (e.data.cmd === "close") close();
    if (e.data.cmd === "saved") {
      close();
      await reloadBgg();
      onSaved();
    }
  }
  window.addEventListener("message", onMsg);
  document.body.append(back);
}

export function renderOrders($view) {
  const db = state.bgg;
  const nameOf = (m) => {
    if (m.kind === "bundle") return { name: db.bundles?.[m.id]?.name || "?", kind: "bundle", it: db.bundles?.[m.id] };
    if (m.kind === "extra") {
      const x = db.extras?.[m.id];
      return {
        name: x?.name || "?",
        kind: x?.kind || "upgrade",
        game: x?.baseId ? db.items[x.baseId]?.name : "",
        it: x,
      };
    }
    const it = db.items[m.id];
    return { name: it?.name || "?", kind: it?.type === "expansion" ? "expansion" : "game", it };
  };
  const money = (v, c) => formatMoney(v, (c || "PLN").toUpperCase());
  const list = h("div.orders");
  // orders with something to fix: no date, unpriced items, a total that doesn't add up… (features/games/problems.js)
  const problemCount = ordersOf(db).filter((o) => (o.items || []).length && orderProblems(db, o).length).length;
  const problemsToggle = problemCount
    ? toggle(problemsOnly, (v) => ((problemsOnly = v), fill()), `Problems only (${problemCount})`, {
        title:
          "Orders with no date, items without a price, another currency, shipping not set or a total that doesn't add up",
      })
    : null;
  const searchIn = h("input", {
    type: "search",
    placeholder: "Search shops and items…",
    value: query,
    oninput: (e) => ((query = e.target.value.toLowerCase()), fill()),
  });

  /** Everything saved with an order link, by link. */
  function savedByLink() {
    const out = new Map();
    const add = (kind, it) => {
      if (!it.paid?.url) return;
      const k = orderKey(it.paid.url);
      if (!out.has(k)) out.set(k, { url: it.paid.url, saved: [] });
      out.get(k).saved.push({
        kind,
        id: it.id,
        name: it.name,
        names: { ...(it.names || {}), ...(it.myNames || {}) },
        price: it.paid.price,
        currency: it.paid.currency,
        date: it.paid.date || "",
        item: it,
      });
    };
    for (const it of Object.values(db.items)) add("bgg", it);
    for (const x of Object.values(db.extras || {})) add("extra", x);
    for (const b of Object.values(db.bundles || {})) add("bundle", b);
    return out;
  }

  // "↻ Recheck all orders" (recheck-panel.js)
  const recheckBox = recheckPanel({ links: () => [...savedByLink().values()], onChanged: () => fill() });

  // one draw: an item's order / bundle answered from one index (games/lookup.js)
  function fill() {
    return indexed(db, fillNow);
  }
  function fillNow() {
    // orders without items too (an order whose items were removed, with its shipping): merge or delete them
    const all = ordersOf(db).sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
    const shown = all.filter(
      (o) =>
        (!problemsOnly || orderProblems(db, o).length) &&
        (!query ||
          [o.shop, o.name, o.url, ...(o.items || []).map((m) => nameOf(m).name)]
            .join(" ")
            .toLowerCase()
            .includes(query)),
    );
    clear(
      list,
      shown.length
        ? shown.map(orderRow)
        : h(
            "p.muted",
            all.length
              ? "No order matches."
              : "No orders yet. Capture one on a shop's order page (right-click › MyGrail: capture this order), or + New order.",
          ),
    );
  }

  function orderRow(o) {
    const isOpen = open.has(o.id);
    const cur = (o.currency || "PLN").toUpperCase();
    const items = (o.items || []).map((m) => ({ m, ...nameOf(m) }));
    const itemsSum = items.reduce((a, x) => a + (priced(x.it?.paid) ? effectivePrice(x.it.paid).total : 0), 0);
    const paidTotal = Math.round((itemsSum + (Number(o.shipping) || 0)) * 100) / 100;
    const check =
      o.total != null && Math.abs(paidTotal - Number(o.total)) > 0.05
        ? h(
            "span.warn",
            { title: "The products and shipping don't add up to what the shop says you paid" },
            ` · the shop says ${money(o.total, cur)}`,
          )
        : null;
    const save = () => saveBgg();
    const issues = orderProblems(db, o);
    const shipIn = h("input", {
      type: "number",
      min: "0",
      step: "0.01",
      value: o.shipping ?? 0,
      title: "What you paid for delivery, tax included; split equally over the items",
      onclick: (e) => e.stopPropagation(),
      onchange: (e) => (
        (o.shipping = e.target.value === "" ? 0 : Number(e.target.value)), delete o.shippingUnset, save(), fill()
      ),
    });
    return h(
      "div.order",
      { dataset: { order: o.id } },
      h(
        "div.ohead",
        {
          onclick: (e) => !e.target.closest("a,input,button") && (isOpen ? open.delete(o.id) : open.add(o.id), fill()),
        },
        h("span.tog", isOpen ? "▾" : "▸"),
        h("div.odate", o.date || h("span.warn", "no date")),
        h(
          "div.oname",
          h("strong", o.shop || o.name || "Order"),
          o.url ? [" ", h("a", { href: o.url, target: "_blank", rel: "noopener", title: o.url }, "🔗")] : null,
          h(
            "div.small.muted",
            `${items.length} item${items.length === 1 ? "" : "s"}: ${items
              .map((x) => x.name)
              .slice(0, 3)
              .join(", ")}${items.length > 3 ? "…" : ""}`,
          ),
        ),
        h("div.small", h("div.muted", "Products"), money(itemsSum, cur)),
        h("label.small.oship", h("div.muted", "Shipping"), h("span.price", shipIn, h("span.muted", cur))),
        h("div.small", h("div.muted", "Paid"), h("strong", money(paidTotal, cur)), check),
        h(
          "span.oacts",
          issues.length ? h("span.badge.warn", { title: issues.join("\n") }, `⚠ ${issues.length}`) : null,
          h(
            "button.icon",
            { title: "Edit the order: its link, date, shipping, lines and their prices", onclick: () => edit(o) },
            "✎",
          ),
          h(
            "button.icon.danger",
            {
              title: "Delete the order and its items' prices",
              onclick: async () =>
                (await confirmModal(
                  `Delete this order${o.shop ? ` from ${o.shop}` : ""}? Its ${items.length} item${items.length === 1 ? "" : "s"} lose their price.`,
                  { title: "Delete the order?", ok: "Delete" },
                )) && (remove(o), save(), fill()),
            },
            "×",
          ),
        ),
      ),
      isOpen && issues.length
        ? h(
            "div.oissues.warn.small",
            issues.map((t) => h("div", `⚠ ${t}`)),
          )
        : null,
      isOpen
        ? h(
            "div.oitems",
            items.map((x) => {
              const sh = shippingShare(db, x.m.kind, x.m.id);
              const p = x.it?.paid;
              return h(
                "div.oitem",
                h(
                  "div",
                  h("span", x.name),
                  h(
                    "span.small.muted",
                    ` · ${x.kind}${x.game ? ` of ${x.game}` : ""}${p?.variant ? ` · ${p.variant}` : ""}`,
                  ),
                ),
                h(
                  "div.small",
                  priced(p) ? money(effectivePrice(p).total, p.currency || cur) : h("span.warn", "no price"),
                ),
                h("div.small.muted", sh ? `+${money(sh.amount, sh.currency)} shipping` : ""),
                moveSelect(o, x.m),
              );
            }),
            h("div.omerge.small", "Bought together with another order? ", mergeSelect(o)),
          )
        : null,
    );
  }

  /** An order deleted: its items' prices go with it (the order is where they were bought); a variant stays. */
  function remove(o) {
    for (const m of o.items || []) {
      const it = itemOf(db, m.kind, m.id);
      if (!it?.paid) continue;
      if (it.paid.variant) it.paid = { variant: it.paid.variant };
      else delete it.paid;
    }
    delete db.orders[o.id];
  }

  const orderLabel = (o) =>
    `${o.date || "no date"} · ${o.shop || o.name || "order"} (${(o.items || []).length} item${(o.items || []).length === 1 ? "" : "s"})`;
  /** Other orders to pick: the same shop first, then by date. */
  const others = (o) =>
    ordersOf(db)
      .filter((x) => x !== o)
      .sort(
        (a, b) =>
          Number(b.shop === o.shop) - Number(a.shop === o.shop) || String(b.date || "").localeCompare(a.date || ""),
      );

  /** "Move to…": the item goes to another order (or a new one, same link and date), with its price. */
  function moveSelect(o, m) {
    return h(
      "select.small",
      {
        title: "Move it to another order (with its price); its shipping share follows the order it's in",
        onchange: (e) => {
          const to =
            e.target.value === "new"
              ? newOrder(db, { url: o.url, date: o.date, currency: o.currency })
              : db.orders[e.target.value];
          if (!to) return;
          addToOrder(db, to, m.kind, m.id);
          open.add(to.id);
          saveBgg();
          fill();
        },
      },
      h("option", { value: "" }, "Move to…"),
      h("option", { value: "new" }, "a new order (same link and date)"),
      others(o).map((x) => h("option", { value: x.id }, orderLabel(x))),
    );
  }

  /** "Merge into…": every item of this order goes to the other one, shipping and total added; this one goes. */
  function mergeSelect(o) {
    return h(
      "select.small",
      {
        title: "Its items, shipping and total go to the other order (keeping that one's link and date)",
        onchange: async (e) => {
          const sel = e.target;
          const to = db.orders[sel.value];
          if (
            !to ||
            !(await confirmModal(
              `Merge this order into ${orderLabel(to)}? Its link and date are kept; the shipping is added.`,
              { title: "Merge the orders?", ok: "Merge", danger: false },
            ))
          )
            return (sel.value = "");
          for (const m of [...(o.items || [])]) addToOrder(db, to, m.kind, m.id);
          to.shipping = Math.round(((Number(to.shipping) || 0) + (Number(o.shipping) || 0)) * 100) / 100;
          if (o.total != null) to.total = Math.round(((Number(to.total) || 0) + Number(o.total)) * 100) / 100;
          delete db.orders[o.id];
          open.delete(o.id);
          open.add(to.id);
          saveBgg();
          fill();
        },
      },
      h("option", { value: "" }, "Merge into…"),
      others(o).map((x) => h("option", { value: x.id }, orderLabel(x))),
    );
  }

  const edit = (o) => orderEditor(`mode=edit&order=${encodeURIComponent(o.id)}`, () => (open.add(o.id), fill()));
  const newOne = (add = "") => orderEditor(`mode=new${add ? `&add=${encodeURIComponent(add)}` : ""}`, () => fill());

  clear(
    $view,
    h(
      "div.toolbar",
      h("h1.grow", "Orders"),
      problemsToggle,
      searchIn,
      h(
        "button.btn",
        { title: "An order typed by hand, or read from text pasted from a PDF invoice", onclick: () => newOne() },
        "+ New order",
      ),
    ),
    h(
      "p.hint",
      "Things bought together: where (the link), when, the shipping you paid and what each item cost. Prices, dates and links are edited here (✎); the Games page shows them. Shipping is split equally over an order's items; the Games page counts it only when its Shipping switch is on.",
    ),
    recheckBox,
    list,
  );
  fill();
  // from the Games page: "+ add to an order…" opens a new order with that item; "→ order" opens that order
  const q = hashParams();
  if (q.get("add")) newOne(q.get("add"));
  const want = q.get("open");
  if (want && db.orders?.[want]) {
    open.add(want);
    fill();
    list.querySelector(`[data-order="${CSS.escape(want)}"]`)?.scrollIntoView({ block: "center" });
  }
  if (q.toString()) history.replaceState(null, "", "#/orders");
}
