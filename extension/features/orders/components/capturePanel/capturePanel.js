// <g-capture-panel panel={p}>: the capture panel's review on a shop's page – the profile's warning, "Teach the reader"
// (what your corrections suggest: This shop / All shops), "Why?" (how the reader read the page: each decision and
// the rule behind it), then the order as a receipt (<g-order-receipt>). capture/capture.js makes `panel` and does
// the work (reading, saving, teaching) through panel.hooks.
import { Component, prop, format } from '../../../../core/ui/component/component.js';

const STAGES = ['rules', 'rows', 'item', 'summary', 'fixup', 'date'];
const FIELDS = ['products', 'total', 'shipping', 'tax', 'discount', 'date'];

export class CapturePanel extends Component {
    static sheets = ['../orders.css'];
    panel = prop();

    get problem() {
        if (this.panel.noIndex) return this.labels.noIndex;
        if (this.panel.failed) return format(this.labels.couldNotRead, { error: this.panel.failed });
        return this.panel.error || '';
    }

    get sugs() {
        return this.panel.sugs || [];
    }

    get shopOnlyTitle() {
        return format(this.labels.thisShopTitle, { host: this.panel.host });
    }

    /** which of the order's values came from the profile, by their label, or from the default reader */
    get readingNote() {
        const p = this.panel;
        const L = this.labels;
        if (!p.used) return p.site ? format(L.defaultWithSite, { site: p.site }) : L.defaultReader;
        const by = k => FIELDS.filter(f => p.used[f] === k).map(f => L[`field_${f}`]);
        const parts = [
            by('profile').length && format(L.fromProfile, { fields: by('profile').join(', ') }),
            by('label').length && format(L.byLabel, { fields: by('label').join(', ') }),
            by('default').length && format(L.byDefault, { fields: by('default').join(', ') }),
        ].filter(Boolean);
        return `${p.layout}: ${parts.join(' · ')}`;
    }

    /** "2 parts of this page are left out" */
    get leftOut() {
        const n = (this.panel.exclusions?.list || []).filter(x => x.block).length;
        return n ? format(this.labels.leftOut, { n }) : '';
    }

    get groups() {
        const steps = this.panel.trace?.steps || [];
        const L = this.labels;
        const out = [];
        for (const stage of [...STAGES, ...new Set(steps.map(s => s.stage).filter(s => !STAGES.includes(s)))]) {
            const mine = steps.filter(s => s.stage === stage);
            if (!mine.length) continue;
            out.push({
                stage,
                title: L[`stage_${stage}`] || stage,
                steps: mine.map((s, k) => ({ key: k, what: s.what, rule: s.rule ? `${s.rule}${s.phrase ? ` "${s.phrase}"` : ''}` : '', text: s.text || '' })),
            });
        }
        return out;
    }

    learnShop(e, { x }) {
        this.panel.hooks.learn(x, true);
    }

    learnAll(e, { x }) {
        this.panel.hooks.learn(x, false);
    }

    dismiss(e, { x }) {
        this.panel.hooks.dismiss(x.id);
    }

    showLeftOut() {
        this.panel.hooks.editProfile();
    }

    closeWhy() {
        this.panel.why = false;
    }
}
