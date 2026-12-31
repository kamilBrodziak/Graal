// The order-capture panel (capture.html, an iframe inside a shop's page). It reads the order (../reader), lets you
// review every line – which of your games / expansions / upgrades it is, a new one, or skip – and saves the purchase
// into the config folder (direct-save.js), or queues it for the app (chrome.storage `purchase:<time>`).
//
//   bridge.js          messages to the page side (../page/shop.js)
//   catalog.js         your collection (`gamesIndex`) and what a line is in it (pure)
//   session.js         one review: its lines, the order's values, the totals check, the purchase (pure)
//   teach.js           suggestions from your corrections, practice pages (pure)
//   exclusions.js      what isn't the order on a site's pages (⊘ Exclude…)
//   profile-editor.js  teaching a site where its values are (../profiles.js)
// The review on screen is components (../components): <g-capture-panel> (teaching, "Why?", the receipt) and
// <g-capture-tools> in the header (the reader; ↻; ⋯: Why?, Exclude, the site profile, Reset); ../editor.js holds its state.
import { readOrder, rulesFor } from "../reader/index.js";
import { hostOf, readWithProfile, newProfile, excludedBy, profileTaught } from "../profiles.js";
import { send, tell, snapshot, wireFrame } from "./bridge.js";
import { Catalog } from "./catalog.js";
import { Session } from "./session.js";
import { editProfile } from "./profile-editor.js";
import { exclusions } from "./exclusions.js";
import { saveDirect, openConfigStore } from "./direct-save.js";
import { makeEditor } from "../editor.js";
import { load, setLanguage } from "../../../core/ui/component/component.js";
import { reactive, computed, markRaw, toRaw } from "../../../core/vendor/reactivity.js";
import {
  labelSuggestion,
  sectionSuggestions,
  excludeSuggestion,
  ruleChange,
  applyRuleChange,
  skippedHeadings,
  practicePage,
} from "./teach.js";
import { orderKey } from "../data.js";
import { busy } from "../../../core/async.js";

const params = new URLSearchParams(location.search);
let href = params.get("href") || "";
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
  // the default reader, with the shop's rules and yours (config folder rules/orders.json)
  let rules = userRules || null; // yours (rules/orders.json); teaching adds to it
  const host = hostOf(href);
  let profiles = shopProfiles || {};
  const profileOf = () => (profiles[host] && !profiles[host].deleted ? profiles[host] : null);
  const saveProfiles = async (p) => ((profiles = p), chrome.storage.local.set({ shopProfiles: p }));
  const readBase = (s) =>
    readOrder({ ...(s || {}), url: href }, { userRules: rules, dateOrder: index.dateOrder || "" });
  /** The page read without what this profile leaves out. -> { snap, base } */
  const readPage = async (prof) => {
    const s = await snapshot({ sym: rulesFor(href, rules).money.sym, exclude: excludedBy(prof) });
    return { snap: s, base: readBase(s) };
  };
  let { snap, base } = await readPage(profileOf());
  if (snap?.__error) {
    $main.replaceChildren(
      Object.assign(document.createElement("g-capture-panel"), { panel: reactive({ error: snap.__error }) }),
    );
    return;
  }
  const cat = new Catalog(index);
  // the shop in the header, next to the panel's name (the receipt then starts with the order's date)
  document.getElementById("shopname").textContent = host ? `· ${host}` : "";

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
    teach: { picked: new Map(), dismissed: new Set() },
    // ⊘ (exclusions.js), and ↻ while the page is read again
    exclusions: null,
    reading: false,
    hooks: null,
  });
  panel.sugs = computed(() => {
    const ed = panel.editor;
    if (!ed) return [];
    const t = panel.teach;
    // lines you skipped or removed yourself count (not ones it just couldn't match)
    const lines = ed.s.lines.map((l) => ({ section: l.section, keep: l.keep || !l.userSkipped }));
    const all = [...t.picked.values(), ...sectionSuggestions(lines, [...ed.s.removedSections], rulesFor(href, rules))];
    return [...new Map(all.map((x) => [x.id, x])).values()].filter((x) => !t.dismissed.has(x.id));
  });

  /**
   * An accepted suggestion: into your rules (the config folder now, or through the app). The review stays as you
   * made it – a suggestion comes from your own correction (a value you picked, lines you removed); only a section
   * marked "Not the order…" takes its lines out. Readings from now on (another layout) use the rule.
   */
  async function learn(sug, shopOnly) {
    await changeRules(ruleChange(sug, shopOnly ? host : ""));
    panel.teach.dismissed.add(sug.id);
    if (sug.kind === "section") panel.editor?.s.dropSection(sug.phrase);
  }
  /** A change of your rules: here, for the next capture, and in the config folder (now, or through the app). */
  async function changeRules(change) {
    rules = applyRuleChange(rules, change);
    await chrome.storage.local.set({ orderRules: rules });
    const opened = await openConfigStore().catch((e) => ({ store: null, why: e.message }));
    if (opened.store) await opened.store.file("rules/orders.json").update((f) => applyRuleChange(f, change));
    else await chrome.storage.local.set({ [`ruleChange:${Date.now()}`]: change });
    base = readBase(snap);
  }
  /** The page read again (↻, something left out or back in), and reviewed anew; lines you added stay. */
  const readAgain = () =>
    busy(panel, "reading", async () => {
      const page = await readPage(profileOf());
      if (page.snap?.__error) return (panel.editor.status = { kind: "error", text: page.snap.__error });
      ({ snap, base } = page);
      // a shop's page can go to another order without loading (its address is the page's now)
      if (snap.url && hostOf(snap.url) === host) href = snap.url;
      await showReview();
    });
  // the headings your rules skip here
  const headings = {
    headings: () => skippedHeadings(rules, host),
    forgetHeading: ({ phrase, everywhere }) =>
      changeRules({ forget: ruleChange({ kind: "section", phrase }, everywhere ? "" : host) }),
    addHeading: (text) => {
      const sug = excludeSuggestion(text);
      return sug && changeRules(ruleChange(sug, host));
    },
  };
  panel.exclusions = exclusions({
    ...headings,
    addHeading: async (text) => (await headings.addHeading(text), readAgain()),
    blocks: () => profileOf()?.exclude || [],
    setBlocks: async (exclude) => {
      const prof = { ...(profileOf() || newProfile(host)), exclude, updated: new Date().toISOString() };
      await saveProfiles({ ...profiles, [host]: prof });
      await readAgain();
    },
  });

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
    if (!profileTaught(prof) || panel.mode === "default") return { order: base, info: null };
    const tries = panel.mode === "auto" ? prof.layouts.map((_, k) => k) : [Number(panel.mode)];
    for (const k of tries) {
      const layout = prof.layouts[k];
      if (!layout) continue;
      const r = readWithProfile(
        await send("applyLayout", { ...layout, exclude: excludedBy(prof) }),
        layout,
        snap,
        base,
      );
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
        read: readPage,
        ...headings,
        $main,
        profileOf,
        saveProfile: (prof) => saveProfiles({ ...profiles, [host]: prof }),
        deleteProfile: () =>
          saveProfiles({ ...profiles, [host]: { host, deleted: true, updated: new Date().toISOString() } }),
        onDone: async () => {
          panel.mode = "auto";
          ({ snap, base } = await readPage(profileOf()));
          panel.exclusions.hooks.refresh();
          await showReview();
        },
      },
      startAt,
    );
  };

  panel.hooks = markRaw({
    setMode: (v) => ((panel.mode = v), showReview()),
    refresh: readAgain,
    exclude: () => panel.exclusions.hooks.pick(),
    editProfile: () => openEditor(panel.layoutIndex ?? 0),
    // the panel's size and place back to the default (page/shop.js)
    resetRect: () => tell("resetRect"),
    learn,
    dismiss: (id) => panel.teach.dismissed.add(id),
  });

  /** The order's link: its own address when the page's isn't one (BackerKit), unless it's saved with the page's. */
  const linkOf = () => {
    const saved = (index.bought || []).some((b) => orderKey(b.url) === orderKey(href));
    return snap.orderUrl && !saved ? snap.orderUrl : href;
  };

  /** The review of one reading: a Session in the order editor (../editor.js), saved straight or queued. */
  function review(order, info) {
    const prof = profileTaught(profileOf()) ? profileOf() : null;
    const s = new Session({ cat, order, href: linkOf() });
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
    savePractice(practicePage(snap, href, s), direct.ok).catch((e) => console.warn("Graal: practice page", e));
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
