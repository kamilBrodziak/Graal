// <g-sync-button>: the sidebar's ↻ Sync; its tooltip says when it last ran. The click is app.js's (what it runs and shows).
import { Component, format } from '../../../core/ui/component/component.js';
import { rs, dataVersion } from '../../reactive-state.js';

export class SyncButton extends Component {
    static sheets = ['../foot.css'];
    static css = false;

    /** "Last synced: 30 Nov, 15:40", then what it does. */
    get hint() {
        void dataVersion.value; // Sync writes its time on the raw settings
        const at = rs.settings.lastSync;
        const when = at && new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        return `${when ? format(this.labels.lastSynced, { at: when }) : this.labels.notSynced}\n${this.labels.hint}`;
    }
}
