// The order editor's words: its components' labels filled in with what features/orders/review.js returns as data
// (what a line saves as, its status, what's wrong with it). Each component passes its own labels.
import { format, currentLanguage } from "../../core/ui/component/labels.js";

/** "18 Nov 2026" in the app's language ("" for no date). */
export function shortDate(iso) {
  if (!iso) return "";
  const d = new Date(`${String(iso).slice(0, 10)}T12:00:00`);
  if (isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString(currentLanguage() === "pl" ? "pl-PL" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * What a line saves as (review.js targetInfo): "Heat (game)", "Playmat (upgrade · Heat)", "New upgrade: Playmat ·
 * Heat", "skipped". Labels: skipped, noName, noGame, new_<type>, type_<type>, typeOfGame.
 */
export function targetWords(info, L) {
  if (info.skip) return L.skipped;
  if (info.choose) return L.notChosen;
  if (info.missing) return "?";
  if (info.fresh) {
    const name = format(L[`new_${info.fresh}`], { name: info.name || L.noName });
    return info.fresh === "universal" ? name : `${name} · ${info.game || L.noGame}`;
  }
  const type = L[`type_${info.type}`] || info.type;
  return `${info.name} (${info.game ? format(L.typeOfGame, { type, game: info.game }) : type})`;
}

/** A line's issues (review.js issuesOfLine) as one sentence. Labels: issue_item, issue_game, issue_name, issue_twin, issue_price. */
export const issueWords = (issues, L) => issues.map((x) => format(L[`issue_${x.kind}`], { n: x.n })).join(", ");
