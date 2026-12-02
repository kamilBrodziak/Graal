// <g-suggest-field find={fn} value={text} placeholder={text}>: a search field with suggestions under it
// (core/ui/suggest.js). `find(query)` -> items; `label(item)` -> its text (default: item.name); `sub(item)` -> a second
// line (its name in your language); `meta(item)` -> nodes after it (status badges). Picking fires `pick` (detail: the
// item); free text committed (Enter / leaving the field) fires `text`. `focus-first`: focused when it appears;
// `fkey`: the field's key (data-fkey, core/ui/marks.js). A new `value` shows while you aren't typing in it;
// refresh() searches again (the parent changed what find() returns).
import { Component, prop } from '../../core/ui/component/component.js';
import { suggestInput } from '../../core/ui/suggest.js';

export class SuggestField extends Component {
    find = prop(() => []);
    label = prop(null);
    sub = prop(null);
    meta = prop(null);
    value = prop('');
    placeholder = prop('');
    focusFirst = prop(false);
    fkey = prop('');
    box = null;

    /** Search again (what find() returns changed): the field gets the focus and shows the new suggestions. */
    refresh() {
        this.box?.input.focus();
        this.box?.refresh();
    }

    renderedCallback() {
        if (this.box) {
            const input = this.box.input;
            if (input.getRootNode().activeElement !== input && input.value !== (this.value || '')) input.value = this.value || '';
            return;
        }
        this.box = suggestInput({
            value: this.value || '',
            placeholder: this.placeholder || '',
            find: q => this.find(q),
            ...(this.label ? { label: it => this.label(it) } : {}),
            ...(this.sub ? { sub: it => this.sub(it) } : {}),
            ...(this.meta ? { meta: it => this.meta(it) } : {}),
            onPick: it => this.dispatch('pick', it),
            onText: t => this.dispatch('text', t),
        });
        if (this.fkey) this.box.input.dataset.fkey = this.fkey;
        this.refs.box.append(this.box.el);
        if (this.focusFirst) requestAnimationFrame(() => this.box.input.focus());
    }
}
