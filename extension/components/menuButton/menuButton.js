// <g-menu-button items={list} hint={text}>: a small button ("+" unless label="…") that opens a list to pick one of
// `items` ([{ key, name, sub?, danger?, dot? }]: `sub` a second, grey line; `dot` a colour shown before the name) – a
// combobox without the text field. Picking one fires a `pick` event (detail: its key): onpick={handler}. A click
// elsewhere or Esc closes it. Hidden when there's nothing to pick. align="right": the list opens leftwards (a button
// at a row's end). look: "add" (a small "+"), "button" (a normal button), "primary" (the page's main action), "icon".
import { Component, prop } from '../../core/ui/component/component.js';

export class MenuButton extends Component {
    items = prop([]);
    label = prop('+');
    hint = prop('');
    align = prop('left');
    look = prop('add');
    heading = prop('');
    open = false;

    get menuCls() {
        return this.align === 'right' ? 'menu right' : 'menu';
    }

    get btnCls() {
        return { add: 'add', button: 'plain', primary: 'primary', icon: 'icon' }[this.look] || 'add';
    }

    get none() {
        return !this.items?.length;
    }

    get rows() {
        return (this.items || []).map(it => ({ ...it, cls: it.danger ? 'danger' : '', dotStyle: it.dot ? { background: it.dot } : null }));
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
