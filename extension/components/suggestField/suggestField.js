// <g-suggest-field find={fn} value={text} placeholder={text}>: a search field with suggestions under it. Free text is
// always accepted: picking a suggestion is optional. `find(query)` -> items; `label(item)` -> its text (default:
// item.name); `sub(item)` -> a second line (its name in your language); `meta(item)` -> what follows the name, as
// [{ key, cls, label }] (status badges: games/badges.js). A picture (item.thumbnail)
// shows before the names when any has one; an item's `swatch` (a style: a colour) does too. Picking fires `pick` (detail: the item); free text committed
// (Enter / leaving the field) fires `text`. `focus-first`: focused when it appears; `fkey`: the field's key
// (data-fkey, core/ui/marks.js); `list-end`: the suggestions line up with the field's right edge (a field at the end of
// a bar); `with-foot`: a slot="foot" under the suggestions (a switch on what's suggested), shown without any too. A new `value` shows while you aren't typing in it; refresh() searches again (the parent changed what find()
// returns), focusField() / clearField() for a parent that drives it (Ctrl+K, empty after a pick).
import { Component, prop } from '../../core/ui/component/component.js';

export class SuggestField extends Component {
    find = prop(() => []);
    label = prop(null);
    sub = prop(null);
    meta = prop(null);
    value = prop('');
    placeholder = prop('');
    focusFirst = prop(false);
    fkey = prop('');
    listEnd = prop(false);
    withFoot = prop(false);
    items = [];
    active = -1;
    shown = false;
    // the last picked / committed text, so the change event that follows doesn't commit it again
    picked = null;
    started = false;

    /** with-foot written as a bare attribute or a value */
    get hasFoot() {
        return this.withFoot === '' || !!this.withFoot;
    }

    get listCls() {
        return this.listEnd ? 'suggest end' : 'suggest';
    }

    get rows() {
        return this.items.map((it, i) => ({
            it,
            i,
            // one search's suggestions: free names, settings… not all have an id of their own
            key: i,
            cls: i === this.active ? 'sg active' : 'sg',
            thumb: it.thumbnail || '',
            swatch: it.swatch || '',
            name: this.nameOf(it),
            year: it.year || '',
            sub: this.sub ? this.sub(it) : '',
            meta: this.meta ? this.meta(it) || [] : [],
        }));
    }

    /** Some of the suggestions have a picture: the others keep its place, so the names line up. */
    get pictures() {
        return this.items.some(it => it.thumbnail);
    }

    renderedCallback() {
        const input = this.refs.input;
        if (!this.started) {
            this.started = true;
            input.value = this.value || '';
            this.picked = input.value.trim();
            if (this.fkey) input.dataset.fkey = this.fkey;
            return;
        }
        if (!this.typing() && input.value !== (this.value || '')) input.value = this.value || '';
        if (this.shown) input.parentNode.querySelector('.sg.active')?.scrollIntoView({ block: 'nearest' });
    }

    typed() {
        this.picked = null;
        this.search();
    }

    search() {
        const q = this.refs.input.value;
        this.items = this.find(q) || [];
        this.active = this.items.length && q.trim() ? 0 : -1;
        this.shown = (this.items.length > 0 || this.hasFoot) && this.typing();
    }

    closeList() {
        this.shown = false;
    }

    keys(e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            if (!this.shown) return this.search();
            e.preventDefault();
            const n = this.items.length;
            this.active = (this.active + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
        } else if (e.key === 'Enter') {
            if (this.shown && this.active >= 0) {
                e.preventDefault();
                e.stopImmediatePropagation(); // the parent's own Enter handler (e.g. "Add") must not run too
                this.choose(this.items[this.active]);
            } else {
                this.shown = false;
                this.commit();
            }
        } else if (e.key === 'Escape') this.shown = false;
    }

    /** Enter and the change event on leaving the field would both commit the same text: only the first counts. */
    commit() {
        const v = this.refs.input.value.trim();
        if (v === this.picked) return;
        this.picked = v;
        this.dispatch('text', v);
    }

    // mousedown + preventDefault: the field keeps the focus, so no blur / change happens before the pick
    keepFocus(e) {
        e.preventDefault();
    }

    pickRow(e, { r }) {
        e.preventDefault();
        this.choose(r.it);
    }

    hoverRow(e, { r }) {
        if (r.i !== this.active) this.active = r.i;
    }

    /** Search again (what find() returns changed): the field gets the focus and shows the new suggestions. */
    refresh() {
        this.refs.input?.focus();
        this.search();
    }

    focusField() {
        this.refs.input?.focus();
        this.refs.input?.select();
    }

    clearField() {
        const input = this.refs.input;
        if (!input) return;
        input.value = this.picked = '';
        input.blur();
    }

    /** What was typed is dropped: the field shows its value again. */
    resetField() {
        this.refs.input.value = this.picked = this.value || '';
    }

    choose(it) {
        this.refs.input.value = this.picked = this.nameOf(it);
        this.shown = false;
        this.dispatch('pick', it);
    }

    nameOf(it) {
        return this.label ? this.label(it) : it.name;
    }

    /** The field has the focus (its own root's: inside a component, document.activeElement is the component). */
    typing() {
        const input = this.refs.input;
        return Boolean(input) && input.getRootNode().activeElement === input;
    }
}
