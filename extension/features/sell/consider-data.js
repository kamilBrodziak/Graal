// Sell › Consider selling, what its components share: your owned games as consider.js scores them (worked out once per
// data version), the formula you set (settings.json `sellFormula`), the games you keep (sell.json `keep`: game id ->
// the day it shows again) and what's open on the page. Prices count only with Orders & prices turned on.
import { reactive } from "../../core/vendor/reactivity.js";
import { autosave } from "../../core/data/autosave.js";
import { todayIso } from "../../core/text.js";
import { state, saveSettings, priceConverter } from "../../app/state.js";
import { rs, dataVersion, features, priv } from "../../app/reactive-state.js";
import { indexed } from "../games/lookup.js";
import { boxOf } from "../games/bgg.js";
import { bundleOfItem, formatMoney, gameCost } from "../games/costs.js";
import { isUnder, standalonesOf } from "../games/family.js";
import {
  FACTORS,
  formulaOf,
  keepUntil,
  PRESETS,
  presetOf,
  profileOf,
  scored,
  shares,
  SUGGEST_FROM,
  suggestCounts,
  suggestions,
  yardsticks,
} from "./consider.js";
import { suggestPrice } from "./offers.js";
import { mainCurrency, offers, persist } from "./sell-data.js";

/** The lists: games you played, games with no play logged (maybe just not logged), games you keep. */
export const LISTS = ["played", "unplayed", "kept"];

export const cv = reactive({
  list: "played",
  /** open rows (game ids) */
  open: new Set(),
});

/* ---------- your games ---------- */

const owned = (/** @type {any} */ it) => !!it.inCollection && !!it.status?.own;

function work(db, prices) {
  const conv = priceConverter();
  const rows = Object.values(db.items)
    .filter((it) => it.type !== "expansion" && owned(it) && !isUnder(db, it, owned))
    .map((item) => {
      const family = [item, ...standalonesOf(db, item.id).filter(owned)];
      const box = boxOf(item);
      return {
        item,
        // what goes with it when it's sold: no sleeves, insert or shipping, they don't come back
        cost: prices ? gameCost(db, item, mainCurrency(), conv, null, owned, { here: owned }).total : 0,
        plays: family.reduce((a, g) => a + (Number(g.numplays) || 0), 0),
        lastPlayed: family.reduce((a, g) => ((g.lastPlayed || "") > a ? g.lastPlayed : a), ""),
        bought: prices ? (bundleOfItem(db, "bgg", item.id)?.paid || item.paid)?.date || "" : "",
        box: box ? box.w * box.l * box.d : 0,
      };
    });
  return { rows, me: profileOf(rows, Object.values(db.plays?.items || {}), db.items, todayIso()) };
}

let memo = { at: "", value: { rows: [], me: null } };

/** Your owned games and what you're like as a player: { rows, me } (consider.js Row, profileOf). */
function games() {
  const prices = features().orders;
  const at = `${dataVersion.value}|${mainCurrency()}|${prices}|${todayIso()}`;
  if (memo.at !== at) memo = { at, value: indexed(state.bgg, () => work(state.bgg, prices)) };
  return memo.value;
}

/** The games with an offer of their own, for sale or sold: decided already. */
const offered = () =>
  new Set(
    Object.values(offers())
      .filter((o) => (o.type || "game") === "game" && o.bggId)
      .map((o) => o.bggId),
  );
const keptOn = (id) => (rs.sell.keep?.[id] || "") > todayIso();

/** Each list's games: { played, unplayed, kept, decided (how many are left out: an offer, or For trade on BGG) }. */
export function lists() {
  const { rows } = games();
  const gone = offered();
  const left = rows.filter((r) => !gone.has(r.item.id) && !r.item.status?.fortrade);
  const free = left.filter((r) => !keptOn(r.item.id));
  return {
    played: free.filter((r) => r.plays > 0),
    unplayed: free.filter((r) => !r.plays),
    kept: left.filter((r) => keptOn(r.item.id)),
    decided: rows.length - left.length,
  };
}

/** The open list, highest score first: { suggested, closest } (the games you keep: all of them, as suggested). */
export function ideas(all = lists()) {
  const f = formula();
  const list = scored(all[cv.list], games().me, f, { orders: features().orders }, todayIso());
  return cv.list === "kept" ? { suggested: list, closest: [] } : suggestions(list, SUGGEST_FROM[f.suggest]);
}
/** How many games of the open list each choice of "Which games to suggest" gives (on Kept: of the ones you played). */
export function reach() {
  const list = lists()[cv.list === "kept" ? "played" : cv.list];
  return suggestCounts(scored(list, games().me, formula(), { orders: features().orders }, todayIso()));
}

/** A long break between a game's plays for you, worked out from your plays (months). */
export const usualBreak = () => games().me.turnMonths;

/* ---------- money ---------- */

export const money = (amount) => priv(formatMoney(Math.round(amount), mainCurrency()));
/** What a game could bring: Settings › Prices' share of what you paid (null: no price, or privacy hides them). */
export const couldBring = (row) => {
  const f = features();
  return f.orders && !f.privacy ? suggestPrice(row.cost, Number(rs.settings.sellShare) || 60) : null;
};

/* ---------- the formula ---------- */

const saveFormula = autosave(saveSettings);

/** The formula in use, complete. */
export const formula = () => formulaOf(rs.settings.sellFormula);
/** The factors of the parts turned on. */
export const factors = () => FACTORS.filter((f) => !f.orders || features().orders);
/** How much of the score each factor decides for the open list's games: { id: percent }. */
export const scoreShares = () => shares(formula(), { orders: features().orders }, cv.list !== "unplayed");
/** Your own numbers behind the factors (consider.js yardsticks). */
export const yours = () => yardsticks(games().me, formula());
export const preset = () => presetOf(formula());

/** Change parts of the formula. @param {Partial<import("./consider.js").Formula>} patch */
export function setFormula(patch) {
  rs.settings.sellFormula = { ...formula(), ...patch };
  saveFormula();
}
export const setLevel = (id, level) => setFormula({ levels: { ...formula().levels, [id]: level } });
export const setRule = (id, value) => setFormula({ rules: { ...formula().rules, [id]: value } });
export const pickPreset = (id) => setFormula({ levels: { ...PRESETS[id] } });
/** Back to how Graal comes. */
export function resetFormula() {
  rs.settings.sellFormula = null;
  saveFormula();
}

/* ---------- Keep ---------- */

/** Keep a game: it isn't suggested for a year. */
export function keep(id) {
  (rs.sell.keep ||= {})[id] = keepUntil(todayIso());
  persist();
}
/** Suggest a kept game again. */
export function unkeep(id) {
  if (rs.sell.keep) delete rs.sell.keep[id];
  persist();
}
export const keptUntil = (id) => rs.sell.keep?.[id] || "";
