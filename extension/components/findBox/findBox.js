// <g-find-box search={fn} placeholder={text} onpick={handler}>: Find a setting – a search field with suggestions
// under it (core/ui/suggest.js). `search(query)` -> [{ name, where }] (`where`: a badge after the name: the tab, the
// section). Picking one fires `pick` (detail: the item) and empties the field. Ctrl+K (⌘K) focuses it while it's on
// the page.
import { Component, prop } from '../../core/ui/component/component.js';
import { h } from '../../core/ui/dom.js';
import { suggestInput } from '../../core/ui/suggest.js';

export class FindBox extends Component {
    search = prop(null);
    placeholder = prop('');
    box = null;

    connectedCallback() {
        this.listen(document, 'keydown', e => {
            if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k' || !this.box) return;
            e.preventDefault();
            this.box.input.focus();
            this.box.input.select();
        });
    }

    renderedCallback() {
        if (this.box || !this.refs.find) return;
        this.box = suggestInput({
            placeholder: this.placeholder,
            find: q => (q.trim() && this.search ? this.search(q) : []),
            meta: it => (it.where ? h('span.badge', it.where) : null),
            onPick: it => {
                this.box.input.value = '';
                this.box.input.blur();
                this.dispatch('pick', it);
            },
        });
        this.box.el.classList.add('find');
        this.refs.find.append(this.box.el);
    }
}
