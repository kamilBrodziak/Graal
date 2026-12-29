// Reading a game's Card Sets page on BGG (features/games/cards: started by you from the Games page). Injected into the
// reader's tab with its panel: ticks the game's add-ons (its expansions and promos), opens Detailed Overview and reads
// what it lists. Only what the page shows is read; it clicks only the card sets' own buttons and boxes (press), never a
// link and never anything that sends something to BGG. A classic script (no imports), after core/page/panel-frame.js.
(() => {
  // BGG changes the address as the add-ons are ticked, which puts this script in again: one panel per page
  if (globalThis.__mgCards?.alive()) return;

  const VISUALIZER = ".sleeve-visualizer";
  const EMPTY = ".sleeve-empty-state";
  const DRAWER = ".input-list-modal-body";
  const TABLE = ".card-detail-table";

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  /** What `find` finds, once it does; null after `ms`. */
  async function until(find, ms = 10000) {
    for (const end = Date.now() + ms; ; await wait(200)) {
      const x = find();
      if (x || Date.now() > end) return x || null;
    }
  }
  const $ = (sel, root = document) => root.querySelector(sel);
  const text = (el) => (el?.textContent || "").replace(/\s+/g, " ").trim();
  const button = (root, words) => [...(root?.querySelectorAll("button") || [])].find((b) => words.test(text(b)));

  /** The only click: a button or a tick box of the card sets, or of the drawers they open. */
  function press(el) {
    const ours =
      el?.closest(`${VISUALIZER}, ${EMPTY}`) || el?.closest(".modal-content")?.querySelector(`${DRAWER}, ${TABLE}`);
    if (!ours || !el.matches("button, input[type=checkbox]")) throw new Error("not a card sets button");
    el.click();
  }

  /** The drawer's add-ons: they come in about half a second after it opens (checked 2026-12-29), so until they stay the same. */
  async function addOnBoxes(drawer) {
    const boxes = () => [...drawer.querySelectorAll("input[type=checkbox]")];
    await until(() => boxes().length, 5000);
    for (let n = -1; n !== boxes().length; await wait(600)) n = boxes().length;
    return boxes();
  }

  /** A drawer left open (by you, or by a reading that stopped) is closed first. */
  async function closeDrawers() {
    for (const m of document.querySelectorAll(".modal-content"))
      if ($(`${DRAWER}, ${TABLE}`, m)) press($("button.close", m) || button(m, /^(close|cancel)$/i));
    await until(() => !$(`${DRAWER}, ${TABLE}`), 3000);
  }

  /** Ticks every add-on in the Card Sets drawer. -> { set: the card set picked, addOns: how many are ticked } */
  async function tickAddOns() {
    const open = $(`${VISUALIZER}__btn-container button`) || button($(EMPTY), /add-on/i);
    if (!open) return { set: "", addOns: 0 };
    press(open);
    const drawer = (await until(() => $(DRAWER)))?.closest(".modal-content");
    if (!drawer) throw new Error("the card sets didn't open");
    const picked = $("input[type=radio]:checked", drawer);
    const set = text(picked?.closest(".input-list__item"));
    const boxes = await addOnBoxes(drawer);
    const left = boxes.filter((b) => !b.checked);
    for (const b of left) press(b);
    await wait(300);
    const done = left.length ? button(drawer, /^update$/i) : button(drawer, /^cancel$/i);
    press(done || $("button.close", drawer));
    await until(() => !$(DRAWER));
    return { set, addOns: boxes.length };
  }

  /** A cell's name without its note, the note, and the BGG id its link has. */
  function cell(td) {
    const noteEl = $(".card-detail-table__note", td);
    const note = text(noteEl).replace(/^notes?:\s*/i, "");
    const copy = td.cloneNode(true);
    $(".card-detail-table__note", copy)?.remove();
    const id = /\/boardgame[a-z]*\/(\d+)/.exec($("a[href]", td)?.getAttribute("href") || "")?.[1];
    return { name: text(copy), ...(note ? { note } : {}), ...(id ? { id } : {}) };
  }

  /** Detailed Overview's two lists: the items, and per card size how many cards each has. */
  function overview(body) {
    const items = [];
    const totals = [];
    for (const t of body.querySelectorAll(TABLE)) {
      const th = $("thead th", t);
      const size = [...(th?.childNodes || [])]
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent)
        .join(" ")
        .trim();
      const rows = [...t.querySelectorAll("tbody tr")].map((tr) => [...tr.children]);
      if (/^\d+([.,]\d+)?\s*[x×]\s*\d/.test(size))
        totals.push({
          size,
          name: text($(".card-name", th)),
          rows: rows
            .filter((c) => c.length > 1)
            .map((c) => ({ count: Number(text(c[0]).replace(/\D/g, "")), ...cell(c[1]) })),
        });
      else items.push(...rows.filter((c) => c.length).map((c) => cell(c[0])));
    }
    return { items, totals };
  }

  /** -> { state: "cards" | "none" (BGG has none) | "notShown" (a bot check, a slow page), set, items, totals } */
  async function read() {
    const nothing = { set: "", items: [], totals: [] };
    const shown = await until(() => $(VISUALIZER) || $(EMPTY), 20000);
    if (!shown) return { state: "notShown", ...nothing };
    await closeDrawers();
    const { set, addOns } = await tickAddOns();
    // the page works the add-ons in for a moment: read again until they're all there, with the game itself (it has a
    // card set); the last reading when the page lists fewer
    const all = addOns + (set ? 1 : 0);
    let last = null;
    for (let i = 0; i < 8; i++) {
      const open = await until(() => $(`${VISUALIZER}__overview-btn`), 2000);
      if (!open) {
        if (!addOns) break;
        continue;
      }
      press(open);
      const body = (await until(() => $(TABLE)))?.closest(".modal-content");
      if (!body) continue;
      const r = overview(body);
      press($("button.close", body) || button(body, /^close$/i));
      await until(() => !$(TABLE), 3000);
      if (r.totals.length) last = { state: "cards", set, ...r };
      if (last && r.items.length >= all) return last;
      await wait(1000);
    }
    if (last) return last;
    if (addOns || shown.matches(VISUALIZER)) throw new Error("the page's card list didn't come up");
    return { state: "none", ...nothing };
  }

  const COMMANDS = { read };
  const panel = globalThis.__mgPanelFrame({
    src: "features/games/cards/cards.html",
    mark: "mgTeach",
    name: "cards",
    rectKey: "cardsPanelRect",
    onCommand: (cmd, a) => (COMMANDS[cmd] ? COMMANDS[cmd](a) : null),
    onClose: () => chrome.runtime.sendMessage({ type: "cardsClosed" }).catch(() => {}),
  });
  globalThis.__mgCards = { alive: () => !!panel.frame()?.isConnected && !!chrome.runtime?.id };
})();
