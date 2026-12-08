// <g-model-site-files>: which files each site has – "Compare with the sites" lists what an update would upload
// (changed, new, moved) and what's only on the site; "Mark as on …" records the folder's files as the site's (from then
// on updates compare by content).
import { Component, format } from '../../../../core/ui/component/component.js';
import { toRaw } from '../../../../core/vendor/reactivity.js';
import { toast, fmtDate } from '../../../../core/ui/dom.js';
import { state } from '../../../../app/state.js';
import { mp, siteName } from '../../model-data.js';
import { busy } from '../../../../core/async.js';

const GROUPS = ['stl', 'threeMf', 'photos'];

export class ModelSiteFiles extends Component {
    static sheets = ['../model.css'];
    busy = false;
    results = null;

    get sites() {
        return ['printables', 'makerworld'].filter(x => mp.model.published?.[x]?.url);
    }

    get none() {
        return !this.sites.length;
    }

    get button() {
        return this.busy ? this.labels.reading : this.results ? this.labels.again : this.labels.compare;
    }

    async compare() {
        try {
            await busy(this, 'busy', () => this.readSites());
        } catch (err) {
            toast(err.message, 'error');
        }
    }

    /** Each site's files against the model's: what an update would change. */
    async readSites() {
        const { previewUpdate } = await import('../../../publish/job.js');
        const out = [];
        for (const site of this.sites) {
            const name = siteName(site);
            const { plan, manifest } = await previewUpdate(state, site, toRaw(mp.model));
            const had = mp.model.published[site].files;
            const lines = [];
            if (plan.source === 'none') lines.push(plan.warning);
            else
                for (const g of GROUPS) {
                    const d = plan.groups[g];
                    if (!d) continue;
                    const label = this.labels[`g_${g}`];
                    if (d.changed.length)
                        lines.push(
                            format(this.labels.changed, {
                                label,
                                site: name,
                                files: d.changed.map(p => ((d.sameSize || []).includes(p) ? format(this.labels.sameSize, { file: p }) : p)).join(', '),
                            })
                        );
                    if (d.added.length) lines.push(format(this.labels.added, { label, files: d.added.join(', ') }));
                    for (const m of d.moved || []) lines.push(format(this.labels.moved, { label, file: m.name, from: m.from || this.labels.top, to: m.to || this.labels.top, site: name }));
                    if (d.removed.length) lines.push(format(this.labels.removed, { label, site: name, files: d.removed.join(', ') }));
                }
            out.push({
                site,
                name,
                dot: `sdot ${site}`,
                source: plan.source === 'hash' ? format(this.labels.exact, { date: fmtDate(had?.at) }) : plan.source === 'site' ? this.labels.fromSite : '',
                lines: lines.map((text, key) => ({ key, text })),
                manifest,
                markLabel: format(this.labels.mark, { site: name }),
                markHint: format(this.labels.markHint, { site: name }),
            });
        }
        this.results = out;
    }

    mark(e, { r }) {
        mp.model.published[r.site].files = { ...r.manifest, at: new Date().toISOString() };
        toast(format(this.labels.marked, { site: r.name }));
        this.compare();
    }
}
