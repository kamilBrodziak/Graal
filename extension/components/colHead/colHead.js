// <g-col-head cols={list} sort={id} desc={bool} menu={id}>: a table's column headers – click a name to sort (again: the
// other way), the funnel (or ⋯) opens the column's menu: options to tick, and a from–to range (dates, or numbers).
// `cols`: [{ id, label?, align? ('c' | 'r'), fn? (has a menu), fnOn? (its filter is on), fnTitle?, more? (⋯ instead of the
// funnel), menuTitle?, opts?: [{ value, label, on, count? }], multi? (tick several), range?: { from, to, type? ('date', else
// 'number'), min?, max?, step?, label?,
// problem?: { text, at: ['from' and / or 'to'] } (what's typed can't be) }, menuNote?,
// also?: { id, title, opts } (another filter to tick several of, under the first; its `pick` says that id),
// foot? (Clear / Done) }]; a column without a label is an empty cell. It changes nothing itself: it fires `sort`,
// `menu`, `pick` ({ id, value, on }), `range` ({ id, from, to }), `clear` and `done` (detail: the column's id unless
// said). Its grid comes from the page: --gColHeadCols, --gColHeadGap, --gColHeadPad, --gColHeadRadius,
// --gColHeadBorder, --gColHeadMargin.
// It stays at the top of the window while its list scrolls; its height is --gStickyTop on the page (one list is shown
// at a time), so a table inside the list (an open game's) keeps its own header just under it.
import { Component, prop } from '../../core/ui/component/component.js';
import { markRaw } from '../../core/vendor/reactivity.js';

export class ColHead extends Component {
    cols = prop([]);
    sort = prop('');
    desc = prop(false);
    menu = prop(null);
    resize = null;

    get rows() {
        return (this.cols || []).map(c => {
            const sorted = this.sort === c.id;
            const open = this.menu === c.id && !!c.fn;
            return {
                ...c,
                cls: `th${c.align ? ` ${c.align}` : ''}`,
                sortCls: sorted ? 'on' : '',
                arrow: sorted ? (this.desc ? '↓' : '↑') : '↕',
                fnCls: `fn${c.fnOn ? ' on' : ''}`,
                open,
                inputType: c.multi ? 'checkbox' : 'radio',
                inputName: `col-${c.id}`,
                hasRange: !!c.range,
                rangeType: c.range?.type || 'date',
                rangeLabel: c.range?.label || '',
                rangeProblem: c.range?.problem?.text || '',
                fromBad: c.range?.problem?.at.includes('from') ? 'true' : null,
                toBad: c.range?.problem?.at.includes('to') ? 'true' : null,
            };
        });
    }

    connectedCallback() {
        this.resize = markRaw(new ResizeObserver(() => document.documentElement.style.setProperty('--gStickyTop', `${this.offsetHeight}px`)));
        this.resize.observe(this);
    }

    disconnectedCallback() {
        this.resize?.disconnect();
        document.documentElement.style.removeProperty('--gStickyTop');
    }

    sortBy(e, { c }) {
        this.dispatch('sort', c.id);
    }

    /** the column's <g-popup> opened (its funnel) or closed (a click outside, Esc): the page keeps which one is open */
    menuToggled(e, { c }) {
        if (e.detail) this.dispatch('menu', c.id);
        else if (this.menu === c.id) this.dispatch('done', c.id);
    }

    pick(e, { c, o }) {
        this.dispatch('pick', { id: c.id, value: o.value, on: e.currentTarget.checked });
    }

    pickAlso(e, { c, o }) {
        this.dispatch('pick', { id: c.also.id, value: o.value, on: e.currentTarget.checked });
    }

    setFrom(e, { c }) {
        this.dispatch('range', { id: c.id, from: e.currentTarget.value, to: c.range.to });
    }

    setTo(e, { c }) {
        this.dispatch('range', { id: c.id, from: c.range.from, to: e.currentTarget.value });
    }

    clear(e, { c }) {
        this.dispatch('clear', c.id);
    }

    done(e, { c }) {
        this.dispatch('done', c.id);
    }
}
