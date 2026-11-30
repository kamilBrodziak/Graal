// The order-capture panel (capture.html, an iframe inside a shop's page). It reads the order (../reader), lets you
// review every line – which of your games / expansions / upgrades it is, a new one, or skip – and queues the
// purchase for the app (chrome.storage `purchase:<time>`; app/state.js applies it when MyGrail is open).
//
//   bridge.js          messages to the page side (../page/shop.js)
//   catalog.js         your collection (`gamesIndex`) and what a line is in it (pure)
//   session.js         one review: its lines, the order's values, the totals check, the purchase (pure)
//   order-card.js, line-list.js, line-detail.js, bundle-contents.js, extra-lines.js   the review's parts
//   profile-editor.js  teaching a site where its values are (../profiles.js)
//   why.js             how the reader read this page (its trace)
import { readOrder, parseMoney, rulesFor, textSnapshot } from "../reader/index.js";
import { priced, effectivePrice } from "../../games/costs.js";
import { hostOf, readWithProfile } from "../profiles.js";
import { send, tell, snapshot, wireFrame } from "./bridge.js";
import { el, fmt, panel } from "./ui.js";
import { Catalog } from "./catalog.js";
import { Session } from "./session.js";
import { orderCard } from "./order-card.js";
import { listItem, totalsBox } from "./line-list.js";
import { lineDetail, calcText } from "./line-detail.js";
import { editProfile } from "./profile-editor.js";
import { whyBox } from "./why.js";
import { saveDirect, openConfigStore } from "./direct-save.js";
import {
  labelSuggestion,
  sectionSuggestions,
  excludeSuggestion,
  ruleChange,
  addToRules,
  practicePage,
} from "./teach.js";

const params = new URLSearchParams(location.search);
const href = params.get("href") || "";
// in the app (the Orders page's editor, no shop page): ?app=1&mode=new [&add=kind:id] | ?app=1&mode=edit&order=<id>
panel.app = params.get("app") === "1";
const editId = panel.app && params.get("mode") === "edit" ? params.get("order") || "" : "";
const $main = document.getElementById("main");
wireFrame();

/** The order being edited as a reading (its items with their prices, tax included), and its link and name. */
async function orderReading(index) {
  const empty = { items: [], summary: {}, date: "", currency: index.currency || "PLN", site: null, trace: null };
  const add = params.get("add");
  if (!editId) {
    // "+ add to an order…" on the Games page: that item as the first line
    const [kind, id] = add ? [add.slice(0, add.indexOf(":")), add.slice(add.indexOf(":") + 1)] : [];
    const it =
      kind === "bgg"
        ? (index.items || []).find((x) => x.id === id)
        : (index[kind === "bundle" ? "bundles" : "extras"] || []).find((x) => x.id === id);
    const items = it ? [{ name: it.name, qty: 1, price: 0, tax: 0, preset: `${kind}:${id}` }] : [];
    return { reading: { ...empty, items }, url: "", name: "" };
  }
  const opened = await openConfigStore();
  if (!opened.store) throw new Error(`the config folder can't be read here (${opened.why})`);
  const db = await opened.store.bgg();
  const o = db?.orders?.[editId];
  if (!o) throw new Error("this order isn't there any more");
  const pick = (m) => (m.kind === "bundle" ? db.bundles : m.kind === "extra" ? db.extras : db.items)?.[m.id];
  const items = (o.items || []).map((m) => {
    const it = pick(m);
    const p = it?.paid || {};
    const qty = Number(p.qty) || 1;
    const total = priced(p) ? effectivePrice(p).total : 0;
    return {
      name: it?.name || "(removed item)",
      qty,
      price: Math.round((total / qty) * 100) / 100,
      tax: 0,
      currency: o.currency,
      ...(p.variant ? { variant: p.variant } : {}),
      ...(it ? { preset: `${m.kind}:${m.id}` } : {}),
    };
  });
  const summary = {
    shipping: { amount: Number(o.shipping) || 0 },
    ...(o.total != null ? { total: { amount: Number(o.total) } } : {}),
  };
  return {
    reading: { ...empty, items, summary, date: o.date || "", currency: o.currency || empty.currency },
    url: o.url || "",
    name: o.name || "",
  };
}

async function main() {
  const {
    gamesIndex: index,
    orderRules: userRules,
    shopProfiles,
  } = await chrome.storage.local.get(["gamesIndex", "orderRules", "shopProfiles"]);
  if (!index?.items?.length) {
    $main.replaceChildren(
      el("p", {
        className: "muted",
        textContent: "Open MyGrail once (toolbar icon) so this panel knows your games, then try again.",
      }),
    );
    return;
  }
  // in the app there's no page: the order being edited, or an empty one (text pasted from an invoice fills it)
  const fromApp = panel.app ? await orderReading(index) : null;
  if (panel.app) {
    document.getElementById("site").textContent = editId
      ? "Edit order · removing a line removes its price"
      : "New order";
    document.getElementById("reset").hidden = true;
    if (!editId)
      document.getElementById("reset").before(
        el("button", {
          className: "hbtn",
          type: "button",
          title:
            "Text copied from a PDF invoice or an e-mail: the order reader fills the lines, shipping, total and date",
          textContent: "Paste text (PDF)…",
          onclick: () => pasteDialog(),
        }),
      );
  }
  const snap = panel.app
    ? { rows: [], lines: [], url: "" }
    : await snapshot({ sym: rulesFor(href, userRules).money.sym });
  if (snap?.__error) {
    $main.replaceChildren(el("p", { className: "warn", textContent: snap.__error }));
    return;
  }
  // the default reader, with the shop's rules and yours (config folder rules/orders.json)
  let rules = userRules || null; // yours (rules/orders.json); teaching adds to it
  let base = fromApp ? fromApp.reading : readOrder({ ...(snap || {}), url: href }, { userRules: rules });
  const cat = new Catalog(index);
  const host = hostOf(href);
  let profiles = shopProfiles || {};
  // auto: the site's profile (its layouts in order), else the default reader; or one of them only
  let mode = "auto";
  const profileOf = () => (profiles[host] && !profiles[host].deleted ? profiles[host] : null);
  const saveProfiles = async (p) => ((profiles = p), chrome.storage.local.set({ shopProfiles: p }));

  // teaching (teach.js): suggestions from your corrections, kept while the panel is open
  const teach = { picked: new Map(), excluded: new Map(), dismissed: new Set() };
  /** An accepted suggestion: into your rules (the config folder now, or through the app), then the page read again. */
  async function learn(sug, shopOnly) {
    const change = ruleChange(sug, shopOnly ? host : "");
    rules = addToRules(rules, change);
    await chrome.storage.local.set({ orderRules: rules });
    const opened = await openConfigStore().catch((e) => ({ store: null, why: e.message }));
    if (opened.store) await opened.store.file("rules/orders.json").update((f) => addToRules(f, change));
    else await chrome.storage.local.set({ [`ruleChange:${Date.now()}`]: change });
    teach.dismissed.add(sug.id);
    base = readOrder({ ...(snap || {}), url: href }, { userRules: rules });
    await showReview();
  }
  /** A practice page into training/<host>/ (directly, or queued for the app). */
  async function savePractice(page, direct) {
    const name = `training/${page.host || "page"}/${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}.json`;
    const opened = direct ? await openConfigStore() : { store: null };
    if (opened.store) await opened.store.file(name).save(page);
    else await chrome.storage.local.set({ [`training:${Date.now()}`]: { name, page } });
  }

  /** The order as the chosen reader sees it. -> { order, info: { i (layout), used } | null } */
  async function readNow() {
    const prof = profileOf();
    if (!prof || mode === "default") return { order: base, info: null };
    const tries = mode === "auto" ? prof.layouts.map((_, k) => k) : [Number(mode)];
    for (const k of tries) {
      const layout = prof.layouts[k];
      if (!layout) continue;
      const r = readWithProfile(await send("applyLayout", layout), layout, snap, base);
      if (r.found) return { order: r.order, info: { i: k, used: r.used } };
    }
    return { order: base, info: null };
  }
  const showReview = async () => {
    const { order, info } = await readNow();
    review(order, info);
  };
  const openEditor = (startAt) =>
    editProfile(
      {
        host,
        langs: cat.langs,
        snap,
        base,
        $main,
        profileOf,
        saveProfile: (prof) => saveProfiles({ ...profiles, [host]: prof }),
        deleteProfile: () =>
          saveProfiles({ ...profiles, [host]: { host, deleted: true, updated: new Date().toISOString() } }),
        onDone: () => ((mode = "auto"), showReview()),
      },
      startAt,
    );

  /** "Reading with": the profile / default reader, which parts came from where, "Why?". */
  /** The review on screen (the app's paste dialog keeps what you typed in its order card). */
  let current = null;
  /**
   * In the app, a new order: "Paste text (PDF)…" in the header opens a dialog over the editor; the order reader fills
   * the lines, shipping, total and date from the text (the link and name you typed stay).
   */
  function pasteDialog() {
    const area = el("textarea", {
      rows: 14,
      placeholder: "Products with their prices, shipping, total, date…",
    });
    const close = () => (back.remove(), document.removeEventListener("keydown", onKey));
    const onKey = (e) => e.key === "Escape" && close();
    const read = () => {
      const R = rulesFor("", rules);
      const keep = current ? { url: current.o.url, name: current.o.name } : null;
      close();
      review(readOrder(textSnapshot(area.value, R), { rules: R }), null, keep);
    };
    const back = el(
      "div",
      { className: "pmodal-back", onmousedown: (e) => e.target === back && close() },
      el(
        "div",
        { className: "pmodal" },
        el("div", { className: "sec-h", textContent: "Paste the text of the invoice or e-mail" }),
        el("div", {
          className: "muted small",
          textContent:
            "In the PDF: select all (Ctrl+A), copy, paste here. The lines it reads replace the ones in the editor; check them before saving.",
        }),
        area,
        el(
          "div",
          { className: "frow" },
          el("button", { className: "b ghost", type: "button", textContent: "Cancel", onclick: close }),
          el("button", { className: "b", type: "button", textContent: "Read the text", onclick: read }),
        ),
      ),
    );
    document.addEventListener("keydown", onKey);
    document.body.append(back);
    area.focus();
  }

  function modeBar(info, onWhy, onTeach) {
    const prof = profileOf();
    const FIELD_NAMES = ["products", "total", "shipping", "tax", "discount", "date"];
    let note = "";
    if (info) {
      const by = (k) => FIELD_NAMES.filter((f) => info.used[f] === k);
      note = [
        by("profile").length && `${by("profile").join(", ")} from the profile`,
        by("label").length && `${by("label").join(", ")} by their label`,
        by("default").length && `${by("default").join(", ")} by the default reader`,
      ]
        .filter(Boolean)
        .join(" · ");
    } else if (prof && mode !== "default")
      note =
        "The site profile found nothing on this page – the default reader was used. Add a fallback layout for this page.";
    const pick = prof
      ? el(
          "select",
          { onchange: (e) => ((mode = e.target.value), showReview()) },
          [
            { v: "auto", l: `${prof.name} profile, else the default reader` },
            { v: "default", l: "The default reader only" },
            ...prof.layouts.map((x, k) => ({ v: String(k), l: `Only ${x.name}` })),
          ].map((x) => el("option", { value: x.v, textContent: x.l, selected: x.v === mode })),
        )
      : el("strong", { textContent: base.site ? `the default reader + ${base.site} rules` : "the default reader" });
    return el(
      "div",
      { className: "modebar" },
      el(
        "div",
        { className: "mrow" },
        el("span", { className: "lbl", textContent: "Reading with" }),
        pick,
        el("button", {
          className: "b ghost whybtn",
          type: "button",
          title: "How the reader read this page: each decision and the rule behind it",
          textContent: "Why?",
          onclick: onWhy,
        }),
        el("button", {
          className: "b ghost notorder",
          type: "button",
          title:
            "Click a heading on the page whose products aren't part of your order (recommendations, gifts…): MyGrail offers to skip it from now on",
          textContent: "⊘ Not the order…",
          onclick: async () => {
            const sug = excludeSuggestion((await send("pick")) || "");
            if (sug) teach.excluded.set(sug.id, sug), onTeach();
          },
        }),
        el("button", {
          className: "b ghost teach",
          type: "button",
          title: `Pick on the page where ${host} shows each value; used every time you capture an order here`,
          textContent: prof ? "✎ Edit site profile" : "＋ Teach this site",
          onclick: () => openEditor(info?.i ?? 0),
        }),
      ),
      info
        ? el("div", { className: "mnote", textContent: `${prof.layouts[info.i].name}: ${note}` })
        : note
          ? el("div", { className: "mnote warn", textContent: note })
          : null,
    );
  }

  function review(order, info, carry = null) {
    const s = new Session({ cat, order, href: fromApp ? (carry?.url ?? fromApp.url) : href });
    current = s;
    if (fromApp) {
      // the order's own lines are what they were saved as; no "saved before" guessing
      s.known = [];
      s.o.name = carry?.name ?? fromApp.name;
      for (const l of s.lines)
        if (l.preset) Object.assign(l, { choice: l.preset, keep: true, replace: true, fromOrder: true, known: false });
    }
    const left = el("aside", { className: "left" });
    const right = el("section", { className: "right" });
    const listBox = el("div", { className: "llist" });
    const sum = el("div", { className: "sum" });
    const saveBtn = el("button", { className: "b", textContent: "Save" });
    const status = el("span", { className: "muted grow" });
    const whyHost = el("div");
    const teachHost = el("div");
    let shipNote = null;
    let calcEl = null;

    const v = {
      s,
      draw,
      recalc,
      // a value picked on the page: its label may be one the rules don't know
      onPick: (field, text) => {
        const sug = labelSuggestion(field, text, snap.lines || [], rulesFor(href, rules));
        if (sug) teach.picked.set(sug.id, sug);
        drawTeach();
      },
    };
    /** "Teach the reader": what your corrections suggest; This shop / All shops adds it to your rules. */
    function drawTeach() {
      if (panel.app) return; // nothing read from a page: nothing to teach
      // lines you skipped or removed yourself count (not ones it just couldn't match)
      const lines = s.lines.map((l) => ({ section: l.section, keep: l.keep || !l.userSkipped }));
      const all = [
        ...teach.picked.values(),
        ...teach.excluded.values(),
        ...sectionSuggestions(lines, s.removedSections, rulesFor(href, rules)),
      ];
      const sugs = [...new Map(all.map((x) => [x.id, x])).values()].filter((x) => !teach.dismissed.has(x.id));
      teachHost.replaceChildren(
        ...(sugs.length
          ? [
              el(
                "div",
                { className: "teachbox" },
                el("div", { className: "sec-h", textContent: "Teach the reader" }),
                sugs.map((x) =>
                  el(
                    "div",
                    { className: "tsug" },
                    el("span", { className: "grow", textContent: x.why }),
                    el("button", {
                      className: "b ghost",
                      type: "button",
                      title: `Only on ${host}`,
                      textContent: "This shop",
                      onclick: () => learn(x, true),
                    }),
                    el("button", {
                      className: "b ghost",
                      type: "button",
                      textContent: "All shops",
                      onclick: () => learn(x, false),
                    }),
                    el("button", {
                      className: "x",
                      type: "button",
                      title: "Not now",
                      textContent: "×",
                      onclick: () => (teach.dismissed.add(x.id), drawTeach()),
                    }),
                  ),
                ),
              ),
            ]
          : []),
      );
    }
    /** Prices and the check, without rebuilding the fields you're typing in. */
    function recalc() {
      const t = s.totals();
      if (calcEl) calcEl.replaceChildren(...calcText(s.lines[s.sel]?.alloc, s.o.currency));
      listBox.replaceChildren(...s.lines.map((l, i) => listItem(v, l, i)));
      if (shipNote) shipNote.textContent = s.o.shipTax && Number(s.o.shipping) ? `= ${fmt(t.ship, s.o.currency)}` : "";
      sum.replaceChildren(...totalsBox({ ...t, lines: s.lines.length }, s.o.currency));
      saveBtn.textContent = `Save ${t.kept}`;
      saveBtn.disabled = !t.kept;
      drawTeach();
    }
    function draw() {
      s.sel = Math.max(0, Math.min(s.sel, s.lines.length - 1));
      const card = orderCard(v);
      shipNote = card.shipNote;
      left.replaceChildren(card.node, el("div", { className: "sec-h", textContent: "Products" }), listBox, addLineBtn);
      if (s.lines.length) {
        const d = lineDetail(v, s.lines[s.sel], s.sel);
        calcEl = d.calc;
        right.replaceChildren(d.node);
      } else {
        calcEl = null;
        right.replaceChildren(
          el("p", {
            className: "muted",
            textContent: panel.app
              ? "No lines yet: + Add a line, or Paste text (PDF)… at the top."
              : "No products found. Add a line, or teach this site where its values are.",
          }),
        );
      }
      recalc();
    }
    const addLineBtn = el("button", {
      className: "b ghost addline",
      textContent: "+ Add a line",
      title: "Pick its name on the page, then its price (Esc: type them instead)",
      onclick: async () => {
        if (panel.app) {
          // no page to pick from: a line that opens the search of your collection
          s.addLine("New item", 0);
          Object.assign(s.lines[s.sel], { keep: true, searching: true });
          return draw();
        }
        // pick its name, then its price; Esc on either leaves it to type (a forum deal, a message)
        const name = await send("pick");
        const price = name ? (parseMoney(await send("pick"))?.amount ?? 0) : 0;
        s.addLine(name ? name.split("\n")[0] : "New item", price);
        draw();
      },
    });
    saveBtn.onclick = async () => {
      const r = s.purchase();
      if (r.error) {
        s.sel = r.line;
        draw();
        status.textContent = r.error;
        return;
      }
      saveBtn.disabled = true;
      status.textContent = "Saving…";
      // the app's editor: this order exactly (edit), or a new one even when another has the same link
      if (panel.app) r.record.order = { ...r.record.order, ...(editId ? { id: editId } : { fresh: true }) };
      // straight into the config folder; else queued for the app (direct-save.js says why)
      const direct = await saveDirect(r.record, index).catch((e) => ({ ok: false, why: e.message }));
      if (direct.ok) status.textContent = `Saved ${direct.applied} of ${r.record.lines.length} into MyGrail's files.`;
      else {
        await chrome.storage.local.set({ [`purchase:${Date.now()}`]: r.record });
        status.textContent = `Saved ${r.record.lines.length} – MyGrail adds them now if it's open, otherwise the next time you open it.`;
        status.title = `Not saved directly: ${direct.why}`;
      }
      if (panel.app) return tell("saved", { direct: direct.ok });
      // a practice page for the reader's tests (training/ in the config folder; no personal details)
      savePractice(practicePage(snap, href, s), direct.ok).catch((e) => console.warn("MyGrail: practice page", e));
    };
    const onWhy = () =>
      whyHost.firstChild
        ? whyHost.replaceChildren()
        : whyHost.replaceChildren(whyBox(order.trace || base.trace, { onClose: () => whyHost.replaceChildren() }));
    $main.replaceChildren(
      ...(panel.app ? [] : [modeBar(info, onWhy, drawTeach)]),
      whyHost,
      teachHost,
      el("div", { className: "split" }, left, right),
      el("div", { className: "foot" }, sum, el("div", { className: "frow" }, status, saveBtn)),
    );
    draw();
  }

  await showReview();
}

main().catch((e) =>
  $main.replaceChildren(el("p", { className: "bad", textContent: `Couldn't read the order: ${e.message}` })),
);
