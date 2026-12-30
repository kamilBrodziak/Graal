// <g-preset-dialog>: before your 3MFs are updated with your presets – each 3MF that's different from them and how, what to
// leave as it is, presets your slicer doesn't have, and Update. Its state: ../../presets-data.js pr.rows.
import { Component, format } from '../../../../core/ui/component/component.js';
import { rs } from '../../../../app/reactive-state.js';
import { changesIn, closePreview, pr, runUpdate } from '../../presets-data.js';

export class PresetDialog extends Component {
    static uses = { 'g-preset-pick': '../presetPick/presetPick.js', 'g-preset-map': '../presetMap/presetMap.js', 'g-preset-changes': '../presetChanges/presetChanges.js' };
    opened = '';
    slicing = true;
    starting = false;
    onKey = null;

    get rows() {
        const { labels } = this;
        return (pr.rows || []).map(r => {
            const n = r.changes.filter(c => c.on && !c.added).length;
            return {
                r,
                key: r.key,
                on: r.on && changesIn(r),
                idle: !changesIn(r) && !r.changes.length,
                open: this.opened === r.key,
                arrow: this.opened === r.key ? '▾' : '▸',
                sub: [r.name, ...r.renamed.map(x => `${x.from} → ${x.to}`)].join(' · '),
                count: format(labels.settings, { n }),
                clash: r.clash ? labels[`clash_${r.clash}`] : '',
                left: r.left ? format(labels.left, { n: r.left }) : '',
            };
        });
    }

    get none() {
        return !this.rows.length;
    }

    get sameNote() {
        return pr.same ? format(this.labels.same, { n: pr.same }) : '';
    }

    get missing() {
        return pr.used.some(u => u.kind === 'filament' && !u.found);
    }

    get picked() {
        return (pr.rows || []).filter(r => r.on && changesIn(r)).length;
    }

    get all() {
        return (pr.rows || []).every(r => r.on);
    }

    get updateText() {
        return format(this.labels.update, { n: this.picked });
    }

    get blocked() {
        return !this.picked || this.starting || pr.busy;
    }

    get backupNote() {
        return rs.settings.presetBackup === false ? this.labels.noBackup : this.labels.backup;
    }

    connectedCallback() {
        this.onKey = e => e.key === 'Escape' && this.cancel();
        document.addEventListener('keydown', this.onKey);
    }

    disconnectedCallback() {
        document.removeEventListener('keydown', this.onKey);
    }

    cancel() {
        if (!this.starting) closePreview();
    }

    pickAll(e) {
        for (const r of pr.rows) r.on = e.currentTarget.checked;
    }

    pickRow(e, { x }) {
        x.r.on = e.currentTarget.checked;
    }

    toggleRow(e, { x }) {
        this.opened = x.open ? '' : x.key;
    }

    setSlicing(e) {
        this.slicing = e.currentTarget.checked;
    }

    async update() {
        this.starting = true;
        try {
            await runUpdate(this.slicing);
        } finally {
            this.starting = false;
        }
    }
}
