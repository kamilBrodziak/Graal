// BGG status badges (Owned, Preordered, Wishlist…) for suggestion rows and game rows, as data for templates.
import { mainStatus, statusList } from "./bgg.js";

/** The badges ({ key, cls, label }). all=true: every flag (Owned + For trade). */
export function statusBadgeList(it, all = false) {
  const list = all ? statusList(it) : [];
  return (list.length ? list : [mainStatus(it)]).map((s) => ({
    key: s.key || s.cls,
    cls: `badge st-${s.cls}`,
    label: s.label,
  }));
}

/** A game's extras in a list of suggestions (<g-suggest-field> `meta`): its name in your language, its BGG status. */
export function gameSuggestMeta(it) {
  const local = Object.values(it.names || {})[0];
  return [...(local ? [{ key: "local", cls: "small muted", label: local }] : []), ...statusBadgeList(it)];
}
