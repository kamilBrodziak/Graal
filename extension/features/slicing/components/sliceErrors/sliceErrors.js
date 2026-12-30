// <g-slice-errors items={models} last>: what the slicer said about the 3MFs of these models it couldn't slice, with Copy.
// last: only the last run's models (the Models page), until it's closed.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { toast } from '../../../../core/ui/dom.js';
import { sl, failuresOf } from '../../slicing.js';

export class SliceErrors extends Component {
    items = prop([]);
    last = prop(false);

    get failures() {
        if (this.last && sl.running) return [];
        const models = this.last ? this.items.filter(m => sl.ids.includes(m.id)) : this.items;
        return failuresOf(models).map(f => ({
            ...f,
            key: `${f.id}|${f.file}`,
            href: `#/model/${f.id}`,
            where: this.last ? `${f.model}: ${f.file}` : f.file,
            lines: f.errors.map((e, i) => ({ key: i, text: e.plate ? format(this.labels.plate, { n: e.plate, error: e.text }) : e.text })),
            partly: !!(f.grams || f.total),
        }));
    }

    get problem() {
        return sl.running || !(this.last || this.items.some(m => sl.ids.includes(m.id))) ? '' : sl.problem;
    }

    get shown() {
        return !!(this.problem || this.failures.length);
    }

    get heading() {
        return this.failures.length ? format(this.labels.couldnt, { n: this.failures.length }) : this.labels.stoppedEarly;
    }

    async copy() {
        const text = this.failures.map(f =>
            [`${f.model} – ${f.file}${f.slicer ? ` (${f.slicer})` : ''}`, ...f.lines.map(l => `  ${l.text}`), ...(f.log ? [f.log.replace(/^/gm, '    ')] : [])].join('\n')
        );
        try {
            await navigator.clipboard.writeText([this.problem, ...text].filter(Boolean).join('\n\n'));
            toast(this.labels.copied);
        } catch (err) {
            toast(err.message, 'error');
        }
    }

    close() {
        Object.assign(sl, { ids: [], problem: '' });
    }
}
