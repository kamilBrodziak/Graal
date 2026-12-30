// <g-tr-field obj={o} field="summary" text-lang={l}>: a text that has translations (core/lang.js). In English it edits
// obj[field]; in another language its translation, with the English text as the grey placeholder (an empty
// translation falls back to English). map="vars" sub="infill": obj.vars.infill instead (a variable, an override, an
// expansion's note…); `base`: the English shown when it isn't obj's own. multiline: a growing textarea.
// field-key: the key the page's checks use (core/ui/marks.js): outlined red when a publish needs it, yellow when it
// would go out in English. Every edit fires `edit` (detail: the text).
import { Component, prop, format } from '../../core/ui/component/component.js';
import { BASE, ownTr, setTr, trIn, ownTrIn, setTrIn, needsWords } from '../../core/lang.js';
import { marks } from '../../core/ui/marks.js';

export class TrField extends Component {
    obj = prop(null);
    field = prop('');
    map = prop('');
    sub = prop('');
    textLang = prop(BASE);
    base = prop(undefined);
    multiline = prop(false);
    rows = prop(1);
    placeholder = prop('');
    hint = prop('');
    fieldKey = prop('');
    readonly = prop(false);

    /** multiline written as a bare attribute (multiline) or a value (multiline={x}) */
    get isMulti() {
        return this.multiline === '' || !!this.multiline;
    }

    get translating() {
        return !!this.textLang && this.textLang !== BASE;
    }

    get value() {
        const o = this.obj;
        if (!o) return '';
        if (this.map) return ownTrIn(o, this.map, this.sub, this.textLang) ?? '';
        return (this.translating ? ownTr(o, this.field, this.textLang) : o[this.field]) ?? '';
    }

    get english() {
        if (this.base !== undefined) return this.base;
        const o = this.obj;
        if (!o) return '';
        if (this.map) return this.translating ? trIn(o, this.map, this.sub, BASE) : undefined;
        return o[this.field];
    }

    get shownPlaceholder() {
        return this.translating ? this.english || this.placeholder : this.placeholder;
    }

    get tip() {
        return this.translating && this.english ? format(this.labels.english, { text: this.english }) : this.hint;
    }

    get cls() {
        const k = this.fieldKey;
        const empty = !String(this.value).trim();
        return {
            untr: (this.translating && empty && needsWords(this.english)) || (!!k && marks.untr.has(k)),
            invalid: !!k && marks.invalid.has(k),
        };
    }

    renderedCallback() {
        this.grow();
    }

    edit(e) {
        const v = e.currentTarget.value;
        const o = this.obj;
        if (this.map) setTrIn(o, this.map, this.sub, this.textLang, v.trim() ? v : this.translating ? '' : undefined);
        else setTr(o, this.field, this.textLang, v);
        if (this.fieldKey) marks.invalid.delete(this.fieldKey);
        this.grow();
        this.dispatch('edit', v);
    }

    /** A textarea as tall as its text. */
    grow() {
        const el = this.refs.box;
        if (!this.isMulti || !el) return;
        el.style.height = '';
        if (!el.scrollHeight) return;
        el.style.height = 'auto';
        el.style.height = `${el.scrollHeight + 2}px`;
    }
}
