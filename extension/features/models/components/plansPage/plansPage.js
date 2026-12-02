// <g-plans-page>: the Plans page (#/plans) – what you plan to make next: the language the texts are written in, + Plan,
// the tabs (Updates of existing inserts / New inserts / Done), on New inserts the games you own with no insert yet (a
// plan for one in a click), and a row per plan (<g-plan-row>): drag ⋮⋮ to set the order the forum lists them in.
// What the components share is in ../../plans-data.js.
import { Component, format } from '../../../../core/ui/component/component.js';
import { LANGS } from '../../../../core/lang.js';
import { view, openOf, donePlans, shown, addPlan, suggestions, setWords, forumLang } from '../../plans-data.js';

export class PlansPage extends Component {
    view = view;

    get tabs() {
        const L = this.labels;
        return [
            { id: 'update', label: L.tab_update, count: openOf('update').length, title: L.hint_update },
            { id: 'new', label: L.tab_new, count: openOf('new').length, title: L.hint_new },
            { id: 'done', label: L.tab_done, count: donePlans().length, title: L.hint_done },
        ];
    }

    get tabHint() {
        return this.labels[`hint_${view.tab}`];
    }

    get forumNote() {
        return format(this.labels.forumNote, { lang: LANGS.find(l => l.id === forumLang())?.label || forumLang() });
    }

    get rows() {
        return shown();
    }

    get empty() {
        return !this.rows.length;
    }

    get emptyText() {
        return view.tab === 'done' ? this.labels.noneDone : this.labels.none;
    }

    get suggested() {
        return view.tab === 'new' && !view.hideSuggest ? suggestions() : [];
    }

    get showSuggest() {
        return this.suggested.length > 0;
    }

    connectedCallback() {
        const L = this.labels;
        setWords({ saved: L.saved, cantSave: L.cantSave, unsaved: L.unsaved });
        view.lang = view.lang || forumLang();
    }

    pickLang(e) {
        view.lang = e.detail;
    }

    addOne() {
        addPlan(view.tab);
    }

    pickTab(e) {
        view.tab = e.detail;
        view.confirm = null;
    }

    planFor(e, { g }) {
        addPlan('new', g);
    }

    hideSuggestions() {
        view.hideSuggest = true;
    }
}
