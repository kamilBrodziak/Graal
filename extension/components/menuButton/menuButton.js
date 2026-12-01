// <g-menu-button items={list} hint={text}>: a small button ("+" unless label="…") that opens a list to pick one of
// `items` ([{ key, name }]) – a combobox without the text field. Picking one fires a `pick` event (detail: its key):
// onpick={handler}. A click elsewhere or Esc closes it. Hidden when there's nothing to pick. align="right": the list
// opens leftwards (a button at a row's end).
import { Component, prop } from '../../core/ui/component/component.js';

export class MenuButton extends Component {
    items = prop([]);
    label = prop('+');
    hint = prop('');
    align = prop('left');
    open = false;

    get menuCls() {
        return this.align === 'right' ? 'menu right' : 'menu';
    }

    get none() {
        return !this.items?.length;
    }

    constructor() {
        super();
        this.listen(document, 'click', e => {
            if (this.open && !e.composedPath().includes(this)) this.open = false;
        });
        this.listen(document, 'keydown', e => {
            if (e.key === 'Escape') this.open = false;
        });
    }

    toggle() {
        this.open = !this.open;
    }

    pick(e, { it }) {
        this.open = false;
        this.dispatch('pick', it.key);
    }
}
