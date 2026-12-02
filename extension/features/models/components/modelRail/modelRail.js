// <g-model-rail>: the model page's left column – the cover, the form's tabs (and Statistics), on Description the
// outline of its sections (the one you're on marked, the ones off for this model struck through, the sites each shows
// on – pick one to bring it up in the form), and Find a setting (any label, heading or item on every tab: Ctrl+K).
// Where the model is published is in the strip above the form (<g-model-strip>).
import { Component } from '../../../../core/ui/component/component.js';
import { flash } from '../../../../core/ui/tabs.js';
import { deepAll } from '../../../../core/ui/marks.js';
import { searchByName } from '../../../../core/search.js';
import { showsOn } from '../../template.js';
import { thumbOf, thumbs } from '../../models-data.js';
import { mp, ui, TABS, template, sectionHeading, pickSection } from '../../model-data.js';

const SITE_IDS = ['printables', 'makerworld', 'forum'];

/** The tab an element is on: the nearest data-tab above it, across shadow roots. */
function tabOf(el) {
    for (let n = el; n; n = n.parentElement || n.getRootNode()?.host) if (n.dataset?.tab) return n.dataset.tab;
    return '';
}

export class ModelRail extends Component {
    static sheets = ['../model.css'];
    ui = ui;

    get thumb() {
        mp.rev;
        return thumbOf(mp.model.id);
    }

    get tabs() {
        return TABS.map(id => ({ id, label: this.labels[`tab_${id}`] }));
    }

    get onDescription() {
        return ui.tab === 'description';
    }

    get outline() {
        mp.rev;
        return template().sections.map(sec => {
            const off = !!mp.model.sections?.[sec.id]?.off;
            return {
                id: sec.id,
                name: sec.kind === 'updates' ? this.labels.updates : sectionHeading(sec),
                hint: off ? this.labels.offHere : '',
                cls: { oi: true, on: sec.id === mp.sec, off },
                dots: SITE_IDS.map(site => ({ key: site, cls: showsOn(sec, site) ? `sdot ${site}` : 'sdot' })),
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

    pickFound(e) {
        const it = e.detail;
        ui.tab = it.tab;
        requestAnimationFrame(() => flash(it.target));
    }

    /** Everything Find a setting can find: section headings, field labels, switches, item texts – on every tab. */
    index() {
        const form = this.getRootNode().host?.shadowRoot?.querySelector('.form');
        if (!form) return [];
        const out = [];
        const seen = new Set();
        for (const el of deepAll(form, 'h3, .lab > span:first-child, label.switch, .txt')) {
            let name = (el.textContent || '').replace(/\s+/g, ' ').trim();
            const tab = tabOf(el);
            if (!name || !tab) continue;
            if (name.length > 90) name = `${name.slice(0, 88)}…`;
            const key = `${name}\u0000${tab}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({ name, tab, target: el, where: this.labels[`tab_${tab}`], status: {} });
        }
        return out;
    }
}
