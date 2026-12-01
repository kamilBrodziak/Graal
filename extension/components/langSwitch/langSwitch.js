// <g-lang-switch active={id} onpick={handler} no-base>: which language a page edits – English and the languages from
// Settings › Languages (core/lang.js LANGS), as small pills. Picking one fires `pick` (detail: its id; the tab bar's
// own event). no-base: without English (a list of translations).
import { Component, prop } from '../../core/ui/component/component.js';
import { BASE, LANGS } from '../../core/lang.js';

export class LangSwitch extends Component {
    static css = false;
    active = prop(BASE);
    noBase = prop(false);

    /** no-base written as a bare attribute or a value */
    get withoutBase() {
        return this.noBase === '' || !!this.noBase;
    }

    get tabs() {
        return LANGS.filter(l => !(this.withoutBase && l.id === BASE)).map(l => ({ id: l.id, label: (l.short || l.id).toUpperCase(), title: l.label }));
    }
}
