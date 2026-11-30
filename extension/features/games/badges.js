// BGG status badges (Owned, Preordered, Wishlist…) for suggestion rows and game rows.
import { h } from "../../core/ui/dom.js";
import { mainStatus, statusList } from "./bgg.js";

/** Coloured BGG status badge(s). all=true shows every flag (e.g. Owned + For trade). */
export function statusBadges(it, all = false) {
  const list = all ? statusList(it) : [];
  if (!list.length) {
    const s = mainStatus(it);
    return h(`span.badge.st-${s.cls}`, s.label);
  }
  return list.map((s) => h(`span.badge.st-${s.cls}`, s.label));
}
