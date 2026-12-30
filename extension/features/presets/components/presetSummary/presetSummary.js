// <g-preset-summary>: what the last update of your 3MFs did – what changed in each, the filament before and after, what
// failed – with Restore for each one whose copy was kept. Its state: ../../presets-data.js pr.last.
import { Component, format } from '../../../../core/ui/component/component.js';
import { confirmModal, toast } from '../../../../core/ui/dom.js';
import { outcome, pr, restore } from '../../presets-data.js';

const grams = n => `${n < 10 ? Math.round(n * 10) / 10 : Math.round(n)} g`;

export class PresetSummary extends Component {
    static uses = { 'g-preset-changes': '../presetChanges/presetChanges.js' };
    opened = '';
    restoring = '';
    onKey = null;

    get rows() {
        const { labels } = this;
        return pr.last.rows.map(r => {
            const { after, errors } = r.restored ? { after: null, errors: [] } : outcome(r);
            const by = r.before !== null && after !== null ? after - r.before : null;
            return {
                r,
                key: r.key,
                href: `#/model/${r.id}`,
                open: this.opened === r.key,
                arrow: this.opened === r.key ? '▾' : '▸',
                count: format(labels.settings, { n: r.changes.filter(c => !c.added).length }),
                before: r.before === null ? this.labels.notSliced : grams(r.before),
                after: after === null ? '–' : grams(after),
                diff: by === null ? '' : Math.abs(by) < 0.5 ? labels.noDiff : `${by > 0 ? '+' : '−'}${grams(Math.abs(by))}`,
                note: r.restored ? labels.restored : '',
                error: r.error || (errors.length ? format(labels.sliceError, { error: errors[0] }) : ''),
                canRestore: r.backup && !this.restoring,
            };
        });
    }

    get heading() {
        return format(this.labels.heading, { n: pr.last.rows.filter(r => !r.error).length });
    }

    get updatedAt() {
        return new Date(pr.last.at).toLocaleString();
    }

    connectedCallback() {
        this.onKey = e => e.key === 'Escape' && this.close();
        document.addEventListener('keydown', this.onKey);
    }

    disconnectedCallback() {
        document.removeEventListener('keydown', this.onKey);
    }

    close() {
        pr.showLast = false;
    }

    toggleRow(e, { x }) {
        this.opened = x.open ? '' : x.key;
    }

    async restoreRow(e, { x }) {
        const { labels } = this;
        this.restoring = x.key;
        try {
            if ((await restore(x.r)) !== 'changed') return;
            const text = format(labels.changedText, { name: x.r.name });
            if (await confirmModal(text, { title: labels.changedHead, ok: labels.restore, cancel: labels.cancel })) await restore(x.r, { changed: true });
        } catch (err) {
            toast(err.message, 'error');
        } finally {
            this.restoring = '';
        }
    }
}
