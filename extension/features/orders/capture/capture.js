// The order-capture panel (capture.html, an iframe inside a shop's page). It reads the order (../reader), lets you
// review every line – which of your games / expansions / upgrades it is, a new one, or skip – and saves the purchase
// into the config folder (direct-save.js), or queues it for the app (chrome.storage `purchase:<time>`).
//
//   bridge.js          messages to the page side (../page/shop.js)
//   catalog.js         your collection (`gamesIndex`) and what a line is in it (pure)
//   session.js         one review: its lines, the order's values, the totals check, the purchase (pure)
//   teach.js           suggestions from your corrections, practice pages (pure)
//   profile-editor.js  teaching a site where its values are (../profiles.js)
// The review on screen is components (../components): <g-capture-panel> (teaching, "Why?", the receipt) and
// <g-capture-tools> in the header (the reader; ⋯: Why?, Exclude, the site profile, Reset); ../editor.js holds its state.
import { readOrder, rulesFor } from "../reader/index.js";
import { hostOf, readWithProfile } from "../profiles.js";
import { send, tell, snapshot, wireFrame } from "./bridge.js";
import { Catalog } from "./catalog.js";
import { Session } from "./session.js";
import { editProfile } from "./profile-editor.js";
import { saveDirect, openConfigStore } from "./direct-save.js";
import { makeEditor } from "../editor.js";
import { load, setLanguage } from "../../../core/ui/component/component.js";
import { reactive, computed, markRaw, toRaw } from "../../../core/vendor/reactivity.js";
import {
  labelSuggestion,
  sectionSuggestions,
  excludeSuggestion,
  ruleChange,
  addToRules,
  practicePage,
} from "./teach.js";
import { busy } from "../../../core/async.js";

const params = new URLSearchParams(location.search);
const href = params.get("href") || "";
const $main = document.getElementById("main");
const $tools = document.getElementById("tools");
wireFrame();

async function main() {
  const {
    gamesIndex: index,
    orderRules: userRules,
    shopProfiles,
  } = await chrome.storage.local.get(["gamesIndex", "orderRules", "shopProfiles"]);
  setLanguage(index?.uiLanguage || "en");
  await Promise.all([
    load(new URL("../components/capturePanel/capturePanel.js", import.meta.url)),
    load(new URL("../components/captureTools/captureTools.js", import.meta.url)),
  ]);
  if (!index?.items?.length) {
    $main.replaceChildren(
      Object.assign(document.createElement("g-capture-panel"), { panel: reactive({ noIndex: true }) }),
    );
    return;
  }
  const snap = await snapshot({ sym: rulesFor(href, userRules).money.sym });
  if (snap?.__error) {
    $main.replaceChildren(
      Object.assign(document.createElement("g-capture-panel"), { panel: reactive({ error: snap.__error }) }),
    );
    return;
  }
  // the default reader, with the shop's rules and yours (config folder rules/orders.json)
  let rules = userRules || null; // yours (rules/orders.json); teaching adds to it
  let base = readOrder({ ...(snap || {}), url: href }, { userRules: rules });
  const cat = new Catalog(index);
  const host = hostOf(href);
  // the shop in the header, next to the panel's name (the receipt then starts with the order's date)
  document.getElementById("shopname").textContent = host ? `· ${host}` : "";
  let profiles = shopProfiles || {};
  const profileOf = () => (profiles[host] && !profiles[host].deleted ? profiles[host] : null);
  const saveProfiles = async (p) => ((profiles = p), chrome.storage.local.set({ shopProfiles: p }));

  // what the components show around the receipt: the reader, its teaching, "Why?" (reactive: they re-render)
  const panel = reactive({
    host,
    editor: null,
    // auto: the site's profile (its layouts in order), else the default reader; or one of them only
    mode: "auto",
    profile: null,
    used: null,
    layout: "",
    nothing: false,
    site: base.site || "",
    why: false,
    trace: null,
    // teaching (teach.js): suggestions from your corrections, kept while the panel is open
    teach: { picked: new Map(), excluded: new Map(), dismissed: new Set() },
    hooks: null,
  });
  panel.sugs = computed(() => {
    const ed = panel.editor;
    if (!ed) return [];
    const t = panel.teach;
    // lines you skipped or removed yourself count (not ones it just couldn't match)
    const lines = ed.s.lines.map((l) => ({ section: l.section, keep: l.keep || !l.userSkipped }));
    const all = [
      ...t.picked.values(),
      ...t.excluded.values(),
      ...sectionSuggestions(lines, [...ed.s.removedSections], rulesFor(href, rules)),
    ];
    return [...new Map(all.map((x) => [x.id, x])).values()].filter((x) => !t.dismissed.has(x.id));
  });

  /**
   * An accepted suggestion: into your rules (the config folder now, or through the app). The review stays as you
   * made it – a suggestion comes from your own correction (a value you picked, lines you removed); only a section
   * marked "Not the order…" takes its lines out. Readings from now on (another layout) use the rule.
   */
  async function learn(sug, shopOnly) {
    const change = ruleChange(sug, shopOnly ? host : "");
    rules = addToRules(rules, change);
    await chrome.storage.local.set({ orderRules: rules });
    const opened = await openConfigStore().catch((e) => ({ store: null, why: e.message }));
    if (opened.store) await opened.store.file("rules/orders.json").update((f) => addToRules(f, change));
    else await chrome.storage.local.set({ [`ruleChange:${Date.now()}`]: change });
    panel.teach.dismissed.add(sug.id);
    base = readOrder({ ...(snap || {}), url: href }, { userRules: rules });
    if (sug.kind === "section") panel.editor?.s.dropSection(sug.phrase);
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
    if (!prof || panel.mode === "default") return { order: base, info: null };
    const tries = panel.mode === "auto" ? prof.layouts.map((_, k) => k) : [Number(panel.mode)];
    for (const k of tries) {
      const layout = prof.layouts[k];
      if (!layout) continue;
      const r = readWithProfile(await send("applyLayout", layout), layout, snap, base);
      if (r.found) return { order: r.order, info: { i: k, used: r.used } };
    }
    return { order: base, info: null };
  }
  async function showReview() {
    const { order, info } = await readNow();
    review(order, info);
  }
  const openEditor = (startAt) => {
    $tools.hidden = true;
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
        onDone: () => ((panel.mode = "auto"), showReview()),
      },
      startAt,
    );
  };

  panel.hooks = markRaw({
    setMode: (v) => ((panel.mode = v), showReview()),
    exclude: async () => {
      const sug = excludeSuggestion((await send("pick")) || "");
      if (sug) panel.teach.excluded.set(sug.id, sug);
    },
    editProfile: () => openEditor(panel.layoutIndex ?? 0),
    // the panel's size and place back to the default (page/shop.js)
    resetRect: () => tell("resetRect"),
    learn,
    dismiss: (id) => panel.teach.dismissed.add(id),
  });

  /** The review of one reading: a Session in the order editor (../editor.js), saved straight or queued. */
  function review(order, info) {
    const prof = profileOf();
    const s = new Session({ cat, order, href });
    // the lines you added stay when the page is read again (a rule taught, another layout)
    if (panel.editor) s.keepAdded(toRaw(panel.editor.s));
    const ed = makeEditor({
      session: s,
      where: "shop",
      shop: host,
      hooks: {
        pick: () => send("pick"),
        // a value picked on the page: its label may be one the rules don't know
        picked: (field, text) => {
          const sug = labelSuggestion(field, text, snap.lines || [], rulesFor(href, rules));
          if (sug) panel.teach.picked.set(sug.id, sug);
        },
        addLine: () => ed.s.addLine(),
        save: () => save(ed),
      },
    });
    Object.assign(panel, {
      editor: ed,
      profile: prof ? { name: prof.name, layouts: prof.layouts.map((x) => x.name) } : null,
      used: info?.used || null,
      layout: info && prof ? prof.layouts[info.i].name : "",
      layoutIndex: info?.i ?? 0,
      nothing: !info && !!prof && panel.mode !== "default",
      site: base.site || "",
      trace: order.trace || base.trace,
    });
    $tools.hidden = false;
    if (!$tools.firstChild) $tools.append(Object.assign(document.createElement("g-capture-tools"), { panel }));
    const body = $main.querySelector("g-capture-panel");
    if (body) body.panel = panel;
    else $main.replaceChildren(Object.assign(document.createElement("g-capture-panel"), { panel }));
  }

  async function save(ed) {
    const s = toRaw(ed.s);
    const r = s.purchase();
    if (r.error) {
      ed.status = { kind: "error", text: r.error };
      ed.open.add(s.lines[r.line]);
      return;
    }
    ed.status = { kind: "saving" };
    const direct = await busy(ed, "busy", async () => {
      // straight into the config folder; else queued for the app (direct-save.js says why)
      const d = await saveDirect(r.record, index).catch((e) => ({ ok: false, why: e.message }));
      if (d.ok) ed.status = { kind: "saved", n: d.applied, m: r.record.lines.length };
      else {
        await chrome.storage.local.set({ [`purchase:${Date.now()}`]: r.record });
        ed.status = { kind: "queued", n: r.record.lines.length, why: d.why };
      }
      return d;
    });
    ed.saved = true;
    // a practice page for the reader's tests (training/ in the config folder; no personal details)
    savePractice(practicePage(snap, href, s), direct.ok).catch((e) => console.warn("MyGrail: practice page", e));
  }

  // Ctrl+Enter saves
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && panel.editor && !panel.editor.saved) {
      e.preventDefault();
      save(panel.editor);
    }
  });

  await showReview();
}

// a failure anywhere above: said in the panel (failed: "Couldn't read the order: …")
main().catch(async (e) => {
  console.error(e);
  await load(new URL("../components/capturePanel/capturePanel.js", import.meta.url));
  $main.replaceChildren(
    Object.assign(document.createElement("g-capture-panel"), { panel: reactive({ failed: e.message }) }),
  );
});
