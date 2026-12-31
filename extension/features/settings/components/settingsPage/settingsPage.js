// <g-settings-page>: Settings (#/settings/<tab>) – the version and updates (top right), where they're saved, the rail on the left (the tabs, Find a setting:
// Ctrl+K) and the tab's settings: Features (the parts of Graal you turn on – first, as they decide which of the other
// tabs and settings show), Look (light / dark), Folders, Accounts (Printables, MakerWorld, BoardGameGeek), Publishing (the sites' pages),
// Languages (the app's, your texts', each site's), Portals, Delivery, Currencies, Materials, Sync, Backups. Every tab shown is drawn (the
// hidden ones too), so Find a setting sees them all. The Log (<g-log-page>) opens from the button at the bottom
// of the rail. What they share is settings-data.js.
import { Component, format } from '../../../../core/ui/component/component.js';
import { flash } from '../../../../core/ui/tabs.js';
import { formIndex } from '../../../../core/ui/marks.js';
import { searchByName } from '../../../../core/search.js';
import { ui, TABS, LOG, setTab, shownTabs } from '../../settings-data.js';
import { waiting } from '../../../log/log-data.js';

export class SettingsPage extends Component {
    static uses = { 'g-log-page': '../../../log/components/logPage/logPage.js' };
    ui = ui;
    waiting = waiting;

    get tabs() {
        const folderWarn = !ui.modelsName || ui.modelsInConfig;
        return shownTabs().map(id => ({ id, label: this.labels[`tab_${id}`], warn: id === 'folders' && folderWarn, title: this.labels[`tabHint_${id}`] }));
    }

    get on() {
        return Object.fromEntries([...TABS, LOG].map(id => [id, ui.tab === id]));
    }

    /** The tabs drawn: the ones whose feature is on (Find a setting finds only those). */
    get shown() {
        const shown = shownTabs();
        return Object.fromEntries(TABS.map(id => [id, shown.includes(id)]));
    }

    get logCls() {
        return this.on.log ? 'log on' : 'log';
    }

    get savedIn() {
        return format(this.labels.savedIn, { folder: ui.profile ? `${ui.rootName}/profiles/${ui.profile}` : '–' });
    }

    /** Find a setting: a tab, a section, a field or a switch on any tab. */
    get search() {
        return q => searchByName(this.index(), q, { limit: 12 });
    }

    async pickTab(e) {
        setTab(e.detail);
        await Promise.resolve(); // the tab drawn (the form is hidden while the Log shows)
        const top = this.refs.form.getBoundingClientRect().top + scrollY - 20;
        if (scrollY > top) scrollTo({ top: Math.max(0, top) });
    }

    openLog() {
        setTab(LOG);
        scrollTo({ top: 0 });
    }

    async pickFound(e) {
        const it = e.detail;
        setTab(it.tab);
        await Promise.resolve(); // the tab drawn
        if (it.target) flash(it.target);
    }

    /** Everything Find a setting can find: the tabs, then the sections, field labels and switches on them. */
    index() {
        const tabs = shownTabs().map(id => ({ name: this.labels[`tab_${id}`], tab: id, target: null, where: this.labels.tabWord }));
        if (!this.refs.form) return tabs;
        const found = formIndex(this.refs.form, '.sec > h3, .lab > span:first-child, label.switch').map(it => ({ ...it, where: this.labels[`tab_${it.tab}`] }));
        return [...tabs, ...found];
    }
}
