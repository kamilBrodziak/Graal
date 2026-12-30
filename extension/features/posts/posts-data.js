// Posts · what the Posts page (#/stats/posts) and Buy › Want to buy share: the view state (month or year, which one, the
// place), what you picked and Graal keeps (settings.json: the parts ticked `postParts`, `postPrices`, each place's
// language `postLangs`), and the post itself, written from your data each time it's shown. Nothing of a post is saved.
import { reactive } from "../../core/vendor/reactivity.js";
import { LANGS, BASE } from "../../core/lang.js";
import { state, saveSettings, gameNames, siteLang, priceConverter } from "../../app/state.js";
import { rs, dataVersion, features } from "../../app/reactive-state.js";
import { bggSync } from "../../app/bgg-sync.js";
import { indexed } from "../games/lookup.js";
import { playList } from "../stats/play-figures.js";
import { figures, currency } from "../stats/stats-data.js";
import { offerShown } from "../sell/sell-data.js";
import { salesOf } from "../sell/stock.js";
import { periodScope, wantScope } from "./scope.js";
import { wanted } from "./figures.js";
import { renderPost } from "./render.js";
import { periods, usualPeriod, partsOf } from "./period.js";

export const view = reactive({
  /** "month" or "year" */
  kind: "month",
  /** the period picked of each kind ("": the usual one) */
  picked: { month: "", year: "" },
  place: "forum",
});

/* ---------- the period ---------- */

const offers = () => Object.values(rs.sell.offers || {}).filter(offerShown);
const purchaseDates = () => figures().purchases.map((p) => p.date);

/** Every date a summary could be about. */
const dates = () => [
  ...purchaseDates(),
  ...playList(state.bgg).map((p) => p.date),
  ...(features().sell ? offers().flatMap((o) => salesOf(o).map((s) => String(s.at || ""))) : []),
];

/** The periods to pick from, newest first. */
export const periodList = () => (dataVersion.value, periods(view.kind, dates()));
export const period = () => view.picked[view.kind] || usualPeriod(view.kind);

/* ---------- what's in it ---------- */

/** A part whose data is in a part of Graal that's off isn't offered, nor plays that can't be read. */
const PART_ON = {
  bought: (f) => f.orders,
  sold: (f) => f.sell,
  played: () => !playsUnread() || bggSync(),
  waiting: () => true,
};

/** The parts the period can have, each ticked or not: [{ id, on, only }] (only: there's nothing else to tick). */
export function parts() {
  const f = features();
  const ids = partsOf(view.kind, period()).filter((id) => PART_ON[id](f));
  const only = ids.length === 1;
  return ids.map((id) => ({ id, on: only || rs.settings.postParts?.[id] === true, only }));
}

export function setPart(id, on) {
  rs.settings.postParts = { ...rs.settings.postParts, [id]: on };
  saveSettings();
}

/** Prices can be shown: Orders & prices or Selling is on, and privacy isn't. */
export const canPrice = () => (features().orders || features().sell) && !features().privacy;
export const showPrices = () => canPrice() && rs.settings.postPrices === true;
export function setPrices(on) {
  rs.settings.postPrices = on;
  saveSettings();
}

/** The plays were never read from BGG (↻ Sync reads them). */
export const playsUnread = () => (dataVersion.value, !state.bgg.plays);

/* ---------- where it goes ---------- */

/** The language a place's posts are in: the one you picked, else the forum's (Settings › Languages) – BGG's: English. */
export function placeLang(place) {
  const own = rs.settings.postLangs?.[place];
  if (own && LANGS.some((l) => l.id === own)) return own;
  return place === "bgg" ? BASE : siteLang("forum");
}

export function setPlaceLang(place, lang) {
  rs.settings.postLangs = { ...rs.settings.postLangs, [place]: lang };
  saveSettings();
}

/* ---------- the post ---------- */

/** How many games the want to buy post lists. */
export const wantCount = () => (dataVersion.value, wanted(state.bgg).reduce((a, g) => a + g.items.length, 0));

/** A kind's post for the place picked, in its language. @param {"month" | "year" | "want"} kind */
export function post(kind) {
  dataVersion.value;
  const place = view.place;
  const lang = placeLang(place);
  const conv = priceConverter();
  const opts = {
    lang,
    site: place,
    names: gameNames(lang),
    currency: currency(),
    convert: (a, from, to, date) => conv(a, from, to, date).value,
  };
  const db = state.bgg;
  const scope =
    kind === "want"
      ? wantScope({ db }, opts)
      : indexed(db, () =>
          periodScope(
            {
              db,
              offers: offers(),
              plays: playList(db),
              purchases: figures().purchases,
              orders: features().orders,
            },
            {
              period: period(),
              parts: parts()
                .filter((p) => p.on)
                .map((p) => p.id),
              prices: showPrices(),
            },
            opts,
          ),
        );
  return renderPost(state.postTemplates[kind], scope, { place, lang });
}
