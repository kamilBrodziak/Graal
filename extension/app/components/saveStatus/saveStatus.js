// <g-save-status>: how the last save went, beside Graal's name in the sidebar (core/data/autosave.js `saveStatus`): a
// mark for saving and saved (when: its tooltip); in words why it isn't saved yet (a new model without a title, two
// template sections with one id) or a note (publishing's progress) – in the narrow sidebar the mark, the rest on hover.
// A failed save and a save with news (a new template version) are toasts too. It words what autosave.js records, so
// pages pass it no words.
import { Component, format } from '../../../core/ui/component/component.js';
import { watch } from '../../../core/vendor/reactivity.js';
import { saveStatus } from '../../../core/data/autosave.js';
import { toast } from '../../../core/ui/dom.js';

const MARKS = { unsaved: '…', saved: '✓', blocked: '⚠', note: '↻' };

export class SaveStatus extends Component {
    status = saveStatus;
    stopWatch = null;

    get text() {
        const s = this.status;
        if (s.state === 'unsaved') return this.labels.unsaved;
        if (s.state === 'saved') return this.labels.saved;
        if (s.state === 'blocked') return format(this.labels[`blocked_${s.reason}`] || '', s.values);
        if (s.state === 'note') return s.note;
        return '';
    }

    get mark() {
        return MARKS[this.status.state] || '';
    }

    /** The words beside the mark: only what you'd want to read (why it isn't saved, publishing's progress). */
    get line() {
        return ['blocked', 'note'].includes(this.status.state) ? this.text : '';
    }

    get hint() {
        const s = this.status;
        return s.state === 'saved' ? format(this.labels.savedAt, { time: new Date(s.at).toLocaleTimeString() }) : this.text;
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
        this.classList.toggle('long', !!this.line);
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
