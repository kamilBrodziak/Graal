// <g-model-strip>: where the model is published, a tile per site – Printables and MakerWorld with their numbers as the
// last Sync read them (downloads, likes, makes / prints, and views (Printables) or collections (MakerWorld), each with
// "+N" since the Sync before), and a small one for the forum. Each says whether the site's copy is up to date, behind
// your edits, or what a publish there still needs.
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { mp, checkFor, siteName } from '../../model-data.js';
import { modifiedAt } from '../../published.js';
import { statsOf, since } from '../../stats.js';
import { num } from '../../models-data.js';

const SITES = ['printables', 'makerworld', 'forum'];
const SHOW = { printables: ['downloads', 'likes', 'makes', 'views'], makerworld: ['downloads', 'likes', 'makes', 'collections'], forum: [] };
const time = iso => Date.parse(iso || '') || 0;

export class ModelStrip extends Component {
    get cols() {
        mp.rev;
        const m = mp.model;
        return SITES.map(site => {
            const p = m.published?.[site];
            const s = statsOf(m, site);
            const name = siteName(site);
            return {
                id: site,
                cls: `col ${site}`,
                name,
                dot: p?.url ? `sdot ${site}` : 'sdot',
                url: p?.url || '',
                openHint: format(this.labels.openOn, { site: name }),
                ...this.stateOf(site),
                has: !!s && SHOW[site].length > 0,
                waiting: !!p?.url && !s && SHOW[site].length > 0,
                cells: SHOW[site].map(k => {
                    const d = since(m, site, k);
                    return { id: k, v: s && typeof s[k] === 'number' ? num(s[k]) : '–', label: this.labels[`${site === 'makerworld' && k === 'makes' ? 'prints' : k}`], plus: d ? `+${num(d)}` : '' };
                }),
            };
        });
    }

    /** Up to date, behind your edits (the forum has no "updated" date to compare), what a publish still needs, or not there. */
    stateOf(site) {
        const m = mp.model;
        const p = m.published?.[site];
        const todo = checkFor(site).length;
        const at = p?.updated || p?.date;
        if (p?.url && site !== 'forum' && time(modifiedAt(m)) > time(at)) return { st: 'st w', text: format(this.labels.behind, { edited: fmtDate(modifiedAt(m)), updated: fmtDate(at) }) };
        if (todo) return { st: 'st w', text: format(todo === 1 ? this.labels.toFixOne : this.labels.toFix, { n: todo }) };
        if (p?.url) return { st: 'st ok', text: format(this.labels.upToDate, { date: fmtDate(at) }) };
        return { st: 'st', text: this.labels.notPublished };
    }
}
