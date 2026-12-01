// <g-tab-bar tabs={list} active={id} look="boxed" onpick={handler}>: a row of tabs, one of them on. `tabs`:
// [{ id, label, count?, warn?, title? }] (a count shows after the label, small). Picking one fires `pick` (detail: its
// id). look: "boxed" (a page's tabs: .ftabs), "underline" (tabs inside something: Games' inner tabs, the preview's),
// "pills" (a small segmented switch: languages, filters), "rail" (a vertical list: the model page's sections).
import { Component, prop } from '../../core/ui/component/component.js';

const BAR = { boxed: 'ftabs', underline: 'itabs', pills: 'seg', rail: 'vtabs' };

export class TabBar extends Component {
    tabs = prop([]);
    active = prop('');
    look = prop('boxed');

    get barCls() {
        return BAR[this.look] || BAR.boxed;
    }

    get rows() {
        return (this.tabs || []).map(t => ({
            ...t,
            cls: [t.id === this.active ? 'on' : '', t.warn ? 'warn' : ''].filter(Boolean).join(' '),
            selected: t.id === this.active ? 'true' : 'false',
            hasCount: t.count !== undefined && t.count !== null && t.count !== '',
        }));
    }

    pick(e, { t }) {
        this.dispatch('pick', t.id);
    }
}
