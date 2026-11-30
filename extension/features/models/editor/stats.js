// Model editor · Print stats (from the 3MF) and variables.
// A part of the editor (../editor.js open()): the editor's shared state and functions come in `page`;
// what changes while it's open (page.lang, page.dirty…) is read from there each time.
import { h, bound } from "../../../core/ui/dom.js";
import { tr } from "../../../core/lang.js";
import { trField, trInField, langNote } from "../../../core/ui/i18n.js";

export function statsPart(page) {
  const { model } = page;
  const statChanged = (...a) => page.statChanged(...a);
  const translating = (...a) => page.translating(...a);

  function statsCard(t) {
    const auto = (f) => h("span.badge", { title: "Filled from your files; you can overwrite it" }, f);
    const st = model.stats;
    return h(
      "div.card",
      h("div.head", h("h2.grow", "Numbers & variables"), h("span.muted.small", "Used as {{name}} in the template")),
      h(
        "div.grid3",
        h(
          "label.field",
          h(
            "span",
            st.filamentEstimated
              ? "Filament (g) – ≈ estimated from the STLs (slice and save the 3MF, then Analyze, for the exact figure)"
              : "Filament (g) – from your slicer",
          ),
          // typed by hand: not an estimate any more
          bound(st, "filament", () => (delete st.filamentEstimated, statChanged()), {
            placeholder: "e.g. 663",
            inputmode: "numeric",
          }),
        ),
        h(
          "label.field",
          h("span.row", h("span.grow", "Min. bed X (mm)"), auto("auto")),
          bound(st, "bedX", statChanged),
        ),
        h(
          "label.field",
          h("span.row", h("span.grow", "Min. bed Y (mm)"), auto("auto")),
          bound(st, "bedY", statChanged),
        ),
        h("label.field", h("span.row", h("span.grow", "Printed parts"), auto("auto")), bound(st, "parts", statChanged)),
        h("label.field", h("span.row", h("span.grow", "Plates"), auto("auto")), bound(st, "plates", statChanged)),
      ),
      h(
        "label.field",
        h("span.row", h("span.grow", "Print settings"), auto("from 3MF")),
        trField(st, "printSettings", page.lang, statChanged, {
          placeholder: "12% gyroid infill, 2 walls, 4 top / 3 bottom layers, 0.42 mm line width",
          dataKey: "var:printSettings",
        }),
      ),
      (t.vars || []).length
        ? h(
            "div.grid2",
            t.vars.map((v) =>
              h(
                "label.field",
                { dataset: { key: `tvar:${v.id}` } },
                h("span", v.label || v.id, " ", langNote(page.lang)),
                // own value for this model; empty = the template default (in this language when translated)
                trInField(model, "vars", v.id, page.lang, statChanged, {
                  base: translating() ? model.vars?.[v.id] || tr(v, "default", page.lang) : undefined,
                  placeholder: tr(v, "default", page.lang) || "",
                  dataKey: `var:${v.id}`,
                }),
              ),
            ),
          )
        : null,
      h(
        "p.hint",
        "Variables left empty use the template default shown in grey.",
        translating() ? " A variable's default is translated in the template." : "",
      ),
    );
  }

  /* template texts can be translated right here: saved into the template (every version with the same English text) */
  return { statsCard };
}
