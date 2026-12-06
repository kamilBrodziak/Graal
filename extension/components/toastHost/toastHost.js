// <g-toast-host>: the short note at the bottom of the page after an action ("Saved", "Copied…"), red for a failure.
// toast() (core/ui/dom.js) adds one to the page the first time it's called and sets the note it shows (toastNote):
// the latest only; it fades out when its time is up.
import { Component } from '../../core/ui/component/component.js';
import { toastNote } from '../../core/ui/dom.js';

export class ToastHost extends Component {
    note = toastNote;

    get toastCls() {
        return this.note.shown ? `show ${this.note.kind}` : this.note.kind;
    }
}
