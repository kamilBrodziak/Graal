// <g-model-stats>: the model page's Statistics tab – where the model stands among yours (rank by downloads and by
// downloads per month, its share of all your downloads, against your average model, MakerWorld's share), each site's
// numbers with what they mean per month and per 100 downloads, and your models ranked by downloads per month with this
// one in bold. All from the last Sync (no history: "+N" is since the Sync before).
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { state } from '../../../../app/state.js';
import { mp } from '../../model-data.js';
import { num } from '../../models-data.js';
import { statsOf, since, monthsUp, standing, ranking } from '../../stats.js';

const SITES = ['printables', 'makerworld'];

export class ModelStats extends Component {
    static sheets = ['../model.css'];

    get model() {
        mp.rev;
        return mp.model;
    }

    get any() {
        return SITES.some(s => statsOf(this.model, s));
    }

    get none() {
        return this.model.published?.printables?.url || this.model.published?.makerworld?.url ? this.labels.waiting : this.labels.notPublished;
    }

    get standing() {
        const st = standing(this.model, state.models);
        if (!st) return [];
        const m = this.model;
        const pd = statsOf(m, 'printables')?.downloads || 0;
        const wd = statsOf(m, 'makerworld')?.downloads || 0;
        return [
            { key: 'rank', label: this.labels.rank, v: format(this.labels.of, { n: st.rank, of: st.of }) },
            { key: 'rankPm', label: this.labels.rankPerMonth, v: format(this.labels.of, { n: st.rankPerMonth, of: st.of }) },
            { key: 'share', label: this.labels.share, v: `${Math.round(st.share * 100)}%` },
            { key: 'avg', label: this.labels.vsAverage, v: `${st.vsAverage.toFixed(1)}×` },
            ...(pd && wd ? [{ key: 'mw', label: this.labels.mwShare, v: `${Math.round((wd / (pd + wd)) * 100)}%` }] : []),
        ];
    }

    get asOf() {
        const at = SITES.map(s => statsOf(this.model, s)?.at || '')
            .sort()
            .pop();
        return at ? format(this.labels.asOf, { date: fmtDate(at) }) : '';
    }

    get sites() {
        const m = this.model;
        return SITES.map(site => {
            const s = statsOf(m, site);
            const name = this.labels[`site_${site}`];
            if (!s) return { id: site, name, dot: 'sdot', none: format(m.published?.[site]?.url ? this.labels.siteWaiting : this.labels.notOn, { site: name }), rows: [] };
            const row = (key, label, v, plus) => ({ key, label, v, plus: plus ? `+${num(plus)}` : '' });
            const rows = [
                row('dl', this.labels.downloads, num(s.downloads), since(m, site, 'downloads')),
                row('lk', this.labels.likes, num(s.likes), since(m, site, 'likes')),
                row('mk', site === 'printables' ? this.labels.makes : this.labels.prints, num(s.makes), since(m, site, 'makes')),
            ];
            if (site === 'printables' && s.views) rows.push(row('vw', this.labels.views, num(s.views)), row('vr', this.labels.perViews, ((s.downloads / s.views) * 100).toFixed(1)));
            if (site === 'makerworld') {
                if (typeof s.collections === 'number') rows.push(row('co', this.labels.collections, num(s.collections)));
                if (typeof s.boosts === 'number') rows.push(row('bo', this.labels.boosts, num(s.boosts)));
            }
            rows.push(row('pm', this.labels.perMonth, num((s.downloads || 0) / monthsUp(m, site))));
            if (s.downloads) rows.push(row('lr', this.labels.likeRate, ((s.likes / s.downloads) * 100).toFixed(1)));
            return { id: site, name, dot: `sdot ${site}`, up: format(this.labels.monthsUp, { n: Math.round(monthsUp(m, site)) }), rows };
        });
    }

    get rankRows() {
        return ranking(state.models, 'perMonth').map(r => ({ id: r.m.id, name: r.m.title, bySite: r.bySite, value: num(r.value), bold: r.m.id === this.model.id, link: r.m.id !== this.model.id }));
    }

    open(e) {
        location.hash = `#/model/${encodeURIComponent(e.detail)}`;
    }
}
