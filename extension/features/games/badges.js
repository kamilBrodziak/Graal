// BGG status badges (Owned, Preordered, Wishlist…) for suggestion rows and game rows.
import { h } from "../../core/ui/dom.js";
import { mainStatus, statusList } from "./bgg.js";

/** The badges as data ({ key, cls, label }) – for component templates. all=true: every flag (Owned + For trade). */
export function statusBadgeList(it, all = false) {
  const list = all ? statusList(it) : [];
  return (list.length ? list : [mainStatus(it)]).map((s) => ({
    key: s.key || s.cls,
    cls: `badge st-${s.cls}`,
    label: s.label,
  }));
}

/** Coloured BGG status badge(s). all=true shows every flag (e.g. Owned + For trade). */
export function statusBadges(it, all = false) {
  const list = statusBadgeList(it, all).map((b) => h("span", { class: b.cls }, b.label));
  return all && statusList(it).length ? list : list[0];
}

/** A game's extras in a list of suggestions (core/ui/suggest.js `meta`): its name in your language, its BGG status. */
export const gameSuggestMeta = (it) => [
  Object.values(it.names || {})[0] ? h("span.small.muted", Object.values(it.names)[0]) : null,
  statusBadges(it),
];
