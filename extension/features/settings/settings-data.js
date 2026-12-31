// Settings page (#/settings/<tab>) · what its components share: the tab shown (in the address, so a link opens it),
// the folders (state.js holds their handles, not reactive), saving. The settings themselves are rs.settings
// (app/reactive-state.js): a component changes them there and calls persist().
import { reactive } from '../../core/vendor/reactivity.js';
import { autosave } from '../../core/data/autosave.js';
import { state, saveSettings, savePortals, saveDelivery, writeGamesIndex, modelsRootIsConfig } from '../../app/state.js';
import { rs, features } from '../../app/reactive-state.js';
import { applyLanguages } from '../../app/settings.js';
import { loadLog } from '../log/log-data.js';

// Features first: what's turned on there decides which of the others show (TAB_ON)
export const TABS = ['features', 'look', 'folders', 'accounts', 'publish', 'languages', 'portals', 'delivery', 'prices', 'materials', 'sync', 'backups'];
/** The Log is here too, on a button of its own under the tabs (features/log). */
export const LOG = 'log';
/** The tabs only some features have (app/features.js); the rest always show. */
const TAB_ON = {
    publish: f => f.myModels,
    portals: f => f.sell,
    delivery: f => f.sell,
    prices: f => f.orders || f.sell,
};
/** A tab shown with the features turned on now. */
export const tabOn = id => TAB_ON[id]?.(features()) ?? true;
/** The tabs shown, in their order. */
export const shownTabs = () => TABS.filter(tabOn);

// kept while the app is open: the tab; the Graal folder's and the profile's names, the models folder's (and the models folder set inside the config folder: a mistake)
export const ui = reactive({ tab: 'features', rootName: '', profile: '', modelsName: '', modelsInConfig: false, insertsName: '' });

/** The page opens: on the tab the address names (else the one you were on). */
export function openSettings(tab) {
    if (tab === LOG || TABS.includes(tab)) ui.tab = tab;
    if (!tabOn(ui.tab)) ui.tab = 'features';
    history.replaceState(null, '', `#/settings/${ui.tab}`);
    if (ui.tab === LOG) loadLog();
    refreshFolders();
}

/** Another tab: the address follows (no page change, so nothing redraws). */
export function setTab(tab) {
    ui.tab = tab;
    if (tab === LOG) loadLog();
    history.replaceState(null, '', `#/settings/${tab}`);
}

export async function refreshFolders() {
    ui.rootName = state.rootHandle?.name || '';
    ui.profile = state.profile;
    ui.modelsName = state.modelsRoot?.name || '';
    ui.modelsInConfig = await modelsRootIsConfig();
    ui.insertsName = state.insertsRoot?.name || '';
}

/** The languages changed: they're offered everywhere, and a site whose language went gets English. */
export const languagesChanged = () => applyLanguages(rs.settings);

/** Save the settings (a burst of changes once); the order-capture panel gets the currencies and languages. */
export const persist = autosave(
    async () => {
        await saveSettings();
        writeGamesIndex();
    },
    { delay: 300 }
);

/** Save delivery.json (Settings › Delivery: your changes to the carriers, your own ones). */
export const persistDelivery = autosave(() => saveDelivery(), { delay: 300, what: 'delivery' });

/** Save portals.json (Settings › Portals: your changes to the sale portals, your own portals). */
export const persistPortals = autosave(() => savePortals(), { delay: 300, what: 'portals' });
