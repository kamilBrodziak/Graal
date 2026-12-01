// Template editor · the description's sections: their text / items, sites, order, kinds, and adding one.
// A part of ../template-editor.js: its shared state and functions come in `page` (page.lang, page.touch…).
import { h, toast, autoGrow, toggle, select, confirmModal } from "../../../core/ui/dom.js";
import { SECTION_KINDS, PUBLISH_SITES, forumSections, DEFAULT_FORUM_TITLE } from "../template.js";
import { langLabel } from "../../../core/lang.js";

export function sectionsPart(page) {
  const { readOnly, t } = page;
  const draw = (...a) => page.draw(...a);
  const plain = (...a) => page.plain(...a);
  const text = (...a) => page.text(...a);
  const translating = (...a) => page.translating(...a);

  function move(arr, i, d) {
    const j = i + d;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    page.touch();
    draw();
  }

  /** Which sites show a section (none ticked off = every site). */
  function sitesRow(sec) {
    const on = (id) => !Array.isArray(sec.sites) || sec.sites.includes(id);
    const set = (id, v) => {
      const cur = PUBLISH_SITES.map((s) => s.id).filter((x) => (x === id ? v : on(x)));
      if (cur.length === PUBLISH_SITES.length) delete sec.sites;
      else sec.sites = cur;
      page.touch();
    };
    return h(
      "div.opts",
      h("span.small.muted", "Show on:"),
      PUBLISH_SITES.map((s) => toggle(on(s.id), (v) => set(s.id, v), s.label, { disabled: readOnly })),
      toggle(
        !!sec.spoiler,
        (v) => (v ? (sec.spoiler = true) : delete sec.spoiler, page.touch()),
        "Spoiler on the forum",
        {
          title: "Wraps the section in [spoiler] in the forum post",
          disabled: readOnly,
        },
      ),
    );
  }

  function sectionCard(sec, i) {
    const parts = [];
    const itemButtons = (arr, j) =>
      h(
        "span.row",
        !readOnly && h("button.icon", { onclick: () => move(arr, j, -1) }, "↑"),
        !readOnly && h("button.icon", { onclick: () => move(arr, j, 1) }, "↓"),
        !readOnly && h("button.icon.danger", { onclick: () => (arr.splice(j, 1), page.touch(), draw()) }, "×"),
      );
    if (sec.kind === "text") {
      parts.push(
        h(
          "label.field",
          h("span", "Text (blank line = new paragraph; **bold**, *italic*, [link](https://…))"),
          text(sec, "text", { multiline: true, rows: 3, dataKey: `sec:${sec.id}:text` }),
        ),
      );
      const sugg = translating() ? sec.i18n?.[page.lang]?.suggestions || [] : sec.suggestions || [];
      parts.push(
        h(
          "label.field",
          h("span", `Quick-insert suggestions, one per line${translating() ? ` (${langLabel(page.lang)})` : ""}`),
          autoGrow(
            h("textarea", {
              value: sugg.join("\n"),
              rows: 1,
              disabled: readOnly,
              placeholder: translating() ? (sec.suggestions || []).join("\n") : "",
              oninput: (e) => {
                const v = e.target.value.split("\n").filter((x) => x.trim());
                if (!translating()) sec.suggestions = v;
                else {
                  sec.i18n = sec.i18n || {};
                  sec.i18n[page.lang] = { ...(sec.i18n[page.lang] || {}), suggestions: v };
                  if (!v.length) delete sec.i18n[page.lang].suggestions;
                }
                page.touch();
              },
            }),
          ),
        ),
      );
    } else if (sec.kind === "list") {
      sec.items = sec.items || [];
      parts.push(
        h(
          "div",
          sec.items.map((it, j) =>
            it.id.startsWith("@")
              ? h(
                  "div.titem",
                  h(
                    "span.badge.accent",
                    { "@custom": "custom items", "@expansions": "expansions", "@upgrades": "upgrades" }[it.id] || it.id,
                  ),
                  it.id === "@custom"
                    ? h("span.muted.small", "Each model's own items go here")
                    : it.id === "@upgrades"
                      ? h(
                          "label.field",
                          h(
                            "span.small.muted",
                            "The game's upgrades the model supports go here (playmat, metal coins, deluxe tokens… – added on the Games page or in a model). Group line, e.g. **Upgrades** (they become its sub-points); leave empty for one item per upgrade",
                          ),
                          text(it, "text", { placeholder: "**Upgrades**", dataKey: `slot:${sec.id}:up` }),
                        )
                      : h(
                          "label.field",
                          h(
                            "span.small.muted",
                            "The game's expansions the model supports go here. Group line, e.g. **Expansions** (they become its sub-points); leave empty for one item per expansion",
                          ),
                          text(it, "text", { placeholder: "**Expansions**", dataKey: `slot:${sec.id}` }),
                        ),
                  itemButtons(sec.items, j),
                )
              : h(
                  "div.titem",
                  plain(it, "id", { title: "Item id – models remember on/off by this id" }),
                  text(it, "text", { multiline: true, dataKey: `item:${sec.id}:${it.id}` }),
                  itemButtons(sec.items, j),
                  h(
                    "div.opts",
                    toggle(!!it.on, (v) => ((it.on = v), page.touch()), "on by default", {
                      title: "Ignored when 'auto when file matches' is set",
                      disabled: readOnly,
                    }),
                    plain(it, "when", { placeholder: "auto when a file name matches (regex), e.g. joint" }),
                    plain(it, "match", { placeholder: "import: recognise old text (regex)" }),
                  ),
                ),
          ),
        ),
      );
      if (!readOnly)
        parts.push(
          h(
            "div.row",
            h(
              "button.link",
              {
                onclick: () => (
                  sec.items.push({ id: `item${sec.items.length + 1}`, text: "", on: true }), page.touch(), draw()
                ),
              },
              "+ Add item",
            ),
            !sec.items.some((x) => x.id === "@custom") &&
              h(
                "button.link",
                { onclick: () => (sec.items.push({ id: "@custom" }), page.touch(), draw()) },
                "+ Custom items slot",
              ),
            !t.sections.some((s) => (s.items || []).some((x) => x.id === "@expansions")) &&
              h(
                "button.link",
                { onclick: () => (sec.items.push({ id: "@expansions" }), page.touch(), draw()) },
                "+ Expansions slot",
              ),
            !t.sections.some((s) => (s.items || []).some((x) => x.id === "@upgrades")) &&
              h(
                "button.link",
                { onclick: () => (sec.items.push({ id: "@upgrades", text: "**Upgrades**" }), page.touch(), draw()) },
                "+ Upgrades slot",
              ),
          ),
        );
    } else if (sec.kind === "features") {
      parts.push(
        h(
          "label.field",
          h("span", "Item format ({{title}}, {{text}})"),
          text(sec, "itemFormat", { dataKey: `format:${sec.id}` }),
        ),
      );
    } else if (sec.kind === "updates") {
      parts.push(
        h(
          "div.grid2",
          h(
            "label.field",
            h("span", "Heading ({{date}}, {{version}})"),
            text(sec, "heading", { dataKey: `heading:${sec.id}` }),
          ),
          h("label.field", h("span", "Heading without version"), text(sec, "headingNoVersion")),
        ),
      );
    } else if (sec.kind === "links") {
      parts.push(
        h(
          "label.field",
          h("span", "One line per link ({{site}} = makerworld / printables, {{url}}); MakerWorld first"),
          text(sec, "itemFormat", { placeholder: "[{{site}}]({{url}})", dataKey: `format:${sec.id}` }),
        ),
      );
    } else if (sec.kind === "plans") {
      parts.push(
        h(
          "div.grid2",
          h(
            "label.field",
            h("span", "Which plans"),
            select(
              [
                { value: "update", label: "Updates of existing inserts" },
                { value: "new", label: "New inserts" },
                { value: "all", label: "All" },
              ],
              sec.filter || "all",
              (v) => ((sec.filter = v), page.touch()),
              { disabled: readOnly },
            ),
          ),
          h(
            "label.field",
            h("span", "Item format ({{game}}, {{text}}, {{when}})"),
            text(sec, "itemFormat", { placeholder: "**{{game}}** – {{text}}", dataKey: `format:${sec.id}` }),
          ),
        ),
        h("p.hint", "Lists the open plans from the Plans page, except the plan for the posted game."),
      );
    }
    parts.push(sitesRow(sec));
    return h(
      "div.card.tsec",
      {
        dataset: { title: sec.kind === "updates" ? "Updates" : (sec.heading || sec.id).replace(/[*_{}]/g, "").trim() },
      },
      h(
        "div.head",
        h("span.badge", sec.kind),
        sec.kind !== "updates"
          ? h(
              "div.grow",
              text(sec, "heading", { placeholder: "Heading (empty = no heading)", dataKey: `heading:${sec.id}` }),
            )
          : h("span.grow.muted", "Updates (one heading per update)"),
        h("input", {
          value: sec.id,
          style: { width: "120px" },
          title: "Section id",
          disabled: readOnly,
          oninput: (e) => ((sec.id = e.target.value.replace(/\W/g, "")), page.touch()),
        }),
        !readOnly && h("button.icon", { onclick: () => move(t.sections, i, -1) }, "↑"),
        !readOnly && h("button.icon", { onclick: () => move(t.sections, i, 1) }, "↓"),
        !readOnly &&
          h(
            "button.icon.danger",
            {
              onclick: async () =>
                (await confirmModal(`Remove section "${sec.heading || sec.id}"?`)) &&
                (t.sections.splice(i, 1), page.touch(), draw()),
            },
            "×",
          ),
      ),
      parts,
    );
  }

  function addSectionCard() {
    if (readOnly) return null;
    const kindSel = select(SECTION_KINDS, "list", () => {}, { style: { width: "auto" } });
    const hasForum = t.sections.some((s) => s.kind === "links" || s.kind === "plans");
    return h(
      "div.row",
      kindSel,
      h(
        "button",
        {
          onclick: () => {
            const kind = kindSel.value;
            const id = `section${t.sections.length + 1}`;
            const fresh = {
              list: { id, kind, heading: "New section", items: [{ id: "@custom" }] },
              text: { id, kind, heading: "New section", text: "" },
              updates: { id, kind, heading: "Update {{date}} – version {{version}}" },
              links: { id, kind, heading: "", itemFormat: "[{{site}}]({{url}})", sites: ["forum"] },
              plans: {
                id,
                kind,
                heading: "Plans:",
                filter: "new",
                itemFormat: "**{{game}}** – {{text}}",
                spoiler: true,
                sites: ["forum"],
              },
            }[kind] || { id, kind, heading: "New section" };
            t.sections.push(fresh);
            page.touch();
            draw();
          },
        },
        "+ Add section",
      ),
      !hasForum &&
        h(
          "button",
          {
            title:
              "Adds a forum intro and the links at the top, the plans (in spoilers) and a closing line at the bottom – all shown on the forum only",
            onclick: () => {
              const f = forumSections();
              const ids = new Set(t.sections.map((s) => s.id));
              t.sections.unshift(...f.top.filter((s) => !ids.has(s.id)));
              t.sections.push(...f.bottom.filter((s) => !ids.has(s.id)));
              if (!t.forumTitlePattern) {
                t.forumTitlePattern = DEFAULT_FORUM_TITLE;
                t.i18n = {
                  ...(t.i18n || {}),
                  pl: { ...(t.i18n?.pl || {}), forumTitlePattern: "Inserty - {{game}}" },
                };
              }
              page.touch();
              draw();
              toast("Forum sections added – choose with “Show on” which other sections go to the forum, then save");
            },
          },
          "+ Forum sections",
        ),
    );
  }

  /* live preview with sample data, refreshed on every change (like the model editor's) */
  return { move, sitesRow, sectionCard, addSectionCard };
}
