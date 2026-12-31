// The app's data as components see it (docs/component-framework.md): reactive proxies over the objects state.js holds
// (and JsonFile saves), so a component re-renders when something it read changes, wherever the change was made.
// Writes through the proxies change the same raw objects; JsonFile gets the raw ones (toRaw), never proxies.
//
// Totals, filters and stats run on the raw data (pure modules, one lookup index per batch of renders) and so track
// nothing: they read `dataVersion`, bumped after any change to bgg.json's data or the settings (a deep watch), and
// by bumpData() after a change made on the raw objects (a save's merge, reloadBgg, new exchange rates).
import { reactive, ref, toRaw } from '../core/vendor/reactivity.js';
import { watchBurst } from '../core/data/autosave.js';
import { state } from './state.js';
import { featuresOf, masked } from './features.js';

export const dataVersion = ref(0);
/** Something changed that the watch can't see (raw data): derived values (costs, problems) are worked out again. */
export const bumpData = () => dataVersion.value++;

let watching = null;
/** The deep watch over bgg + settings, (re)started when state.js holds other objects (another config folder). */
function watchData() {
    if (watching?.bgg === state.bgg && watching?.settings === state.settings) return;
    watching?.stop();
    // one bump per burst of changes
    const stop = watchBurst([reactive(state.bgg), reactive(state.settings)], bumpData);
    watching = { bgg: state.bgg, settings: state.settings, stop };
}

/** bgg.json's data (with orders) and the settings, reactive. Read them here, never state.bgg, in components. */
export const rs = {
    get bgg() {
        watchData();
        return reactive(state.bgg);
    },
    get settings() {
        watchData();
        return reactive(state.settings);
    },
    /** portals.json: your changes to the sale portals (features/sell/portals.js portalList merges them) */
    get portals() {
        return reactive(state.portals);
    },
    /** delivery.json: your changes to the carriers (features/sell/delivery.js carrierList) */
    get delivery() {
        return reactive(state.delivery);
    },
    /** sell.json: your sell offers (features/sell/offers.js) */
    get sell() {
        return reactive(state.sell);
    },
    /** earnings.json: sales without an offer, tips (features/earnings/book.js) */
    get earnings() {
        return reactive(state.earnings);
    },
    /** inserts.json: other people's inserts (features/inserts/insert.js) */
    get inserts() {
        return reactive(state.inserts);
    },
};

/** Settings › Features as components read them (app/features.js): a switch flipped draws again what it hides. */
export const features = () => featuresOf(rs.settings);
/** A price, a total or an order link's text as shown: hidden while privacy is on. */
export const priv = text => masked(rs.settings, text);

/** An object as components should hold it (reactive); other values as they are. */
export const live = x => (x !== null && typeof x === 'object' ? reactive(x) : x);
/** An array for the saved data: its items raw (arrays built from reactive ones hold proxies). */
export const plain = arr => arr.map(x => toRaw(x));
/** The same object, proxy or not. */
export const same = (a, b) => a != null && toRaw(a) === toRaw(b);
export { toRaw };
