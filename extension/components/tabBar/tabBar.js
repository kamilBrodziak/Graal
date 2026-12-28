// <g-tab-bar tabs={list} active={id} look="boxed" onpick={handler}>: a row of tabs, one of them on. `tabs`:
// [{ id, label, count?, warn?, title? }] (a count shows after the label, small). Picking one fires `pick` (detail: its
// id). look: "boxed" (a page's tabs: .ftabs), "underline" (tabs inside something: Games' inner tabs, the preview's),
// "pills" (a small segmented switch: languages, filters), "rail" (a vertical list: the model page's sections).
// Pills and underline tabs stay on one row: those that don't fit are in a menu at its end (⋯); the one that's on is
// always in the row.
import { Component, prop } from '../../core/ui/component/component.js';
import { markRaw } from '../../core/vendor/reactivity.js';

const BAR = { boxed: 'ftabs', underline: 'itabs', pills: 'seg', rail: 'vtabs' };
const ONE_ROW = ['pills', 'underline'];
/** room kept for the ⋯ button */
const MORE = 36;

export class TabBar extends Component {
    tabs = prop([]);
    active = prop('');
    look = prop('boxed');
    /** ids of the tabs that don't fit (in the menu) */
    over = [];
    resize = null;

    get barCls() {
        return BAR[this.look] || BAR.boxed;
    }

    get rows() {
        return (this.tabs || []).map(t => ({
            ...t,
            cls: [t.id === this.active ? 'on' : '', t.warn ? 'warn' : '', this.over.includes(t.id) ? 'off' : ''].filter(Boolean).join(' '),
            selected: t.id === this.active ? 'true' : 'false',
            hasCount: t.count !== undefined && t.count !== null && t.count !== '',
        }));
    }

    get more() {
        return this.rows.filter(t => this.over.includes(t.id));
    }

    connectedCallback() {
        this.resize = markRaw(new ResizeObserver(() => this.fit()));
        this.resize.observe(this);
    }

    renderedCallback() {
        this.fit();
    }

    disconnectedCallback() {
        this.resize?.disconnect();
    }

    pick(e, { t }) {
        this.dispatch('pick', t.id);
    }

    /** Works out which tabs fit in the row: measured with all of them shown, before the browser paints. */
    fit() {
        const bar = this.refs.bar;
        const room = this.getBoundingClientRect().width;
        if (!bar || !room || !ONE_ROW.includes(this.look)) return;
        bar.classList.add('measuring');
        const gap = parseFloat(getComputedStyle(bar).columnGap) || 0;
        const widths = [...bar.querySelectorAll(':scope > [role="tab"]')].map(b => b.getBoundingClientRect().width + gap);
        bar.classList.remove('measuring');
        const ids = (this.tabs || []).map(t => t.id);
        const edges = bar.offsetWidth - bar.clientWidth;
        const all = widths.reduce((a, b) => a + b, edges - gap);
        // the width the whole row wants: a bar sized by its content grows back when there's room again
        this.refs.full.style.width = `${Math.ceil(all)}px`;
        let over = [];
        if (all > room + 1) {
            const on = ids.indexOf(this.active);
            let left = room - edges - MORE - (widths[on] || 0);
            const cut = ids.findIndex((id, i) => i !== on && (left -= widths[i]) < 0);
            over = cut < 0 ? [] : ids.filter((id, i) => i >= cut && i !== on);
        }
        if (over.join('\n') !== this.over.join('\n')) this.over = over;
    }
}
