// <g-inserts-page>: Models › Other people's (#/inserts) – inserts by others. A link pasted in (Printables, MakerWorld or
// a shop's product page) adds one; the right-click item on a shop's tab does too (what it read waits in chrome.storage
// and is added here). Tabs by status, a search, a tile each: its photo, where it's from, its game, its status and its
// filament or price.
import { Component, format } from '../../../../core/ui/component/component.js';
import { state } from '../../../../app/state.js';
import { rs } from '../../../../app/reactive-state.js';
import { iv, TABS, shown, inserts, addByLink, applyCaptured, statusKey, amountOf, sourceName } from '../../inserts-data.js';
import { kindOf } from '../../insert.js';

export class InsertsPage extends Component {
    static sheets = ['../inserts.css'];
    static css = false;
    static uses = { 'g-models-head': '../../../models/components/modelsHead/modelsHead.js' };
    iv = iv;
    onStorage = null;

    get tabs() {
        const all = Object.values(inserts()).filter(i => !i.trashed);
        return TABS.map(id => ({ id, label: this.labels[`tab_${id}`], count: id === 'all' ? all.length : all.filter(i => i.status === id).length }));
    }

    get cards() {
        return shown().map(ins => {
            const kind = kindOf(ins);
            const pic = ins.images?.[0];
            return {
                id: ins.id,
                href: `#/insert/${encodeURIComponent(ins.id)}`,
                title: ins.title || this.labels.untitled,
                style: pic ? `background-image: url("${pic}")` : '',
                source: sourceName(ins),
                sourceCls: `badge site-${ins.source}`,
                by: ins.author || '',
                game: ins.gameName || this.labels.noGame,
                status: this.labels[statusKey(kind, ins.status)] || ins.status,
                statusCls: ins.status === 'have' ? 'badge st-ok' : ins.status === 'ordered' ? 'badge st-accent' : 'badge st-muted',
                amount: amountOf(ins),
            };
        });
    }

    get nothingYet() {
        return !Object.values(inserts()).some(i => !i.trashed);
    }

    get addText() {
        return iv.adding ? this.labels.adding : this.labels.add;
    }

    /** "+ Insert by someone else" on a game's Insert tab: the next one added is for that game. */
    get addForText() {
        const g = iv.addFor && rs.bgg.items[iv.addFor];
        return g ? format(this.labels.addFor, { name: g.name }) : '';
    }

    get noFolder() {
        return !state.insertsRoot;
    }

    connectedCallback() {
        // what the right-click item read on a shop's tab: added now, and as more comes while the page is open
        this.onStorage = (ch, area) => area === 'local' && Object.keys(ch).some(k => k.startsWith('insertCaptured:') && ch[k].newValue) && this.takeCaptured();
        chrome.storage.onChanged.addListener(this.onStorage);
        this.takeCaptured();
    }

    disconnectedCallback() {
        chrome.storage.onChanged.removeListener(this.onStorage);
    }

    typeLink(e) {
        iv.link = e.currentTarget.value;
        iv.error = '';
    }

    linkKey(e) {
        if (e.key === 'Enter') this.add();
    }

    async add() {
        const id = await addByLink();
        if (id) location.hash = `#/insert/${encodeURIComponent(id)}`;
    }

    clearAddFor() {
        iv.addFor = '';
    }

    pickTab(e) {
        iv.tab = e.detail;
    }

    search(e) {
        iv.q = e.currentTarget.value;
    }

    async takeCaptured() {
        const id = await applyCaptured();
        if (id) location.hash = `#/insert/${encodeURIComponent(id)}`;
    }
}
