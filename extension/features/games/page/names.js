// Games page · Which tab an item counts in, and the "🔗 game…" link that puts an expansion under its game.
// A part of renderGames() (games-page.js): it gets the page's shared state and functions in `page`.
import { h, clear } from "../../../core/ui/dom.js";
import { basesOf, search as searchItems } from "../bgg.js";
import { suggestInput } from "../../../core/ui/suggest.js";
import { statusBadges } from "../badges.js";
import { tabOf } from "./view.js";

export function tabPart(page) {
  const { all, db } = page;
  const fill = (...a) => page.fill(...a);
  const persist = (...a) => page.persist(...a);

  /* ---------- which tab an item counts in ---------- */
  // every item counts in exactly one tab, its own status's: an expansion with its game when both are in the
  // tab, else on its own ("expansions whose game is in another tab"); your own upgrades go with their game
  const expInTab = (e) => tabOf().test(e);
  const looseIn = (gameIds) =>
    all.filter(
      (it) => it.type === "expansion" && it.inCollection && expInTab(it) && !basesOf(it).some((id) => gameIds.has(id)),
    );

  /** "🔗 game…": put an expansion under the game it belongs to (your link wins over BGG's / the name match). */
  function linkLine(it) {
    const box = h("span.small.linkline");
    const draw = () => {
      const mine = it.myBaseId && db.items[it.myBaseId];
      clear(
        box,
        mine ? h("span.muted", `linked to ${mine.name} `) : null,
        h(
          "button.link.small",
          { title: "Choose the game this expansion belongs to", onclick: pick },
          mine ? "change" : "🔗 game…",
        ),
        mine
          ? h(
              "button.link.small",
              {
                title: "Remove your link (back to BGG's / the name match)",
                onclick: () => (delete it.myBaseId, persist(), fill()),
              },
              "↺",
            )
          : null,
      );
    };
    const pick = () => {
      const s = suggestInput({
        placeholder: "Search the game (any language)…",
        find: (q) =>
          searchItems(
            all.filter((x) => x.type !== "expansion" && x.inCollection),
            q,
            { limit: 10 },
          ),
        sub: (g) =>
          Object.values(g.names || {})[0] && Object.values(g.names)[0] !== g.name ? Object.values(g.names)[0] : "",
        meta: (g) => statusBadges(g),
        onPick: (g) => {
          it.myBaseId = g.id;
          persist();
          fill();
        },
      });
      clear(box, s.el, h("button.link.small", { onclick: draw }, "cancel"));
      s.input.focus();
    };
    draw();
    return box;
  }

  return { expInTab, looseIn, linkLine };
}
