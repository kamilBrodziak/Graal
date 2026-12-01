// <g-check-list items={list} heading={text} look="error" onpick={handler} ondismiss={handler}>: a box of things to
// look at, each a link to where it is (`items`: [{ key, text, where? }], `where` a grey note after it). Picking one
// fires `pick` (detail: the item). look: "error" (red, with × firing `dismiss`: what a publish still needs), "soft"
// (yellow, folded to its heading: what would go out in English). Hidden when the list is empty.
import { Component, prop } from '../../core/ui/component/component.js';

export class CheckList extends Component {
    items = prop([]);
    heading = prop('');
    look = prop('soft');

    get showError() {
        return !!this.items?.length && this.look === 'error';
    }

    get showSoft() {
        return !!this.items?.length && this.look !== 'error';
    }

    pick(e, { it }) {
        this.dispatch('pick', it);
    }

    dismiss() {
        this.dispatch('dismiss');
    }
}
