// <g-settings-sync>: Settings › Sync – how often ↻ Sync runs by itself (when the app opens and it's due:
// features/sync/sync-schedule.js) and when it last ran.
import { Component, format } from '../../../../core/ui/component/component.js';
import { rs } from '../../../../app/reactive-state.js';
import { persist } from '../../settings-data.js';

const EVERY = ['manual', 'week', 'month'];

export class SettingsSync extends Component {
    static css = false;

    get every() {
        return rs.settings.syncEvery || 'manual';
    }

    get options() {
        return EVERY.map(id => ({ id, label: this.labels[`every_${id}`] }));
    }

    get lastSync() {
        const at = rs.settings.lastSync;
        if (!at) return this.labels.never;
        return format(this.labels.last, { at: new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) });
    }

    setEvery(e) {
        rs.settings.syncEvery = e.currentTarget.value;
        persist();
    }
}
