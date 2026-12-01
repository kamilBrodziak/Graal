// New / edit model screen: form on the left, live preview on the right.
//
//   editor/view.js      the open tabs, kept while the app is open; preview tabs
//   editor/basics.js    title, game, expansions / upgrades, links, summary
//   editor/files.js     the model's folder, its files, what's on each site, photos
//   editor/stats.js     print stats and variables
//   editor/sections.js  description sections (text, lists, plans, expansions…), template translations
//   editor/features.js  features and updates
//   editor/tags.js      tags and notes
//   editor/helpers.js   copying, publishing, photo thumbnails
import { h, clear, toast, debounce, langSwitch, confirmModal } from "../../core/ui/dom.js";
import { tabbed, settingSearch, revealKey, keyEls } from "../../core/ui/tabs.js";
import {
  state,
  saveModel,
  templateFor,
  latestTemplate,
  ctxFor,
  siteLang,
  trashModel,
  newModelId,
} from "../../app/state.js";
import {
  emptyModel,
  renderDescription,
  renderBBCode,
  titleFor,
  untranslated,
  itemDefault,
  lintModel,
  upgradeModel,
  enabledExpansions,
  showsOn,
} from "./template.js";
import { bbcodeToHtml } from "../../core/bbcode.js";
import { BASE, LANGS, langLabel, tr } from "../../core/lang.js";
import { autoTitle } from "../../core/text.js";
import { SITES } from "../publish/sites.js";
import { modeFor } from "../publish/job.js";
import { ui, PREVIEWS, pvSiteOf } from "./editor/view.js";
import { escapeText, copyDescription, publish } from "./editor/helpers.js";
import { basicsPart } from "./editor/basics.js";
import { filesPart } from "./editor/files.js";
import { statsPart } from "./editor/stats.js";
import { sectionsPart } from "./editor/sections.js";
import { featuresPart } from "./editor/features.js";
import { tagsPart } from "./editor/tags.js";
import { newId } from "../../core/id.js";

export function newModel($view) {
  const t = latestTemplate();
  const m = emptyModel(newId("new-"), t);
  m.sections.closing = {};
  m.customTitle = false;
  // "+ model" on the Games page
  const g = state.pendingGame && state.bgg.items[state.pendingGame];
  delete state.pendingGame;
  if (g) {
    m.game = g.name;
    m.bggId = g.id;
  }
  open($view, m, true);
}

export async function renderEditor($view, id) {
  const found = state.models.find((m) => m.id === id);
  if (!found) {
    clear($view, h("div.warnbox", `Model "${id}" not found. `, h("a", { href: "#/" }, "Back to models")));
    return;
  }
  open($view, structuredClone(found), false);
}

/** Duplicate as a starting point for a new model (e.g. a Big Box edition). */
function duplicate($view, m) {
  const c = structuredClone(m);
  c.id = newId("new-");
  c.title = `${m.title} (copy)`;
  c.published = { printables: null, makerworld: null };
  c.createdAt = c.updatedAt = new Date().toISOString();
  c.updates = [];
  history.replaceState(null, "", "#/model/new");
  open($view, c, true);
}

function open($view, model, isNew) {
  /** the editor's shared state: what changes while it's open (lang, dirty…) and what its parts use */
  const page = {};
  const template = () => templateFor(model.templateVersion);
  // the language the form edits and the preview shows: the preview tab's site language, unless switched by hand
  page.lang = siteLang(pvSiteOf(ui.pvSite));
  const translating = () => page.lang !== BASE;
  const ctx = (l = page.lang) => ctxFor(model, l);
  const $status = document.getElementById("status");
  page.dirty = false;

  // bookkeeping (links, dates): saved without counting as an edit
  const persistQuiet = debounce(async () => {
    if (model.id.startsWith("new-")) return persist();
    try {
      await saveModel(model, { touch: false });
    } catch (e) {
      toast(`Couldn't save: ${e.message}`, "error");
    }
  }, 300);
  const persist = debounce(async () => {
    if (model.id.startsWith("new-")) {
      if (!model.title.trim()) {
        $status.textContent = "Enter a title to save";
        return;
      }
      model.id = await newModelId(model.title);
      history.replaceState(null, "", `#/model/${encodeURIComponent(model.id)}`);
    }
    try {
      await saveModel(model);
      page.dirty = false;
      $status.textContent = `Saved ${new Date().toLocaleTimeString()}`;
    } catch (e) {
      $status.textContent = "";
      toast(`Couldn't save: ${e.message}`, "error");
    }
  }, 700);

  // title: generated from the game + expansions unless the model has its own. Models from before this
  // option (no customTitle field) that already have a title keep it.
  const titleIsCustom = () => model.customTitle ?? !!(model.title || "").trim();
  const generatedTitle = () =>
    autoTitle(
      model.game,
      { count: enabledExpansions(model, ctx()).length, allIn: !!model.allIn },
      template().titlePattern || state.settings.titlePattern,
    );
  page.syncTitle = () => {}; // set by the Basics card
  page.gameFocused = false;

  const changed = () => {
    page.syncTitle();
    page.dirty = true;
    $status.textContent = "Unsaved changes…";
    persist();
    refreshPreview();
  };
  window.__beforeLeave = () => !page.dirty || confirm("Changes are still being saved. Leave anyway?");

  /* ---------- preview ---------- */
  const $pv = h("div.pv.printables");
  const $warn = h("div");
  const $issues = h("div"); // what Publish found missing (stays until fixed or the next check)
  page.issues = null; // { site, list } from the last Publish click
  const refreshPreview = debounce(() => {
    const site = pvSiteOf(ui.pvSite);
    const opts = { lang: page.lang, site };
    const title = titleFor(model, template(), ctx(), opts);
    if (ui.pvSite === "html") {
      $pv.className = "pv";
      clear($pv, h("pre", renderDescription(model, template(), ctx(), opts)));
    } else if (ui.pvSite === "bbcode") {
      $pv.className = "pv";
      clear($pv, h("pre", `${title}\n\n${renderBBCode(model, template(), ctx(), opts)}`));
    } else if (ui.pvSite === "forum") {
      $pv.className = "pv forum";
      $pv.innerHTML = `<p class="pv-title">${escapeText(title)}</p><div class="bb">${bbcodeToHtml(renderBBCode(model, template(), ctx(), opts))}</div>`;
    } else {
      const summary = tr(model, "summary", page.lang);
      $pv.className = `pv ${ui.pvSite}`;
      $pv.innerHTML = `<p class="pv-title">${escapeText(title)}</p>${ui.pvSite === "printables" && summary ? `<p class="pv-sum">${escapeText(summary)}</p>` : ""}${renderDescription(model, template(), ctx(), opts)}`;
    }
    const w = lintModel(model, template(), ctx());
    const todo = untranslated(model, template(), ctx(), opts);
    markUntranslated(todo);
    clear(
      $warn,
      w.length
        ? h(
            "div.warnbox",
            h("strong", "Check:"),
            h(
              "ul",
              w.map((x) => h("li", x)),
            ),
          )
        : null,
      todo.length
        ? h(
            "details.warnbox.soft",
            h(
              "summary",
              `${todo.length} ${todo.length === 1 ? "text isn't" : "texts aren't"} in ${langLabel(page.lang)} yet – shown in English`,
            ),
            issueList(todo),
          )
        : null,
    );
    if (page.issues) showIssues(page.issues.site, true);
  }, 120);

  // the language switch, and the preview tabs (a tab switches to its site's language)
  const langSw = langSwitch(LANGS, page.lang, (l) => setLang(l));
  function setLang(l) {
    if (l === page.lang) return;
    page.lang = l;
    langSw.set(l);
    rerender();
  }
  const tabs = h("div.tabs");
  const tabBtn = (id, label) =>
    h(
      "button",
      {
        class: ui.pvSite === id ? "on" : "",
        dataset: { t: id },
        title: `In ${langLabel(siteLang(pvSiteOf(id)))} (Settings › Languages)`,
        onclick: () => showPreview(id),
      },
      label,
    );
  /** Open a preview tab: its site's language, and (translating) the form for what that site gets. */
  function showPreview(id) {
    const same = id === ui.pvSite;
    ui.pvSite = id;
    tabs.querySelectorAll("button[data-t]").forEach((b) => b.classList.toggle("on", b.dataset.t === id));
    if (siteLang(pvSiteOf(id)) !== page.lang) setLang(siteLang(pvSiteOf(id)));
    else if (translating() && !same) rerender();
    else refreshPreview();
  }
  tabs.append(
    ...PREVIEWS.map((p) => tabBtn(p.id, p.label)),
    h("span.grow"),
    h(
      "button",
      {
        title: "Copy what this preview shows",
        onclick: () => copyDescription(model, template(), ctx(), { lang: page.lang, site: pvSiteOf(ui.pvSite) }),
      },
      "Copy",
    ),
  );

  /* ---------- untranslated texts and publish checks ---------- */
  function markUntranslated(todo) {
    form.querySelectorAll(".untr").forEach((el) => el.classList.remove("untr"));
    for (const it of todo) keyEls(form, it.key).forEach((el) => el.classList.add("untr"));
  }
  // jump to the field of a key: here, or on the template / plans page
  function goTo(it) {
    if (revealKey(form, page.formTabs, it.key)) return;
    if (it.scope === "plan") {
      state.focusKey = it.key;
      location.hash = "#/plans";
    } else if (it.scope === "template") {
      state.templateFocus = { key: it.key, lang: page.lang };
      location.hash = "#/template";
    }
  }
  function issueList(list) {
    return h(
      "ul.issues",
      list.map((it) =>
        h(
          "li",
          h("button.link", { onclick: () => goTo(it) }, it.label),
          it.scope === "template" && !keyEls(form, it.key).length ? h("span.small.muted", " – in the template") : null,
          it.scope === "plan" ? h("span.small.muted", " – on the Plans page") : null,
        ),
      ),
    );
  }
  /** Everything a publish to this site needs. Each: { key, scope, label }. */
  function checkFor(site) {
    const t = template();
    const list = [];
    if (!(model.game || "").trim()) list.push({ key: "game", scope: "model", label: "Game is empty" });
    if (!titleFor(model, t, ctx(), { lang: page.lang, site }).trim())
      list.push({ key: "title", scope: "model", label: "Title is empty" });
    if (site !== "forum" && !model.files.folder)
      list.push({ key: "folder", scope: "model", label: "No model folder (files and photos to upload)" });
    if (
      site === "forum" &&
      t.sections.some((s) => s.kind === "links" && showsOn(s, "forum") && !model.sections?.[s.id]?.off) &&
      !model.published?.printables?.url &&
      !model.published?.makerworld?.url
    )
      list.push({
        key: "links",
        scope: "model",
        label: "No Printables or MakerWorld link – the post links to them (Basics)",
      });
    return [...list, ...untranslated(model, t, ctx(), { lang: page.lang, site })];
  }
  function showIssues(site, quiet = false) {
    const list = checkFor(site);
    form.querySelectorAll(".invalid").forEach((el) => el.classList.remove("invalid"));
    if (!list.length) {
      page.issues = null;
      clear($issues);
      return list;
    }
    page.issues = { site, list };
    for (const it of list) keyEls(form, it.key).forEach((el) => el.classList.add("invalid"));
    clear(
      $issues,
      h(
        "div.warnbox.error",
        h(
          "div.row",
          h("strong.grow", `Before publishing to ${SITES[site].name} (${langLabel(page.lang)}): ${list.length} to fix`),
          h(
            "button.icon",
            {
              title: "Hide",
              onclick: () => (
                (page.issues = null),
                clear($issues),
                form.querySelectorAll(".invalid").forEach((el) => el.classList.remove("invalid"))
              ),
            },
            "×",
          ),
        ),
        issueList(list),
      ),
    );
    if (!quiet) goTo(list[0]);
    return list;
  }

  /* ---------- form ---------- */
  const form = h("div");
  page.varRefreshers = [];
  const refreshVars = debounce(() => page.varRefreshers.forEach((f) => f()), 300);
  const statChanged = () => (changed(), refreshVars());
  const tabRow = h("div.tabrow");
  page.formTabs = null;
  const find = settingSearch(form, () => page.formTabs);
  const rerender = () => {
    page.varRefreshers = [];
    const { notice, groups } = buildForm();
    page.formTabs = tabbed(groups, ui.editorTab, (id) => (ui.editorTab = id));
    const langNotice = translating()
      ? h(
          "div.langbar",
          h("strong", `Editing the ${langLabel(page.lang)} texts.`),
          " Empty fields use the English text (grey), marked in yellow. Template texts are translated once for every model (in the template). Numbers, files, tags and switches are shared by all languages.",
        )
      : null;
    clear(form, notice, langNotice, page.formTabs.body);
    clear(tabRow, page.formTabs.bar, h("span.grow"), find);
    refreshPreview();
  };

  // the cards of the form are parts (editor/*.js); they get the editor's shared state and functions in `page`
  Object.assign(page, {
    $view,
    model,
    isNew,
    template,
    translating,
    ctx,
    persistQuiet,
    persist,
    titleIsCustom,
    generatedTitle,
    changed,
    refreshPreview,
    langSw,
    setLang,
    tabs,
    tabBtn,
    showPreview,
    markUntranslated,
    goTo,
    issueList,
    checkFor,
    showIssues,
    form,
    refreshVars,
    statChanged,
    tabRow,
    find,
    rerender,
  });
  for (const part of [basicsPart, filesPart, statsPart, sectionsPart, featuresPart, tagsPart])
    Object.assign(page, part(page));
  const { basicsCard, filesCard, notesCard, photosCard, sectionCard, siteFilesCard, statsCard, tagsCard } = page;
  function buildForm() {
    const t = template();
    let notice = null;
    const latest = latestTemplate();
    if (model.templateVersion !== latest.version) {
      notice = h(
        "div.warnbox",
        `This model uses template v${model.templateVersion}; the latest is v${latest.version}. `,
        h(
          "button",
          {
            onclick: () => {
              Object.assign(model, upgradeModel(model, latest, template(), ctx()));
              changed();
              rerender();
              toast(`Upgraded to template v${latest.version}`);
            },
          },
          "Upgrade",
        ),
      );
    }
    return {
      notice,
      groups: [
        { id: "basics", label: "Basics", cards: [basicsCard()] },
        { id: "files", label: "Files & photos", cards: [filesCard(), photosCard(), siteFilesCard()] },
        { id: "numbers", label: "Numbers", cards: [statsCard(t)] },
        { id: "description", label: "Description", cards: t.sections.map((sec) => sectionCard(sec, t)), jump: true },
        { id: "tags", label: "Tags & notes", cards: [tagsCard(), notesCard()] },
      ],
    };
  }

  /* basics */
  /* ---------- top bar & layout ---------- */
  // Publish switches to the site's language, checks what's missing (outlined, listed on the right) and only
  // then prepares the upload.
  const publishBtn = (site) =>
    h(
      "button",
      {
        title: `In ${langLabel(siteLang(site))} (Settings › Languages)`,
        onclick: async () => {
          const want = siteLang(site);
          if (pvSiteOf(ui.pvSite) !== site) showPreview(site);
          else if (page.lang !== want) setLang(want);
          const list = showIssues(site);
          if (list.length)
            return toast(
              `Not ready for ${SITES[site].name} yet: ${list.length} ${list.length === 1 ? "thing" : "things"} to fix – see the list on the right`,
              "error",
            );
          try {
            await publish(state, site, model, want);
          } catch (e) {
            toast(`Couldn't prepare the upload: ${e.message}`, "error");
          }
        },
      },
      `${modeFor(site, model) === "update" ? "Update on" : "Publish to"} ${SITES[site].name}`,
    );

  const bar = h(
    "div.ebar",
    h("h1", isNew ? "New model" : model.title || "Model"),
    h("button", { onclick: () => (location.hash = "#/") }, "← Models"),
    !model.id.startsWith("new-") &&
      h("button", { onclick: () => duplicate(document.getElementById("view"), model) }, "Duplicate"),
    !model.id.startsWith("new-") &&
      h(
        "button.danger",
        {
          onclick: async () => {
            if (
              !(await confirmModal(
                `Move "${model.title}" to the trash folder? (You can restore it by moving its file back from trash/ to models/.)`,
                { title: "Move to trash?", ok: "Move to trash" },
              ))
            )
              return;
            persist.cancel();
            persistQuiet.cancel();
            await trashModel(model.id);
            page.dirty = false;
            location.hash = "#/";
          },
        },
        "Delete",
      ),
    publishBtn("printables"),
    publishBtn("makerworld"),
    publishBtn("forum"),
    h("span.langpick", h("span.small.muted", "Texts in"), langSw),
    tabRow,
  );

  clear($view, bar, h("div.editor", form, h("div.side", tabs, $issues, $warn, h("div.preview", $pv))));
  rerender();
  Object.assign(page, { buildForm, publishBtn, bar });
}

export { itemDefault, enabledExpansions };
