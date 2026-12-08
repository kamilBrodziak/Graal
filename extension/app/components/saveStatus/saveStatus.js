// <g-save-status>: the sidebar's status line – how the last save went (core/data/autosave.js `saveStatus`): unsaved
// changes, saved at (time), not saved yet and why (a new model without a title, two template sections with one id), or
// a note (publishing's progress). A failed save and a save with news (a new template version) are toasts too. It
// words what autosave.js records, so pages pass it no words.
import { Component, format } from '../../../core/ui/component/component.js';
import { watch } from '../../../core/vendor/reactivity.js';
import { saveStatus } from '../../../core/data/autosave.js';
import { toast } from '../../../core/ui/dom.js';

export class SaveStatus extends Component {
    status = saveStatus;
    stopWatch = null;

    get text() {
        const s = this.status;
        if (s.state === 'unsaved') return this.labels.unsaved;
        if (s.state === 'saved') return format(this.labels.saved, { time: new Date(s.at).toLocaleTimeString() });
        if (s.state === 'blocked') return format(this.labels[`blocked_${s.reason}`] || '', s.values);
        if (s.state === 'note') return s.note;
        return '';
    }

    get lineCls() {
        return this.status.state === 'blocked' ? 'warn' : '';
    }

    connectedCallback() {
        // once per report: a failure, or a save with news
        this.stopWatch = watch(
            () => this.status.seq,
            () => this.announce()
        );
    }

    renderedCallback() {
        this.toggleAttribute('hidden', !this.text);
    }

    disconnectedCallback() {
        this.stopWatch?.();
    }

    announce() {
        const s = this.status;
        if (s.state === 'failed') toast(format(this.labels[s.what ? `cantSave_${s.what}` : 'cantSave'] || this.labels.cantSave, { error: s.error }), 'error');
        else if (s.state === 'saved' && s.reason) toast(format(this.labels[`notice_${s.reason}`] || '', s.values));
    }
}
