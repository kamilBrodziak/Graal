// <g-model-rail>: the model page's left column – the cover, the form's tabs (and Statistics), on Description the
// outline of its sections (the one you're on marked, the ones off for this model struck through, the sites each shows
// on – pick one to bring it up in the form), and Find a setting (any label, heading or item on every tab: Ctrl+K).
// Where the model is published is on the line above the form (<g-model-strip>).
import { Component } from '../../../../core/ui/component/component.js';
import { flash } from '../../../../core/ui/tabs.js';
import { formIndex } from '../../../../core/ui/marks.js';
import { searchByName } from '../../../../core/search.js';
import { modelShows, modelSectionOn, ownSection, templateChanged } from '../../sections/render.js';
import { thumbOf, thumbs } from '../../models-data.js';
import { mp, ui, TABS, template, pickSection, openFields } from '../../model-data.js';

const SITE_IDS = ['printables', 'makerworld', 'forum'];

export class ModelRail extends Component {
    static sheets = ['../model.css'];
    ui = ui;

    get thumb() {
        mp.rev;
        return thumbOf(mp.model.id);
    }

    /** The tabs up to Description: its sections' outline goes right under it, then the other tabs. */
    get tabsUpToSections() {
        return this.tabsOf(TABS.slice(0, TABS.indexOf('description') + 1));
    }

    get tabsAfterSections() {
        return this.tabsOf(TABS.slice(TABS.indexOf('description') + 1));
    }

    get onDescription() {
        return ui.tab === 'description';
    }

    get outline() {
        mp.rev;
        return template().sections.map(sec => {
            const off = !modelShows(mp.model, sec);
            const own = !!ownSection(mp.model, sec.id);
            const changed = templateChanged(mp.model, sec);
            return {
                id: sec.id,
                name: sec.name || sec.id,
                hint: [off ? this.labels.offHere : '', changed ? this.labels.templateChanged : own ? this.labels.ownText : ''].filter(Boolean).join(' · '),
                cls: { oi: true, on: sec.id === mp.sec, off, own, changed },
                dots: SITE_IDS.map(site => ({ key: site, cls: modelSectionOn(mp.model, sec, site) ? `sdot ${site}` : 'sdot' })),
            };
        });
    }

    /** Find a setting: any label, heading or item on every tab. */
    get search() {
        return q => searchByName(this.index(), q, { limit: 12 });
    }

    connectedCallback() {
        thumbs.delete(mp.model.id); // the cover may have changed
    }

    pickTab(e) {
        ui.tab = e.detail;
        const top = this.getBoundingClientRect().top + scrollY - 20;
        if (scrollY > top) scrollTo({ top: Math.max(0, top) });
    }

    pick(e, { o }) {
        pickSection(o.id, { scroll: true });
    }

    async pickFound(e) {
        const it = e.detail;
        ui.tab = it.tab;
        if (it.target.closest('.fields') || it.target.getRootNode().host?.localName !== 'g-model-section') openFields(it.target);
        await Promise.resolve(); // the tab drawn
        flash(it.target);
    }

    /** Everything Find a setting can find: section headings, field labels, switches, item texts – on every tab. */
    index() {
        const page = this.getRootNode().host?.shadowRoot;
        const form = page?.querySelector('.form');
        if (!form) return [];
        // the note is above the tabs
        const note = page.querySelector('.note');
        const above = note ? [{ name: this.labels.note, tab: ui.tab, target: note, where: '', status: {} }] : [];
        const inTabs = formIndex(form, 'h3, .lab > span:first-child, label.switch, .txt, [data-find]').map(it => ({ ...it, where: this.labels[`tab_${it.tab}`], status: {} }));
        return [...above, ...inTabs];
    }

    tabsOf(ids) {
        return ids.map(id => ({ id, label: this.labels[`tab_${id}`] }));
    }
}
