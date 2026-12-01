// The app's data as components see it (docs/component-framework.md): reactive proxies over the objects state.js holds
// (and JsonFile saves), so a component re-renders when something it read changes, wherever the change was made.
// Writes through the proxies change the same raw objects; JsonFile gets the raw ones (toRaw), never proxies.
//
// Totals, filters and stats run on the raw data (pure modules, one lookup index per batch of renders) and so track
// nothing: they read `dataVersion`, bumped after any change to bgg.json's data or the settings (a deep watch), and
// by bumpData() after a change made on the raw objects (a save's merge, reloadBgg, new exchange rates).
import { reactive, ref, watch, toRaw } from '../core/vendor/reactivity.js';
import { state } from './state.js';

export const dataVersion = ref(0);
/** Something changed that the watch can't see (raw data): derived values (costs, problems) are worked out again. */
export const bumpData = () => dataVersion.value++;

let watching = null;
/** The deep watch over bgg + settings, (re)started when state.js holds other objects (another config folder). */
function watchData() {
    if (watching?.bgg === state.bgg && watching?.settings === state.settings) return;
    watching?.stop();
    let queued = false;
    const stop = watch([reactive(state.bgg), reactive(state.settings)], bumpData, {
        deep: true,
        // one bump per burst of changes (the watch runs synchronously by default in this package)
        scheduler: (job, first) => {
            if (first) return job();
            if (queued) return;
            queued = true;
            queueMicrotask(() => {
                queued = false;
                job();
            });
        },
    });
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
};

/** An object as components should hold it (reactive); other values as they are. */
export const live = x => (x !== null && typeof x === 'object' ? reactive(x) : x);
/** An array for the saved data: its items raw (arrays built from reactive ones hold proxies). */
export const plain = arr => arr.map(x => toRaw(x));
/** The same object, proxy or not. */
export const same = (a, b) => a != null && toRaw(a) === toRaw(b);
export { toRaw };
