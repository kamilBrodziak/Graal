// <g-confirm-dialog text={t} heading={h} ok={label} cancel={label} danger>: asks before something that can't be
// undone (removing an entry…) – the app's own dialog over the page, not the browser's confirm(). The confirm button
// has the focus (Enter); Esc, × and Cancel say no. Fires `answer` with true / false. confirmModal() (core/ui/dom.js)
// puts one on the page and waits for it; a question about one row asks with <g-confirm-bar> instead.
import { Component, prop } from '../../core/ui/component/component.js';

export class ConfirmDialog extends Component {
    text = prop('');
    heading = prop('');
    ok = prop('');
    cancel = prop('');
    danger = prop(true);
    focused = false;
    onKey = null;

    get headingText() {
        return this.heading || this.labels.areYouSure;
    }

    get okText() {
        return this.ok || this.labels.remove;
    }

    get cancelText() {
        return this.cancel || this.labels.cancel;
    }

    get okCls() {
        return this.danger === false ? 'primary' : 'primary danger';
    }

    connectedCallback() {
        this.onKey = e => e.key === 'Escape' && this.answer(false);
        document.addEventListener('keydown', this.onKey);
    }

    renderedCallback() {
        if (this.focused || !this.refs.ok) return;
        this.focused = true;
        this.refs.ok.focus();
    }

    disconnectedCallback() {
        document.removeEventListener('keydown', this.onKey);
    }

    sayNo() {
        this.answer(false);
    }

    sayYes() {
        this.answer(true);
    }

    answer(yes) {
        document.removeEventListener('keydown', this.onKey);
        this.dispatch('answer', yes);
    }
}
