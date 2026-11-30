// Model editor · Tags and notes.
// A part of the editor (../editor.js open()): the editor's shared state and functions come in `page`;
// what changes while it's open (page.lang, page.dirty…) is read from there each time.
import { h, clear, bound, autoGrow } from "../../../core/ui/dom.js";
import { buildTags } from "../../../core/text.js";

export function tagsPart(page) {
  const { model } = page;
  const changed = (...a) => page.changed(...a);

  function tagsCard() {
    const box = h("div");
    const draw = () => {
      const tags = buildTags(model.game, { ...model.tags, site: "makerworld", max: 999 });
      const printables = buildTags(model.game, { ...model.tags, site: "printables", max: 999 });
      const input = h("input", { placeholder: "Add tag (Enter)" });
      input.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" || !input.value.trim()) return;
        for (const t of input.value
          .split(",")
          .map((x) => x.trim().toLowerCase())
          .filter(Boolean)) {
          model.tags.removed = model.tags.removed.filter((x) => x !== t);
          if (!model.tags.extra.includes(t)) model.tags.extra.push(t);
        }
        draw();
        changed();
      });
      clear(
        box,
        h(
          "div.chips",
          tags.map((t, i) =>
            h(
              "span.chip",
              { title: i >= 50 ? "Beyond MakerWorld's 50-tag limit" : "", class: i >= 50 ? "off" : "" },
              t,
              h(
                "button",
                {
                  onclick: () => (
                    model.tags.removed.push(t),
                    (model.tags.extra = model.tags.extra.filter((x) => x !== t)),
                    draw(),
                    changed()
                  ),
                },
                "×",
              ),
            ),
          ),
        ),
        h(
          "div.row",
          { style: { marginTop: "8px" } },
          input,
          h(
            "span.counter",
            { class: tags.length > 50 ? "over" : "" },
            `${Math.min(tags.length, 50)}/50 on MakerWorld · ${printables.length} on Printables (spaces → _)`,
          ),
        ),
        model.tags.removed.length
          ? h(
              "div.chips",
              { style: { marginTop: "8px" } },
              h("span.small.muted", "Removed:"),
              model.tags.removed.map((t) =>
                h(
                  "span.chip.off",
                  t,
                  h(
                    "button",
                    {
                      title: "Restore",
                      onclick: () => (
                        (model.tags.removed = model.tags.removed.filter((x) => x !== t)), draw(), changed()
                      ),
                    },
                    "↺",
                  ),
                ),
              ),
            )
          : null,
      );
    };
    draw();
    return h(
      "div.card",
      h("div.head", h("h2.grow", "Tags"), h("span.muted.small", "Generated from the game name + common insert tags")),
      box,
    );
  }

  function notesCard() {
    return h(
      "div.card",
      h("div.head", h("h2.grow", "Private notes"), h("span.muted.small", "Never published")),
      autoGrow(bound(model, "privateNotes", changed, { multiline: true, rows: 3 })),
    );
  }

  return { tagsCard, notesCard };
}
