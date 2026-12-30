// <g-model-strip>: where the model is published, on one line – each site (a link to it there) with its state: up to date,
// behind your edits, what a publish there still needs; pointing at one says the dates. At the end its downloads and
// likes on all sites together, which open Statistics (the rest of the numbers are there).
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { mp, ui, checkFor, siteName } from '../../model-data.js';
import { modifiedAt } from '../../published.js';
import { statsOf } from '../../stats.js';
import { num } from '../../models-data.js';

const SITES = ['printables', 'makerworld', 'forum'];
const time = iso => Date.parse(iso || '') || 0;

export class ModelStrip extends Component {
    get sites() {
        mp.rev;
        return SITES.map(site => {
            const p = mp.model.published?.[site];
            return { id: site, name: siteName(site), dot: p?.url ? `sdot ${site}` : 'sdot', url: p?.url || '', ...this.stateOf(site) };
        });
    }

    get totals() {
        mp.rev;
        const all = SITES.map(site => statsOf(mp.model, site)).filter(Boolean);
        if (!all.length) return '';
        const sum = key => num(all.reduce((n, s) => n + (s[key] || 0), 0));
        return format(this.labels.totals, { downloads: sum('downloads'), likes: sum('likes') });
    }

    openStats() {
        ui.tab = 'stats';
    }

    /** Up to date, behind your edits (the forum has no "updated" date to compare), what a publish still needs, or not there. */
    stateOf(site) {
        const m = mp.model;
        const p = m.published?.[site];
        const todo = checkFor(site).length;
        const at = p?.updated || p?.date;
        const updated = fmtDate(at);
        if (p?.url && site !== 'forum' && time(modifiedAt(m)) > time(at))
            return { cls: 'badge warn', state: this.labels.behind, hint: format(this.labels.behindHint, { edited: fmtDate(modifiedAt(m)), updated }) };
        if (todo) return { cls: 'badge warn', state: format(this.labels.toFix, { n: todo }), hint: format(this.labels.toFixHint, { site: siteName(site) }) };
        if (p?.url) return { cls: 'ok', state: this.labels.upToDate, hint: format(this.labels.upToDateHint, { date: updated }) };
        return { cls: 'muted', state: this.labels.notPublished, hint: '' };
    }
}
