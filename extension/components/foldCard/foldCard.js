// <g-fold-card open={bool} tone="accent" onfold={handler}>: a card that opens – its head row (slot="head") is always
// there, a click on it (not on a link, button or field in it) fires `fold`; under the head the strips that ask or
// warn (slot="bar": <g-confirm-bar>, a list of problems), then the content (the default slot), which the parent shows
// only while open. tone: "accent" (being edited) or "warn" (wants a look). The parent's shadow root styles what it
// puts in the slots. Used by the Orders page's rows, the Plans page's plans and the Log's entries.
import { Component, prop } from '../../core/ui/component/component.js';

const OWN_CLICK = 'a, button, input, select, textarea, label, summary';

export class FoldCard extends Component {
    open = prop(false);
    tone = prop('');

    get cardCls() {
        return ['fold', this.open ? 'open' : '', this.tone || ''].filter(Boolean).join(' ');
    }

    fold(e) {
        if (e.composedPath().some(n => n.matches?.(OWN_CLICK))) return;
        this.dispatch('fold');
    }
}
