// Games page · Rows: the open game's Bought tab (the game, its expansions and upgrades, bundles, your own entries:
// what you paid, when, in which order) and its Names tab (each item's name in your languages).
// A part of renderGames() (games-page.js): it gets the page's shared state and functions in `page`.
import { h, clear, select } from "../../../core/ui/dom.js";
import { state, setGameName } from "../../../app/state.js";
import { LANGS, BASE } from "../../../core/lang.js";
import { shortExpansionName, expansionsOf, extrasOf, yearText } from "../bgg.js";
import { bundleOfItem } from "../costs.js";
import { statusBadges } from "../badges.js";
import { tabOf } from "./view.js";
import { newId } from "../../../core/id.js";
import { forgetItem } from "../../orders/data.js";

export function rowsPart(page) {
  const { db } = page;
  const fill = (...a) => page.fill(...a);
  const kindOf = (...a) => page.kindOf(...a);
  const linkLine = (...a) => page.linkLine(...a);
  const persist = (...a) => page.persist(...a);
  const priceCell = (...a) => page.priceCell(...a);
  const dateCell = (...a) => page.dateCell(...a);
  const orderCell = (...a) => page.orderCell(...a);

  /** Your own entry removed: out of its order and bundles too (else they'd point at nothing), logged. */
  function removeExtra(it) {
    const orders = forgetItem(db, "extra", it.id);
    for (const b of Object.values(db.bundles || {}))
      b.items = (b.items || []).filter((m) => !(m.kind === "extra" && m.id === it.id));
    delete db.extras[it.id];
    state.store
      .log("fix", `Removed your ${it.kind || "entry"} "${it.name}"${orders.length ? " (and from its order)" : ""}`, {
        id: it.id,
        paid: it.paid || null,
        orders: orders.map((o) => o.id),
      })
      .catch(() => {});
  }

  // an expansion's status badge only when it differs from its game's
  const statusText = (it) =>
    [statusBadges(it, true)]
      .flat()
      .map((b) => b?.textContent || "")
      .join("|");
  const sameStatus = (a, b) => statusText(a) === statusText(b);
  const kindLabel = (it, extra) =>
    extra
      ? it.baseId === null
        ? "Universal upgrade"
        : it.kind === "upgrade"
          ? "Your upgrade"
          : "Your expansion (not from BGG)"
      : it.type === "expansion"
        ? "Expansion"
        : "Base game";

  /**
   * One item of the Bought tab. opts: base (its game: short name, status only when different), label (instead of
   * its name), inBundle (its price is the bundle's: a way out instead), sub (more under its name).
   */
  function itemRow(it, { base = null, label = null, inBundle = null, sub = null } = {}) {
    const extra = db.extras[it.id] === it;
    const bundle = inBundle ? null : bundleOfItem(db, kindOf(it), it.id);
    const name = label || (base ? shortExpansionName(it.name, base.name) : it.name);
    return h(
      "tr",
      { class: inBundle ? "inb" : "" },
      h(
        "td",
        h(
          "div",
          name,
          !label && yearText(it) ? h("span.muted", ` (${yearText(it)})`) : null,
          it.paid?.variant ? h("span.muted", { title: "Your variant" }, ` · ${it.paid.variant}`) : null,
          " ",
          base && !extra && !sameStatus(it, base) ? statusBadges(it, true) : null,
        ),
        h(
          "div.small.muted",
          label ? null : kindLabel(it, extra),
          !extra && it.type === "expansion" && tabOf().edit ? [" · ", linkLine(it)] : null,
          sub,
        ),
      ),
      h(
        "td.r",
        inBundle
          ? h(
              "button.link.small",
              {
                title: "Take it out of the bundle (it gets its own price)",
                onclick: () => (
                  (inBundle.items = inBundle.items.filter((m) => !(m.kind === kindOf(it) && m.id === it.id))),
                  persist(),
                  fill()
                ),
              },
              "out of the bundle",
            )
          : bundle
            ? h("span.small.muted", `in the bundle ${bundle.name}`)
            : priceCell(it),
      ),
      h("td", inBundle || bundle ? null : dateCell(it)),
      h("td", inBundle || bundle ? null : orderCell(it)),
      h(
        "td.r",
        extra && tabOf().edit
          ? h(
              "button.icon.danger",
              {
                title: "Remove",
                onclick: () => confirm(`Remove "${it.name}"?`) && (removeExtra(it), persist(), fill()),
              },
              "×",
            )
          : null,
      ),
    );
  }

  /** A bundle: one price and date for several items of a game; its members under it. */
  function bundleRows(b, g, kids) {
    const keyOf = (m) => `${m.kind}:${m.id}`;
    const cands = [
      { kind: "bgg", id: g.id, name: g.name },
      ...expansionsOf(db, g.id)
        .filter((e) => e.inCollection)
        .map((e) => ({ kind: "bgg", id: e.id, name: shortExpansionName(e.name, g.name) })),
      ...extrasOf(db, g.id).map((x) => ({ kind: "extra", id: x.id, name: x.name })),
    ];
    const members = b.items || [];
    const isIn = (c) => members.some((m) => m.kind === c.kind && m.id === c.id);
    const shown = new Set(kids.map((k) => `${kindOf(k)}:${k.id}`));
    return [
      h(
        "tr.bundle",
        { dataset: { bundle: b.id } },
        h(
          "td",
          h("div", h("strong", `Bundle: ${b.name}`), h("span.muted", ` · ${members.length} items`)),
          h(
            "div.small",
            select(
              [
                { value: "", label: "+ add to the bundle…" },
                ...cands.filter((c) => !isIn(c)).map((c) => ({ value: keyOf(c), label: c.name })),
              ],
              "",
              (v) => {
                if (!v) return;
                const [kind, id] = [v.slice(0, v.indexOf(":")), v.slice(v.indexOf(":") + 1)];
                (b.items = b.items || []).push({ kind, id });
                persist();
                fill();
              },
              { class: "addb" },
            ),
          ),
        ),
        h("td.r", priceCell(b)),
        h("td", dateCell(b)),
        h("td", orderCell(b)),
        h(
          "td.r",
          h(
            "button.icon.danger",
            {
              title: "Remove the bundle (its items stay, without a price)",
              onclick: () => confirm(`Remove the bundle "${b.name}"?`) && (delete db.bundles[b.id], persist(), fill()),
            },
            "×",
          ),
        ),
      ),
      // the game, and members not shown in this tab
      members
        .filter((m) => !shown.has(keyOf(m)) && !(m.kind === "bgg" && m.id === g.id))
        .map((m) =>
          h(
            "tr.inb",
            h(
              "td",
              cands.find((c) => c.kind === m.kind && c.id === m.id)?.name ||
                (m.kind === "bgg" ? db.items[m.id]?.name : db.extras[m.id]?.name) ||
                "?",
              h("div.small.muted", "not in this tab"),
            ),
            h(
              "td.r",
              h(
                "button.link.small",
                { onclick: () => ((b.items = b.items.filter((x) => x !== m)), persist(), fill()) },
                "out of the bundle",
              ),
            ),
            h("td"),
            h("td"),
            h("td"),
          ),
        ),
      members.some((m) => m.kind === "bgg" && m.id === g.id) ? itemRow(g, { label: "Base game", inBundle: b }) : null,
      kids
        .filter((k) => members.some((m) => m.kind === kindOf(k) && m.id === k.id))
        .map((k) => itemRow(k, { base: g, inBundle: b })),
    ];
  }

  /**
   * The Bought tab: the game (or the one item), its expansions and upgrades in this tab, its bundles, and the form for
   * your own entries. kids: the expansions and your own entries shown under the game.
   */
  function boughtTab(it, kids = [], { game = true } = {}) {
    const bundles = game && tabOf().edit ? page.bundlesOfGame(it) : [];
    const inABundle = (k) => bundles.some((b) => (b.items || []).some((m) => m.kind === kindOf(k) && m.id === k.id));
    return h(
      "div",
      h(
        "table.ptable",
        h("tr", h("th", "Item"), h("th.r", "Paid"), h("th", "Bought"), h("th", "Order"), h("th")),
        bundles.some((b) => (b.items || []).some((m) => m.kind === "bgg" && m.id === it.id))
          ? null
          : itemRow(it, { label: game ? "Base game" : null }),
        kids.filter((k) => !inABundle(k)).map((k) => itemRow(k, { base: game ? it : null })),
        bundles.map((b) => bundleRows(b, it, kids)),
      ),
      game && tabOf().edit ? addExtra(it) : null,
    );
  }

  /** Inline form: your own expansion, upgrade or bundle for a game (playmat, metal coins…), or a universal upgrade. */
  function addExtra(game) {
    const name = h("input", { placeholder: "Name, e.g. Metal coins or a promo not on BGG" });
    const kind = select(
      [
        { value: "upgrade", label: "Upgrade" },
        { value: "expansion", label: "Expansion" },
        { value: "bundle", label: "Bundle (one price for several)" },
      ],
      "upgrade",
      () => {},
      { style: { width: "auto" }, hidden: !game },
    );
    if (!game) name.placeholder = "Name, e.g. Sleeves 63.5×88 or a card holder";
    // its name in your other languages (optional; editable later in the Names tab)
    const locals = LANGS.filter((l) => l.id !== BASE).map((l) => ({
      l,
      input: h("input.lname", { placeholder: `${l.label} (optional)`, title: `Its name in ${l.label}` }),
    }));
    const add = () => {
      const n = name.value.trim();
      if (!n) return name.focus();
      const id = newId("x");
      const names = Object.fromEntries(locals.map(({ l, input }) => [l.id, input.value.trim()]).filter(([, v]) => v));
      if (game && kind.value === "bundle")
        db.bundles[id] = {
          id,
          baseId: game.id,
          name: n,
          items: [{ kind: "bgg", id: game.id }],
          ...(Object.keys(names).length ? { names } : {}),
        };
      else
        db.extras[id] = {
          id,
          baseId: game ? game.id : null,
          name: n,
          kind: game ? kind.value : "upgrade",
          ...(Object.keys(names).length ? { names } : {}),
        };
      persist();
      fill();
    };
    for (const el of [name, ...locals.map((x) => x.input)])
      el.addEventListener("keydown", (e) => e.key === "Enter" && add());
    return h(
      "div.addextra",
      name,
      ...locals.map((x) => h("span.lfield", h("span.badge.lang", x.l.short), x.input)),
      kind,
      h("button", { onclick: add }, game ? "Add" : "Add a universal upgrade"),
    );
  }

  /**
   * One name in one of your languages (Settings › Languages): yours or your BGG edition's; ✎ edits it, an empty
   * name goes back to BGG's / English. kind: where yours is kept – a game's in games.json (shared with its models
   * and plans), an expansion's on its BGG entry (myNames), your own entry's / bundle's on it (names).
   */
  function nameCell(it, l, { kind = "game", base = null } = {}) {
    const ownOf = () =>
      kind === "game"
        ? state.games[it.name]?.names?.[l.id]
        : kind === "expansion"
          ? it.myNames?.[l.id]
          : it.names?.[l.id];
    const setOwn = async (v) => {
      if (kind === "game") return setGameName(it.name, l.id, v);
      const key = kind === "expansion" ? "myNames" : "names";
      it[key] = { ...(it[key] || {}) };
      if (v) it[key][l.id] = v;
      else delete it[key][l.id];
      if (!Object.keys(it[key]).length) delete it[key];
      persist();
    };
    // an expansion shows its short name (without the game's)
    const short = (n) =>
      base && n ? shortExpansionName(n, state.games[base.name]?.names?.[l.id] || base.names?.[l.id] || base.name) : n;
    const box = h("span.gname-l");
    const draw = () => {
      const own = ownOf();
      const fromBgg = kind === "extra" ? "" : it.names?.[l.id];
      const shown = short(own || fromBgg || "");
      const edit = () => {
        const input = h("input", {
          value: shown,
          placeholder: `${short(it.name)} in ${l.label}`,
          title: kind === "extra" ? "Empty = the English name" : "Empty = BGG's edition name, or the English one",
        });
        const done = async () => {
          const v = input.value.trim();
          // the same as BGG's edition name: nothing of your own to keep
          await setOwn(v && v !== short(fromBgg) ? v : "");
          draw();
        };
        input.addEventListener("keydown", (e) =>
          e.key === "Enter" ? input.blur() : e.key === "Escape" ? ((input.value = shown), input.blur()) : null,
        );
        input.addEventListener("blur", done);
        clear(box, input);
        input.focus();
        input.select();
      };
      clear(
        box,
        shown
          ? h("span", { title: own ? "Your name for it" : "Your BGG edition's name" }, shown)
          : h("span.muted", "same as English"),
        own ? null : fromBgg ? h("span.muted", " (BGG)") : null,
        " ",
        h("button.link.small", { title: `Edit the ${l.label} name`, onclick: edit }, "✎"),
      );
    };
    draw();
    return box;
  }

  /** The Names tab: one row per item, one column per language (more expansions add rows, not columns). */
  function namesTab(it, kids = [], { game = true } = {}) {
    const langs = LANGS.filter((l) => l.id !== BASE);
    if (!langs.length)
      return h("p.small.muted", "Add a language in Settings › Languages to give games their names in it.");
    const kindOfName = (x) =>
      db.extras[x.id] === x || db.bundles?.[x.id] === x ? "extra" : x.type === "expansion" ? "expansion" : "game";
    const rows = [
      [it, game ? `${it.name} (base game)` : it.name, null],
      ...kids.map((k) => [k, k.name, game ? it : null]),
      ...(game && tabOf().edit ? page.bundlesOfGame(it).map((b) => [b, `Bundle: ${b.name}`, null]) : []),
    ];
    return h(
      "table.ptable.gnames",
      h(
        "tr",
        h("th", "English (BGG)"),
        langs.map((l) => h("th", l.label)),
      ),
      rows.map(([x, label, base]) =>
        h(
          "tr",
          h(
            "td",
            label,
            h("div.small.muted", db.bundles?.[x.id] === x ? "Bundle" : kindLabel(x, kindOfName(x) === "extra")),
          ),
          langs.map((l) => h("td", nameCell(x, l, { kind: kindOfName(x), base }))),
        ),
      ),
    );
  }

  return {
    removeExtra,
    statusText,
    sameStatus,
    kindLabel,
    itemRow,
    bundleRows,
    boughtTab,
    addExtra,
    nameCell,
    namesTab,
  };
}
