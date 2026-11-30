// @ts-check
// Description templates · the expansions and upgrades of a model in its description.
import { fillVars } from "../../../core/md.js";

/** One expansion: **Name** – description (the description is optional and kept on one line). */
export function expansionLine(name, note) {
  const n = String(note ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return n ? `**${name}** – ${n}` : `**${name}**`;
}

/** List items for the @expansions slot: grouped under the slot's text as sub-points, or one item each. */
export function expansionItems(model, slot, vars, ctx) {
  // ctx.itemNames: an expansion's / upgrade's name in the language being rendered (Games page)
  const lines = enabledExpansions(model, ctx).map((e) =>
    expansionLine(ctx.itemNames?.[e] || e, model.expansionNotes?.[e]),
  );
  if (!lines.length) return [];
  const head = slot.text && slot.text.trim() ? fillVars(slot.text.trim(), vars) : "";
  return head ? [[head, ...lines.map((l) => `- ${l}`)].join("\n")] : lines;
}

export function enabledExpansions(model, ctx) {
  const names = new Set([...(ctx.expansions || []), ...Object.keys(model.expansions || {})]);
  return [...names].filter((n) => model.expansions?.[n]);
}

/** Upgrades ticked in the model (model.upgrades[name], with optional model.upgradeNotes[name]). */
export function enabledUpgrades(model, ctx) {
  const names = new Set([...(ctx.upgrades || []), ...Object.keys(model.upgrades || {})]);
  return [...names].filter((n) => model.upgrades?.[n]);
}

/** List items for the @upgrades slot, like expansionItems. */
export function upgradeItems(model, slot, vars, ctx) {
  const lines = enabledUpgrades(model, ctx).map((e) => expansionLine(ctx.itemNames?.[e] || e, model.upgradeNotes?.[e]));
  if (!lines.length) return [];
  const head = slot.text && slot.text.trim() ? fillVars(slot.text.trim(), vars) : "";
  return head ? [[head, ...lines.map((l) => `- ${l}`)].join("\n")] : lines;
}
