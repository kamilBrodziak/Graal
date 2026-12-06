// <g-find-box search={fn} placeholder={text} onpick={handler}>: Find a setting – a search field with suggestions
// under it (<g-suggest-field>). `search(query)` -> [{ name, where }] (`where`: a badge after the name: the tab, the
// section). Picking one fires `pick` (detail: the item) and empties the field. Ctrl+K (⌘K) focuses it while it's on
// the page.
import { Component, prop } from '../../core/ui/component/component.js';

export class FindBox extends Component {
    search = prop(null);
    placeholder = prop('');

    get findIt() {
        return q => (q.trim() && this.search ? this.search(q) : []);
    }

    get whereOf() {
        return it => (it.where ? [{ key: 'where', cls: 'badge', label: it.where }] : []);
    }

    connectedCallback() {
        this.listen(document, 'keydown', e => {
            if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k' || !this.refs.field) return;
            e.preventDefault();
            this.refs.field.focusField();
        });
    }

    pickIt(e) {
        e.stopPropagation();
        this.refs.field.clearField();
        this.dispatch('pick', e.detail);
    }
}
