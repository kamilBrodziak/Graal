// <g-settings-page>: Settings (#/settings/<tab>) – the version and updates (top right), where they're saved, the rail on the left (the tabs, Find a setting:
// Ctrl+K) and the tab's settings: Folders, Accounts (Printables, MakerWorld, BoardGameGeek), Publishing (the sites'
// pages), Languages (the app's, your texts', each site's), Currencies, Materials, Sync, Features (parts of Graal you
// turn on). Every tab is drawn (the hidden ones too), so Find a setting sees them all. What they share is settings-data.js.
import { Component, format } from '../../../../core/ui/component/component.js';
import { flash } from '../../../../core/ui/tabs.js';
import { formIndex } from '../../../../core/ui/marks.js';
import { searchByName } from '../../../../core/search.js';
import { ui, TABS, setTab } from '../../settings-data.js';

export class SettingsPage extends Component {
    ui = ui;

    get tabs() {
        const folderWarn = !ui.modelsName || ui.modelsInConfig;
        return TABS.map(id => ({ id, label: this.labels[`tab_${id}`], warn: id === 'folders' && folderWarn, title: this.labels[`tabHint_${id}`] }));
    }

    get on() {
        return Object.fromEntries(TABS.map(id => [id, ui.tab === id]));
    }

    get savedIn() {
        return format(this.labels.savedIn, { folder: ui.configName || '–' });
    }

    /** Find a setting: a tab, a section, a field or a switch on any tab. */
    get search() {
        return q => searchByName(this.index(), q, { limit: 12 });
    }

    pickTab(e) {
        setTab(e.detail);
        const top = this.refs.form.getBoundingClientRect().top + scrollY - 20;
        if (scrollY > top) scrollTo({ top: Math.max(0, top) });
    }

    async pickFound(e) {
        const it = e.detail;
        setTab(it.tab);
        await Promise.resolve(); // the tab drawn
        if (it.target) flash(it.target);
    }

    /** Everything Find a setting can find: the tabs, then the sections, field labels and switches on them. */
    index() {
        const tabs = TABS.map(id => ({ name: this.labels[`tab_${id}`], tab: id, target: null, where: this.labels.tabWord }));
        if (!this.refs.form) return tabs;
        const found = formIndex(this.refs.form, '.sec > h3, .lab > span:first-child, label.switch').map(it => ({ ...it, where: this.labels[`tab_${it.tab}`] }));
        return [...tabs, ...found];
    }
}
