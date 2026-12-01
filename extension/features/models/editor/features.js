// Model editor · Features and updates.
// A part of the editor (../editor.js open()): the editor's shared state and functions come in `page`;
// what changes while it's open (page.lang, page.dirty…) is read from there each time.
import { h, clear, toast, toggle, autoGrow, confirmModal } from "../../../core/ui/dom.js";
import { BASE, LANGS, ownTr, setTr } from "../../../core/lang.js";
import { trField } from "../../../core/ui/i18n.js";
import { groupParts, prettyPartName, nextVersion, todayIso, currentVersion } from "../../../core/text.js";
import { newId } from "../../../core/id.js";

export function featuresPart(page) {
  const { model } = page;
  const changed = (...a) => page.changed(...a);
  const translating = (...a) => page.translating(...a);

  function generateFeatures() {
    const groups = groupParts(model.files.stlNames || []);
    const used = new Set((model.features || []).flatMap((x) => x.parts || []));
    let added = 0;
    for (const g of groups) {
      const parts = g.parts.filter((p) => !used.has(p));
      if (!parts.length) continue;
      const existing = model.features.find((x) => x.title.toLowerCase() === g.title.toLowerCase());
      if (existing) existing.parts = [...new Set([...(existing.parts || []), ...parts])];
      else {
        model.features.push({ id: newId("f"), title: g.title, text: "", parts, on: true });
        added++;
      }
    }
    return added;
  }

  function featuresSection() {
    const box = h("div");
    const selected = new Set();
    const draw = () => {
      const fs = model.features;
      clear(
        box,
        h(
          "div.row.wrap",
          { style: { marginBottom: "8px" } },
          h(
            "button",
            {
              disabled: !(model.files.stlNames || []).length,
              title: (model.files.stlNames || []).length
                ? "Adds a feature per holder from the STL file names (keeps your edits)"
                : "Choose the STL folder first",
              onclick: () => {
                const n = generateFeatures();
                toast(n ? `Added ${n} features` : "All files are already covered");
                draw();
                changed();
              },
            },
            "Generate from STL names",
          ),
          h(
            "button",
            {
              onclick: () => (fs.push({ id: newId("f"), title: "", text: "", parts: [], on: true }), draw(), changed()),
            },
            "+ Add feature",
          ),
          h(
            "button",
            {
              disabled: selected.size < 2,
              onclick: () => {
                const sel = fs.filter((x) => selected.has(x.id));
                const [first, ...rest] = sel;
                first.parts = [...new Set(sel.flatMap((x) => x.parts || []))];
                first.text = sel
                  .map((x) => x.text)
                  .filter(Boolean)
                  .join(" ");
                for (const l of LANGS.filter((x) => x.id !== BASE))
                  setTr(
                    first,
                    "text",
                    l.id,
                    sel
                      .map((x) => ownTr(x, "text", l.id))
                      .filter(Boolean)
                      .join(" "),
                  );
                model.features = fs.filter((x) => !rest.includes(x));
                selected.clear();
                draw();
                changed();
              },
            },
            `Merge selected${selected.size ? ` (${selected.size})` : ""}`,
          ),
          unassignedHint(),
        ),
        fs.map((ft, i) =>
          h(
            "div.feature",
            { class: ft.on === false ? "off" : "" },
            h(
              "div.row",
              h("input", {
                type: "checkbox",
                title: "Select for merging",
                checked: selected.has(ft.id),
                onchange: (e) => (e.target.checked ? selected.add(ft.id) : selected.delete(ft.id), draw()),
              }),
              trField(ft, "title", page.lang, changed, {
                placeholder: "Feature name, e.g. Setup holder",
                class: "grow",
                dataKey: `feat:${ft.id}:title`,
              }),
              toggle(ft.on !== false, (v) => ((ft.on = v), draw(), changed()), "show"),
              h(
                "button.icon",
                {
                  title: "Move up",
                  disabled: i === 0,
                  onclick: () => (fs.splice(i - 1, 0, fs.splice(i, 1)[0]), draw(), changed()),
                },
                "↑",
              ),
              h(
                "button.icon",
                {
                  title: "Move down",
                  disabled: i === fs.length - 1,
                  onclick: () => (fs.splice(i + 1, 0, fs.splice(i, 1)[0]), draw(), changed()),
                },
                "↓",
              ),
              h("button.icon.danger", { title: "Remove", onclick: () => (fs.splice(i, 1), draw(), changed()) }, "×"),
            ),
            trField(ft, "text", page.lang, changed, {
              multiline: true,
              placeholder: "What it holds / how to use it",
              dataKey: `feat:${ft.id}:text`,
            }),
            (ft.parts || []).length
              ? h(
                  "div.chips",
                  ft.parts.map((p) =>
                    h(
                      "span.chip",
                      { title: p },
                      prettyPartName(p),
                      h(
                        "button",
                        {
                          title: "Detach this file",
                          onclick: () => ((ft.parts = ft.parts.filter((x) => x !== p)), draw(), changed()),
                        },
                        "×",
                      ),
                    ),
                  ),
                )
              : null,
          ),
        ),
      );
    };
    function unassignedHint() {
      const used = new Set(model.features.flatMap((x) => x.parts || []));
      const left = (model.files.stlNames || []).filter((n) => !used.has(n));
      return left.length
        ? h("span.small.muted", { title: left.join("\n") }, `${left.length} files not in any feature`)
        : null;
    }
    draw();
    return box;
  }

  function updatesSection() {
    const box = h("div");
    const toText = (items) =>
      (items || [])
        .map((x) =>
          x
            .split("\n")
            .map((l, j) => (j ? `  ${l}` : l))
            .join("\n"),
        )
        .join("\n");
    const fromText = (txt) => {
      const out = [];
      for (const line of txt.split("\n")) {
        if (/^\s*-\s+/.test(line) && out.length) out[out.length - 1] += `\n- ${line.replace(/^\s*-\s+/, "")}`;
        else if (line.trim()) out.push(line.trim());
      }
      return out;
    };
    const add = (major) => {
      const v = nextVersion(model.updates, major);
      model.updates.unshift({
        version: v,
        date: todayIso(),
        items: [
          major
            ? "Major redesign, all files replaced. The old files are in the Version " +
              currentVersion(model.updates) +
              " folder."
            : "",
        ],
        on: true,
      });
      model.updatedAt = new Date().toISOString();
      draw();
      changed();
    };
    const draw = () =>
      clear(
        box,
        h(
          "div.row",
          { style: { marginBottom: "8px" } },
          h("span.small.muted.grow", `Current version: ${currentVersion(model.updates)}`),
          h("button", { onclick: () => add(false) }, `Minor update (${nextVersion(model.updates, false)})`),
          h("button", { onclick: () => add(true) }, `Major update (${nextVersion(model.updates, true)})`),
        ),
        model.updates.map((u, i) =>
          h(
            "div.update",
            h(
              "div.row",
              h("input", {
                value: u.version,
                placeholder: "version",
                style: { width: "90px" },
                oninput: (e) => ((u.version = e.target.value), changed()),
              }),
              h("input", {
                type: "date",
                value: u.date,
                style: { width: "160px" },
                oninput: (e) => ((u.date = e.target.value), changed()),
              }),
              h("span.grow"),
              toggle(u.on !== false, (v) => ((u.on = v), changed()), "show"),
              h(
                "button.icon.danger",
                {
                  onclick: async () =>
                    (await confirmModal("Remove this update?")) && (model.updates.splice(i, 1), draw(), changed()),
                },
                "×",
              ),
            ),
            translating()
              ? autoGrow(
                  h("textarea", {
                    value: toText(ownTr(u, "items", page.lang) || []),
                    rows: 2,
                    placeholder: toText(u.items),
                    title: `English:\n${toText(u.items)}`,
                    dataset: { key: `upd:${i}` },
                    oninput: (e) => (setTr(u, "items", page.lang, fromText(e.target.value)), changed()),
                  }),
                )
              : autoGrow(
                  h("textarea", {
                    value: toText(u.items),
                    rows: 2,
                    placeholder: "One point per line. Indent with - for sub-points.",
                    dataset: { key: `upd:${i}` },
                    oninput: (e) => ((u.items = fromText(e.target.value)), changed()),
                  }),
                ),
          ),
        ),
        model.updates.length
          ? null
          : h("p.small.muted", "No updates yet. Use the buttons when you publish a new version."),
      );
    draw();
    return box;
  }

  /* tags */
  return { generateFeatures, featuresSection, updatesSection };
}
