// <g-settings-backups>: Settings › Backups – the open profile's backups (core/data/backups.js: a ZIP of all its data
// each), newest first: Restore puts the data back as it was then (asked first; what's there now is backed up before
// it, and every Graal tab opens again), Back up now makes one. Read when the tab is shown.
import { Component, format } from '../../../../core/ui/component/component.js';
import { toast } from '../../../../core/ui/dom.js';
import { state, restoreBackup } from '../../../../app/state.js';
import { ui, persist } from '../../settings-data.js';

const WHEN = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' };
const when = at => new Date(at).toLocaleString(undefined, WHEN);
const mb = bytes => (bytes / 1024 / 1024).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export class SettingsBackups extends Component {
    list = [];
    loaded = false;
    asking = '';
    busy = false;

    get rows() {
        return this.list.map(b => ({
            key: b.name,
            when: when(b.at),
            size: format(this.labels.size, { mb: mb(b.size) }),
            kind: b.kind && this.labels[`kind_${b.kind}`],
            kindTitle: b.kind && this.labels[`kindTitle_${b.kind}`],
            asking: this.asking === b.name,
            ask: format(this.labels.ask, { when: when(b.at) }),
        }));
    }

    get none() {
        return this.loaded && !this.list.length;
    }

    get total() {
        return format(this.labels.total, { n: this.list.length, mb: mb(this.list.reduce((sum, b) => sum + b.size, 0)) });
    }

    get points() {
        return [this.labels.pointBefore, this.labels.pointAdded, this.labels.pointKept];
    }

    connectedCallback() {
        this.watch(
            () => ui.tab === 'backups',
            shown => shown && this.read(),
            { now: true }
        );
    }

    async backUp() {
        this.busy = true;
        try {
            await persist.flush();
            const name = await state.store.backupNow();
            toast(name ? this.labels.made : this.labels.nothing);
            await this.read();
        } catch (e) {
            toast(format(this.labels.cantBackUp, { error: e.message }), 'error');
        }
        this.busy = false;
    }

    askRestore(e, { b }) {
        this.asking = b.key;
    }

    cancelRestore() {
        this.asking = '';
    }

    async restoreIt(e, { b }) {
        this.asking = '';
        this.busy = true;
        try {
            await persist.flush();
            await restoreBackup(b.key); // Graal opens again on it
        } catch (err) {
            this.busy = false;
            toast(format(this.labels.cantRestore, { error: err.message }), 'error');
            await this.read();
        }
    }

    async read() {
        try {
            this.list = await state.store.backups();
        } catch (e) {
            toast(format(this.labels.cantRead, { error: e.message }), 'error');
        }
        this.loaded = true;
    }
}
