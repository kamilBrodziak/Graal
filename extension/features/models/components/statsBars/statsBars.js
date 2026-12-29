// <g-stats-bars rows={list} name-head={text} bar-head={text}>: a list of names, each with a bar split by site and its
// figure – the Statistics tab's rankings and groups, the model page's place among your models. `rows`:
// [{ id, name, bySite: { printables?, makerworld? }, value (shown), bold?, link? }]. scale="share": every bar is the
// whole width, split by the sites' shares, with a mark at half. A linked name fires `pick` (detail: its id).
import { Component, prop } from '../../../../core/ui/component/component.js';
import { STAT_SITES } from '../../stats.js';
import { SITE_COLOR } from '../../models-data.js';

export class StatsBars extends Component {
    rows = prop([]);
    nameHead = prop('');
    barHead = prop('');
    scale = prop('max');
    accent = prop(false);

    get shareCls() {
        return this.scale === 'share' ? 'bars share' : 'bars';
    }

    get lines() {
        const rows = this.rows || [];
        const sum = r => STAT_SITES.reduce((a, s) => a + (r.bySite?.[s] || 0), 0);
        const max = Math.max(1, ...rows.map(sum));
        return rows.map(r => {
            const whole = this.scale === 'share' ? sum(r) || 1 : max;
            const parts = STAT_SITES.filter(s => r.bySite?.[s] > 0).map(s => ({
                site: s,
                style: { width: `${(r.bySite[s] / whole) * 100}%`, background: this.accent ? 'var(--color-accent)' : SITE_COLOR[s] },
            }));
            return { ...r, parts, nameCls: [r.bold ? 'me' : '', r.link ? 'link' : ''].filter(Boolean).join(' ') };
        });
    }

    pick(e, { r }) {
        if (r.link) this.dispatch('pick', r.id);
    }
}
