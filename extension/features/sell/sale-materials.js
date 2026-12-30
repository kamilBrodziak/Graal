// What goes with a game or an expansion sold besides the things of your collection: the insert (a model of yours, or
// someone else's insert you have) and the sleeves on the cards. Your orders don't have them, so their cost is
// Settings › Materials' (a bought insert's: its price), as in the game's total on the Games page.
import { toRaw } from "../../core/vendor/reactivity.js";
import { format, moduleLabels } from "../../core/ui/component/labels.js";
import { state, priceConverter } from "../../app/state.js";
import { rs, dataVersion, features, priv } from "../../app/reactive-state.js";
import { perKgOf } from "../filaments/filaments.js";
import { filamentCost, formatMoney, sleevesCost } from "../games/costs.js";
import { modelsFor } from "../games/view.js";
import { insertPick, othersFor, usedInsert } from "../games/games-data.js";
import { counts as countsInCost, insertCost } from "../inserts/insert.js";
import { thumbOf as modelThumb } from "../models/models-data.js";
import { mainCurrency } from "./sell-data.js";
import { SLEEVES, isInsert, isMaterial } from "./stock.js";

const labels = await moduleLabels(import.meta.url);
/** The part's id of someone else's insert: this and its own (insertPick). */
const OTHERS = "insert:ins:";

/** A cost as sales keep it (cents), or null when nothing's known. */
export const cents = (v) => (v ? Math.round(v * 100) / 100 : null);

/** What something that went is called; "" while its part of Graal is off (an insert's: Settings › Features). */
export function partName(x) {
  if (x.id === SLEEVES) return labels.sleeves;
  const on = !isInsert(x.id) || (x.id.startsWith(OTHERS) ? features().models : features().myModels);
  return on ? x.name : "";
}

/** The insert behind a part's id: a model of yours, or someone else's insert (neither: deleted since, or typed in). */
function insertBy(id) {
  dataVersion.value;
  return id.startsWith(OTHERS)
    ? { other: rs.inserts.inserts[id.slice(OTHERS.length)] }
    : { model: state.models.find((m) => `insert:${m.id}` === id) };
}

/** An insert's picture, small ("": none). */
export function materialThumb(id) {
  if (!isInsert(id)) return "";
  const { model, other } = insertBy(id);
  return model ? modelThumb(model.id) : other?.images?.[0] || "";
}

/** The sleeves on these things of your collection. @param {string[]} refs */
const sleevesOn = (refs) => {
  dataVersion.value;
  const db = toRaw(state.bgg);
  return refs.flatMap((ref) => (db.items[ref] || db.extras?.[ref])?.sleeves || []).filter((r) => Number(r.count) > 0);
};

const part = (id, name, on = true) => ({ id, name, on, qty: 1, take: 1 });

/** The sleeves that may have gone with these: a part, or none on them. */
export const sleevesPart = (refs) => (sleevesOn(refs).length ? [part(SLEEVES, labels.sleeves)] : []);

/** The inserts that may have gone with a game, `on` for the one its total on the Games page counts. */
export function insertParts(gameId) {
  const game = rs.bgg.items[gameId];
  if (!game) return [];
  dataVersion.value;
  const used = usedInsert(game);
  return [
    ...modelsFor(game).map((m) => part(`insert:${m.id}`, m.title || game.name, used?.model?.id === m.id)),
    ...othersFor(game)
      .filter(countsInCost)
      .map((x) => part(`insert:${insertPick(x)}`, x.title || game.name, used?.insert?.id === x.id)),
  ];
}

/** What one insert, or the sleeves on `refs`, cost in a currency. Null: not known. */
function priceOf(id, refs, currency) {
  const main = mainCurrency();
  const inMain = (amount) => ({ amount, currency: main, date: "" });
  let cost;
  if (id === SLEEVES) cost = inMain(sleevesCost(sleevesOn(refs), rs.settings.sleeves));
  else {
    const { model, other } = insertBy(id);
    const perKg = perKgOf(rs.settings, model || other);
    cost = model
      ? inMain(filamentCost(model.stats?.filament, perKg))
      : insertCost(other, { filamentPerKg: perKg, currency: main });
  }
  return cost?.amount ? cents(priceConverter()(cost.amount, cost.currency, currency, cost.date).value) : null;
}

/** An insert or the sleeves as a sale keeps them: with their cost, for when they're gone from Graal. */
export const keepMaterial = (x, refs, currency) =>
  isMaterial(x.id) ? { ...x, paid: priceOf(x.id, refs, currency) } : x;

/** The insert and sleeves among what went, each with its cost (null: not known). */
const materialsIn = (went, refs, currency) =>
  went
    .filter((x) => isMaterial(x.id) && x.qty > 0 && partName(x))
    .map((x) => {
      const one = priceOf(x.id, refs, currency) ?? x.paid ?? null;
      return { kind: x.id === SLEEVES ? "sleeves" : "insert", cost: one === null ? null : one * x.qty };
    });

/** What the insert and sleeves among what went cost, in a currency. @param {any[]} went @param {string[]} refs the things that went */
export const materialsCost = (went, refs, currency) =>
  materialsIn(went, refs, currency).reduce((a, x) => a + (x.cost || 0), 0);

/** What they add to a cost, in words: "(insert: 40 PLN, sleeves: price not known)"; "" without any. */
export function materialNote(went, refs, currency) {
  const said = materialsIn(went, refs, currency).map((x) =>
    x.cost === null
      ? labels[`${x.kind}Unknown`]
      : format(labels[`${x.kind}Cost`], { amount: priv(formatMoney(x.cost, currency)) }),
  );
  return said.length ? `(${said.join(", ")})` : "";
}
