// Edit the description template. Saving creates a new version when models already use the current one
// (a change to translations only is saved in place). The language switch edits the translations.
//   template-editor/sections.js  the section cards · template-editor/view.js  open tabs kept while the app is open
import { h, clear, toast, autoGrow, select, debounce, langSwitch } from "../../core/ui/dom.js";
import { tabbed, settingSearch, revealKey } from "../../core/ui/tabs.js";
import { state, latestTemplate, saveTemplate, siteLang, gameNames } from "../../app/state.js";
import {
  AUTO_VARS,
  renderDescription,
  renderBBCode,
  titleFor,
  untranslated,
  emptyModel,
  DEFAULT_FORUM_TITLE,
} from "./template.js";
import { bbcodeToHtml } from "../../core/bbcode.js";
import { BASE, LANGS, langLabel, tr } from "../../core/lang.js";
import { trField, langNote } from "../../core/ui/i18n.js";
import { autoTitle, DEFAULT_TITLE_PATTERN } from "../../core/text.js";
import { ui, PREVIEWS, pvSiteOf } from "./template-editor/view.js";
import { sectionsPart } from "./template-editor/sections.js";

export function renderTemplateEditor($view, viewVersion) {
  /** the editor's shared state: what changes while it's open (lang, dirty, touch…) and what its part uses */
  const page = {};
  const latest = latestTemplate();
  const readOnly = viewVersion && viewVersion !== latest.version;
  const t = structuredClone(readOnly ? state.templates.find((x) => x.version === viewVersion) : latest);
  const focus = state.templateFocus;
  delete state.templateFocus;
  page.lang = focus?.lang || siteLang(pvSiteOf(ui.pvSite));
  const translating = () => page.lang !== BASE;
  // saved automatically. The first change to a version that models use makes a new version; later changes
  // update that new version (no model uses it until you Upgrade one). Translation-only changes stay in place.
  const $status = document.getElementById("status");
  page.dirty = false;
  page.timer = null;
  const usedBy = (v) => state.models.filter((m) => m.templateVersion === v).length;
  async function saveNow() {
    clearTimeout(page.timer);
    page.timer = null;
    if (!page.dirty || readOnly) return;
    const ids = new Set();
    for (const s of t.sections) {
      if (!s.id || ids.has(s.id)) {
        $status.textContent = `Not saved yet: two sections share the id "${s.id}"`;
        return;
      }
      ids.add(s.id);
    }
    const before = latestTemplate().version;
    try {
      const saved = await saveTemplate(t);
      page.dirty = false;
      t.version = saved.version;
      $status.textContent = `Saved ${new Date().toLocaleTimeString()}`;
      if (saved.version !== before) {
        toast(`Saved as new version v${saved.version} – models keep their version until you click Upgrade in them`);
        refreshVersionUi();
      }
    } catch (e) {
      toast(`Couldn't save the template: ${e.message}`, "error");
    }
  }
  page.touch = () => {
    page.dirty = true;
    $status.textContent = "Unsaved changes…";
    clearTimeout(page.timer);
    page.timer = setTimeout(saveNow, 900);
  };
  window.__beforeLeave = () => (page.dirty && saveNow(), true);

  const versionOpts = () =>
    state.templates.map((x) => ({
      value: String(x.version),
      label: `v${x.version}${x.version === latestTemplate().version ? " (latest)" : ""} – ${usedBy(x.version)} models`,
    }));
  const versionSel = select(
    versionOpts(),
    String(t.version),
    (v) => (saveNow(), renderTemplateEditor($view, Number(v) === latestTemplate().version ? undefined : Number(v))),
    { style: { width: "auto" } },
  );
  const versionHint = h("p.hint");
  function refreshVersionUi() {
    clear(
      versionSel,
      versionOpts().map((o) => h("option", { value: o.value, selected: o.value === String(t.version) }, o.label)),
    );
    versionHint.textContent = readOnly
      ? `Version ${t.version} (read-only), used by ${usedBy(t.version)} models.`
      : `Version ${t.version}, used by ${usedBy(t.version)} models. Changes save automatically. The first change to a version that models use makes a new version; models keep rendering with their own version until you click Upgrade in the model. Translations are saved in place.`;
  }
  refreshVersionUi();
  const langSw = langSwitch(LANGS, page.lang, (l) => setLang(l));
  function setLang(l) {
    if (l === page.lang) return;
    page.lang = l;
    langSw.set(l);
    draw();
  }

  /* inputs: translatable texts follow the language switch; ids, regexes and switches are shared */
  const text = (obj, key, props = {}) => {
    const { multiline, dataKey, ...rest } = props;
    if (translating())
      return trField(obj, key, page.lang, () => page.touch(), { multiline, dataKey, disabled: readOnly, ...rest });
    const el = h(multiline ? "textarea" : "input", {
      value: obj[key] || "",
      rows: multiline ? rest.rows || 1 : undefined,
      disabled: readOnly,
      ...rest,
      oninput: (e) => ((obj[key] = e.target.value), page.touch()),
    });
    if (dataKey) el.dataset.key = dataKey;
    return multiline ? autoGrow(el) : el;
  };
  const plain = (obj, key, props = {}) =>
    h("input", {
      value: obj[key] || "",
      disabled: readOnly,
      ...props,
      oninput: (e) => ((obj[key] = e.target.value), page.touch()),
    });

  const body = h("div");
  const tabRow = h("div.tabrow");
  page.tabs = null;
  const find = settingSearch(body, () => page.tabs);
  // the section cards are a part (template-editor/sections.js)
  Object.assign(page, {
    $view,
    viewVersion,
    latest,
    readOnly,
    t,
    focus,
    translating,
    usedBy,
    saveNow,
    versionOpts,
    versionSel,
    versionHint,
    refreshVersionUi,
    langSw,
    setLang,
    text,
    plain,
    body,
    tabRow,
    find,
  });
  Object.assign(page, sectionsPart(page));
  const { addSectionCard, sectionCard } = page;
  const draw = () => {
    refreshPreview();
    page.tabs = tabbed(
      [
        { id: "title", label: "Title & variables", cards: [titleCard(), varsCard()] },
        { id: "sections", label: "Sections", cards: [...t.sections.map(sectionCard), addSectionCard()], jump: true },
      ],
      ui.templateTab,
      (id) => (ui.templateTab = id),
    );
    clear(
      body,
      translating()
        ? h(
            "div.langbar",
            h("strong", `Editing the ${langLabel(page.lang)} texts.`),
            " Empty fields use the English text (grey), marked in yellow. Ids, regexes and switches are shared by all languages. Saving translations never makes a new template version.",
          )
        : null,
      page.tabs.body,
    );
    clear(tabRow, page.tabs.bar, h("span.grow"), find);
  };

  function titleCard() {
    return h(
      "div.card",
      h("div.head", h("h2.grow", "Titles"), langNote(page.lang)),
      h("p.hint", "New models get their title from this pattern until you switch on Custom title in the model."),
      h(
        "label.field",
        h("span", "Title pattern (Printables, MakerWorld)"),
        text(t, "titlePattern", { placeholder: DEFAULT_TITLE_PATTERN, dataKey: "pattern" }),
      ),
      h(
        "label.field",
        h("span", "Forum post title"),
        text(t, "forumTitlePattern", { placeholder: DEFAULT_FORUM_TITLE, dataKey: "forumPattern" }),
      ),
      h(
        "table.list.small",
        h(
          "tr",
          h("td", h("code", "{{game}}")),
          h("td", "the game, e.g. Hegemony (in a translation: the game's name in that language, when you've set one)"),
        ),
        h(
          "tr",
          h("td", h("code", "{{expansions}}")),
          h(
            "td",
            '" + 2 exp." when the model has expansions ticked, nothing when it has none, or " ALL IN" when the model\'s ALL IN switch is on',
          ),
        ),
        h("tr", h("td", h("code", "{{title}}")), h("td", "forum title only: the model's title")),
      ),
      h("p.hint", "Examples: ", example),
    );
  }
  const sample = () => {
    const tl = translating()
      ? {
          ...t,
          titlePattern: tr(t, "titlePattern", page.lang),
          forumTitlePattern: tr(t, "forumTitlePattern", page.lang),
        }
      : t;
    return [
      autoTitle("Hegemony", { count: 2 }, tl.titlePattern),
      autoTitle("Barrage", { allIn: true }, tl.titlePattern),
      titleFor(sampleModel(), t, sampleCtx(), { lang: page.lang, site: "forum" }),
    ].join(" · ");
  };
  const example = h("span");

  function varsCard() {
    t.vars = t.vars || [];
    return h(
      "div.card",
      h("div.head", h("h2.grow", "Variables"), langNote(page.lang)),
      h(
        "p.hint",
        "Use variables in any text as ",
        h("code", "{{name}}"),
        ". An item whose variable is empty is left out; ",
        h("code", "{{name?}}"),
        " is optional and may be empty. Automatic ones come from each model's files: ",
        AUTO_VARS.map((v) => h("code", { title: v.label }, `{{${v.id}}} `)),
      ),
      h(
        "table.list",
        h(
          "tr",
          h("th", "Name"),
          h("th", "Label in the editor"),
          h("th", `Default value${translating() ? ` (${langLabel(page.lang)})` : ""}`),
          h("th"),
        ),
        t.vars.map((v, i) =>
          h(
            "tr",
            h(
              "td",
              h("input", {
                value: v.id,
                disabled: readOnly,
                oninput: (e) => ((v.id = e.target.value.replace(/\W/g, "")), page.touch()),
              }),
            ),
            h("td", plain(v, "label")),
            h("td", text(v, "default", { dataKey: `tvar:${v.id}` })),
            h(
              "td",
              !readOnly && h("button.icon.danger", { onclick: () => (t.vars.splice(i, 1), page.touch(), draw()) }, "×"),
            ),
          ),
        ),
      ),
      !readOnly &&
        h(
          "button.link",
          {
            onclick: () => (
              t.vars.push({ id: `var${t.vars.length + 1}`, label: "", default: "" }), page.touch(), draw()
            ),
          },
          "+ Add variable",
        ),
    );
  }

  const sampleModel = () => {
    const m = emptyModel("preview", t);
    m.game = "Example Game";
    m.customTitle = false;
    m.summary = "Supports the expansion, sleeved cards and vertical storage";
    Object.assign(m.stats, {
      filament: "663",
      bedX: "194",
      bedY: "155",
      parts: "13",
      plates: "8",
      printSettings: "12% gyroid infill, 2 walls, 4 top / 3 bottom layers, 0.42 mm line width",
    });
    m.features = [
      { id: "f1", title: "Setup holder", text: "everything needed for setup", on: true },
      { id: "f2", title: "Card holders", text: "", on: true },
    ];
    m.expansions = { "Example Expansion": true };
    m.expansionNotes = { "Example Expansion": "its own holder" };
    m.updates = [{ version: "1.1", date: new Date().toISOString().slice(0, 10), items: ["Example change"], on: true }];
    m.published = {
      printables: { url: "https://www.printables.com/model/1-example" },
      makerworld: { url: "https://makerworld.com/en/models/1-example" },
    };
    m.title = autoTitle(m.game, { count: 1 }, t.titlePattern);
    return m;
  };
  // file names that switch on the usual auto items (joints, dividers, optional parts); your real plans
  const samplePlans = [
    { id: "s1", kind: "update", game: "Some Game", text: "support for the new expansion" },
    { id: "s2", kind: "new", game: "Another Game", text: "work starts soon" },
  ];
  const sampleCtx = () => ({
    files: ["Setup_holder.stl", "Card_holder_x2.stl", "Card_divider_xXY.stl", "Joint_left_OPTIONAL.stl"],
    expansions: ["Example Expansion"],
    plans: state.plans.items.length ? state.plans.items : samplePlans,
    gameNames: gameNames(page.lang),
  });
  const $pv = h("div.pv.printables");
  const $todo = h("div");
  const refreshPreview = debounce(() => {
    example.textContent = sample();
    const m = sampleModel();
    const opts = { lang: page.lang, site: pvSiteOf(ui.pvSite) };
    try {
      const title = titleFor(m, t, sampleCtx(), opts);
      if (ui.pvSite === "html") {
        $pv.className = "pv";
        clear($pv, h("pre", renderDescription(m, t, sampleCtx(), opts)));
      } else if (ui.pvSite === "bbcode") {
        $pv.className = "pv";
        clear($pv, h("pre", `${title}\n\n${renderBBCode(m, t, sampleCtx(), opts)}`));
      } else if (ui.pvSite === "forum") {
        $pv.className = "pv forum";
        $pv.innerHTML = "";
        $pv.append(h("p.pv-title", title));
        $pv.insertAdjacentHTML(
          "beforeend",
          `<div class="bb">${bbcodeToHtml(renderBBCode(m, t, sampleCtx(), opts))}</div>`,
        );
      } else {
        $pv.className = `pv ${ui.pvSite}`;
        $pv.innerHTML = "";
        $pv.append(h("p.pv-title", title), ui.pvSite === "printables" ? h("p.pv-sum", m.summary) : null);
        $pv.insertAdjacentHTML("beforeend", renderDescription(m, t, sampleCtx(), opts));
      }
    } catch (e) {
      clear($pv, h("div.warnbox", `Can't render: ${e.message}`));
      return;
    }
    // template texts the sample would show in English (model texts are the sample's, not yours)
    const todo = untranslated(m, t, sampleCtx(), opts).filter((x) => x.scope === "template");
    body.querySelectorAll(".untr").forEach((el) => el.classList.remove("untr"));
    for (const x of todo)
      body.querySelectorAll(`[data-key="${CSS.escape(x.key)}"]`).forEach((el) => el.classList.add("untr"));
    clear(
      $todo,
      todo.length
        ? h(
            "details.warnbox.soft",
            h(
              "summary",
              `${todo.length} template ${todo.length === 1 ? "text isn't" : "texts aren't"} in ${langLabel(page.lang)} yet (this preview)`,
            ),
            h(
              "ul.issues",
              todo.map((x) => h("li", h("button.link", { onclick: () => revealKey(body, page.tabs, x.key) }, x.label))),
            ),
          )
        : null,
    );
  }, 150);
  const pvTabs = h("div.tabs");
  const pvBtn = (p) =>
    h(
      "button",
      {
        class: ui.pvSite === p.id ? "on" : "",
        dataset: { t: p.id },
        title: `In ${langLabel(siteLang(p.site))} (Settings › Languages)`,
        onclick: () => {
          ui.pvSite = p.id;
          pvTabs.querySelectorAll("button[data-t]").forEach((b) => b.classList.toggle("on", b.dataset.t === p.id));
          if (siteLang(p.site) !== page.lang) setLang(siteLang(p.site));
          else refreshPreview();
        },
      },
      p.label,
    );
  pvTabs.append(...PREVIEWS.map(pvBtn), h("span.grow"), h("span.small.muted", "sample data"));
  // every edit calls touch(); structural changes (add / move / remove) redraw, which also refreshes
  const touchOnly = page.touch;
  page.touch = () => (touchOnly(), refreshPreview());

  clear(
    $view,
    h(
      "div.ebar",
      h("h1", readOnly ? `Template v${t.version} (read-only)` : "Template"),
      versionSel,
      h("span.langpick", h("span.small.muted", "Texts in"), langSw),
      tabRow,
    ),
    versionHint,
    h("div.editor", body, h("div.side", pvTabs, $todo, h("div.preview", $pv))),
  );
  // the rest of the shell, for the part (sample, refreshPreview…), before the first draw
  Object.assign(page, {
    draw,
    titleCard,
    sample,
    example,
    varsCard,
    sampleModel,
    samplePlans,
    sampleCtx,
    refreshPreview,
    pvTabs,
    pvBtn,
    touchOnly,
  });
  draw();
  refreshPreview();
  // opened from a model's "translate in the template" link
  if (focus?.key) setTimeout(() => revealKey(body, page.tabs, focus.key), 50);
}
