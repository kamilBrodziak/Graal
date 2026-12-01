// <g-model-rail>: the model page's left column – the cover, the form's tabs (and Statistics), Find a setting (any
// label, heading or item on every tab: Ctrl+K), and the sites: on each, whether its copy is up to date, behind your
// edits or what a publish there still needs; the template version (Upgrade when there's a newer one).
import { Component, format } from '../../../../core/ui/component/component.js';
import { h, fmtDate } from '../../../../core/ui/dom.js';
import { suggestInput } from '../../../../core/ui/suggest.js';
import { flash } from '../../../../core/ui/tabs.js';
import { deepAll } from '../../../../core/ui/marks.js';
import { searchByName } from '../../../../core/search.js';
import { latestTemplate } from '../../../../app/state.js';
import { modifiedAt } from '../../published.js';
import { thumbOf, thumbs } from '../../models-data.js';
import { mp, ui, TABS, checkFor, siteName, upgradeToLatest } from '../../model-data.js';

const SITES = ['printables', 'makerworld', 'forum'];
const time = iso => Date.parse(iso || '') || 0;

/** The tab an element is on: the nearest data-tab above it, across shadow roots. */
function tabOf(el) {
    for (let n = el; n; n = n.parentElement || n.getRootNode()?.host) if (n.dataset?.tab) return n.dataset.tab;
    return '';
}

export class ModelRail extends Component {
    static sheets = ['../model.css'];
    ui = ui;
    find = null;

    get thumb() {
        mp.rev;
        return thumbOf(mp.model.id);
    }

    get tabs() {
        return TABS.map(id => ({ id, label: this.labels[`tab_${id}`] }));
    }

    get sites() {
        mp.rev;
        const m = mp.model;
        return SITES.map(site => {
            const p = m.published?.[site];
            const todo = checkFor(site).length;
            const behind = p?.url && site !== 'forum' && time(modifiedAt(m)) > time(p.updated || p.date);
            let state = { cls: 'st', text: this.labels.notPublished };
            if (p?.url && behind) state = { cls: 'st w', text: format(this.labels.behind, { edited: fmtDate(modifiedAt(m)), updated: fmtDate(p.updated || p.date) }) };
            else if (todo) state = { cls: 'st w', text: format(todo === 1 ? this.labels.toFixOne : this.labels.toFix, { n: todo }) };
            else if (p?.url) state = { cls: 'st ok', text: format(this.labels.upToDate, { date: fmtDate(p.updated || p.date) }) };
            return { id: site, name: siteName(site), url: p?.url || '', dot: p?.url ? `sdot ${site}` : 'sdot', ...state, openHint: format(this.labels.openOn, { site: siteName(site) }) };
        });
    }

    get templateLine() {
        return format(this.labels.template, { v: mp.model.templateVersion });
    }

    get outdated() {
        return mp.model.templateVersion !== latestTemplate().version;
    }

    get templateCls() {
        return this.outdated ? 'st w' : 'st';
    }

    get templateNote() {
        return this.outdated ? format(this.labels.latestIs, { v: latestTemplate().version }) : this.labels.latest;
    }

    connectedCallback() {
        thumbs.delete(mp.model.id); // the cover may have changed
        // Ctrl+K (⌘K): Find a setting
        this.listen(document, 'keydown', e => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && this.find) {
                e.preventDefault();
                this.find.input.focus();
                this.find.input.select();
            }
        });
    }

    renderedCallback() {
        if (this.find || !this.refs.find) return;
        this.find = suggestInput({
            placeholder: this.labels.find,
            find: q => (q.trim() ? searchByName(this.index(), q, { limit: 12 }) : []),
            meta: it => h('span.badge', it.where),
            onPick: it => {
                ui.tab = it.tab;
                this.find.input.value = '';
                this.find.input.blur();
                requestAnimationFrame(() => flash(it.target));
            },
        });
        this.find.el.classList.add('find');
        this.refs.find.append(this.find.el);
    }

    pickTab(e) {
        ui.tab = e.detail;
        const top = this.getBoundingClientRect().top + scrollY - 20;
        if (scrollY > top) scrollTo({ top: Math.max(0, top) });
    }

    upgrade() {
        upgradeToLatest();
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
