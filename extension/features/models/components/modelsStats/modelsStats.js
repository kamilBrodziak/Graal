// <g-models-stats>: the Models page's Statistics tab – your models' totals on Printables and MakerWorld as Sync last
// read them (the sites give no history: "+N" is the change since the Sync before), filtered by the year they went up
// and the sites; your models ranked by any figure, which site does better for models on both, downloads by game and
// by year, and the sites compared per model.
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { lib, models, num, SITE_COLOR } from '../../models-data.js';
import { STAT_SITES, BOTH, ONLY, RANKS, entries, years, sum, ranking, versus, groups, perSite, yearOn } from '../../stats.js';

const TILES = [...BOTH, 'views', 'collections', 'boosts'];
const TOP = 12;

export class ModelsStats extends Component {
    lib = lib;
    showAll = false;

    get filter() {
        return { sites: lib.sites === 'both' ? STAT_SITES : [lib.sites], year: lib.year };
    }

    get empty() {
        return !entries(models()).length;
    }

    get yearTabs() {
        return [{ id: 'all', label: this.labels.anyTime }, ...years(models()).map(y => ({ id: y, label: y }))];
    }

    get siteTabs() {
        return ['both', ...STAT_SITES].map(id => ({ id, label: this.labels[`sites_${id}`] }));
    }

    get asOf() {
        let at = '';
        let prev = '';
        for (const m of models())
            for (const site of STAT_SITES) {
                const p = m.published?.[site];
                at = [at, p?.stats?.at || ''].sort().pop();
                prev = [prev, p?.statsPrev?.at || ''].sort().pop();
            }
        if (!at) return '';
        return prev ? format(this.labels.asOfPrev, { date: fmtDate(at), prev: fmtDate(prev) }) : format(this.labels.asOf, { date: fmtDate(at) });
    }

    get tiles() {
        const f = this.filter;
        const both = lib.sites === 'both';
        return TILES.map(k => {
            const only = ONLY[k];
            const sites = only ? f.sites.filter(s => s === only) : f.sites;
            const t = sum(models(), k, { ...f, sites });
            const tile = { id: k, k: this.labels[`count_${k}`], v: sites.length && t.has ? num(t.total) : '–', note: t.change ? `+${num(t.change)}` : '', noteCls: 'up' };
            if (only) return { ...tile, s: this.labels[`only_${only}`] };
            if (!both || !t.total) return { ...tile, s: this.labels[`sites_${lib.sites}`] };
            const share = s => Math.round(((t.bySite[s] || 0) / t.total) * 100);
            return {
                ...tile,
                bar: STAT_SITES.map(s => ({ w: share(s), color: SITE_COLOR[s], hint: `${this.labels[`sites_${s}`]} ${num(t.bySite[s] || 0)}` })),
                s: format(this.labels.shares, { p: share('printables'), w: share('makerworld') }),
            };
        });
    }

    get ranks() {
        return RANKS.map(id => ({ id, label: this.labels[`rank_${id}`] }));
    }

    get rankHead() {
        return this.labels[`rank_${lib.rank}`];
    }

    get rateRank() {
        return lib.rank === 'likeRate';
    }

    get ranked() {
        return ranking(models(), lib.rank, this.filter).filter(r => r.value > 0);
    }

    get rankRows() {
        const list = this.showAll ? this.ranked : this.ranked.slice(0, TOP);
        return list.map(r => ({
            id: r.m.id,
            name: r.m.title,
            link: true,
            bySite: this.rateRank ? { printables: r.value } : r.bySite,
            value: this.rateRank ? r.value.toFixed(1) : num(r.value),
        }));
    }

    get more() {
        return !this.showAll && this.ranked.length > TOP;
    }

    get moreLabel() {
        return format(this.labels.showAll, { n: this.ranked.length });
    }

    get vs() {
        return versus(models(), { year: lib.year });
    }

    get versusNote() {
        const v = this.vs;
        return v.rows.length ? format(this.labels.versusNote, { n: v.rows.length, share: Math.round((1 - v.share) * 100) }) : this.labels.versusNone;
    }

    get versusRows() {
        return this.vs.rows.map(r => ({ id: r.m.id, name: r.m.title, link: true, bySite: { printables: r.printables, makerworld: r.makerworld }, value: `${Math.round(r.share * 100)}%` }));
    }

    get gameRows() {
        return groups(models(), m => m.game || '–', this.filter).map(g => ({ id: g.key, name: `${g.key} · ${g.models.size}`, bySite: g.bySite, value: num(g.value) }));
    }

    get yearRows() {
        return groups(models(), (m, site) => yearOn(m, site), this.filter, 'key').map(g => ({ id: g.key, name: `${g.key} · ${g.models.size}`, bySite: g.bySite, value: num(g.value) }));
    }

    get compareRows() {
        const ps = perSite(models(), { year: lib.year });
        const row = (id, fmt) => ({ id, label: this.labels[`cmp_${id}`], p: fmt(ps.printables[id]), w: fmt(ps.makerworld[id]) });
        const rate = n => (n ? n.toFixed(1) : '–');
        return [row('models', String), row('perModel', num), row('perModelMonth', num), row('likeRate', rate), row('makeRate', rate)];
    }

    pickYear(e) {
        lib.year = e.detail;
    }

    pickSites(e) {
        lib.sites = e.detail;
    }

    setRank(e) {
        lib.rank = e.currentTarget.value;
    }

    expand() {
        this.showAll = true;
    }

    open(e) {
        location.hash = `#/model/${encodeURIComponent(e.detail)}`;
    }
}
