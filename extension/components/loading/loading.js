// <g-loading text={t} progress={p}>: covers the window while Graal does something that mustn't be interrupted
// (saving many files one after another): clicks and keys don't reach the page, and leaving the page asks first. Put
// it on the page with g:if while the work runs; `progress` ("12 / 37") says how far it got.
import { Component, prop } from '../../core/ui/component/component.js';

export class Loading extends Component {
    text = prop('');
    progress = prop('');
    onKey = null;
    onLeave = null;

    get message() {
        return this.text || this.labels.working;
    }

    connectedCallback() {
        this.onKey = e => {
            e.preventDefault();
            e.stopPropagation();
        };
        this.onLeave = e => {
            e.preventDefault();
            e.returnValue = '';
        };
        window.addEventListener('keydown', this.onKey, true);
        window.addEventListener('beforeunload', this.onLeave);
    }

    disconnectedCallback() {
        window.removeEventListener('keydown', this.onKey, true);
        window.removeEventListener('beforeunload', this.onLeave);
    }
}
