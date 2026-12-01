// <g-model-strip>: the model's numbers on Printables and MakerWorld as the last Sync read them – downloads, likes,
// makes (prints), and views (Printables) or collections (MakerWorld) – each with "+N" since the Sync before.
import { Component, format } from '../../../../core/ui/component/component.js';
import { mp } from '../../model-data.js';
import { statsOf, since } from '../../stats.js';
import { num } from '../../models-data.js';

const SHOW = { printables: ['downloads', 'likes', 'makes', 'views'], makerworld: ['downloads', 'likes', 'makes', 'collections'] };

export class ModelStrip extends Component {
    get cols() {
        mp.rev;
        const m = mp.model;
        return Object.keys(SHOW).map(site => {
            const p = m.published?.[site];
            const s = statsOf(m, site);
            return {
                id: site,
                name: this.labels[`site_${site}`],
                dot: `sdot ${site}`,
                url: p?.url || '',
                has: !!s,
                empty: p?.url ? this.labels.waiting : format(this.labels.notOn, { site: this.labels[`site_${site}`] }),
                cells: SHOW[site].map(k => {
                    const d = since(m, site, k);
                    return { id: k, v: s && typeof s[k] === 'number' ? num(s[k]) : '–', label: this.labels[`${site === 'makerworld' && k === 'makes' ? 'prints' : k}`], plus: d ? `+${num(d)}` : '' };
                }),
            };
        });
    }
}
