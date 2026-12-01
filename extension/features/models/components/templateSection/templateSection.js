// <g-template-section sec={section}>: the section picked in the outline – what kind it is, its heading (in the language
// edited) and id, the sites that show it and a forum spoiler, and its content by kind: text (with quick-insert
// suggestions for the models), list (<g-template-items>), features / links / plans (the line each item gets),
// updates (the heading with and without a version). ↑ / ↓ move it, × removes it.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { confirmModal } from '../../../../core/ui/dom.js';
import { BASE, langLabel, ownTr, setTr } from '../../../../core/lang.js';
import { showsOn } from '../../template.js';
import { SITES } from '../../../publish/sites.js';
import { tp, ui, SITE_IDS, moveSection, removeSection, headingText, sharedId } from '../../template-data.js';

/** {{variables}} as the labels write them: format(label, VARS) puts the braces in */
const VARS = Object.fromEntries(['title', 'text', 'site', 'url', 'game', 'when', 'date', 'version'].map(n => [n, `{{${n}}}`]));
/** the kinds with a note under them, and those whose items get a format line (its default as the placeholder) */
const NOTES = ['features', 'updates', 'links', 'plans'];
const FORMATS = { features: '**{{title}}** – {{text}}', links: '[{{site}}]({{url}})', plans: '**{{game}}** – {{text}}' };

export class TemplateSection extends Component {
    static sheets = ['../model.css'];
    sec = prop();
    tp = tp;

    get canEdit() {
        return !tp.readOnly;
    }

    get kindLabel() {
        return this.labels[`kind_${this.sec.kind}`] || this.sec.kind;
    }

    get name() {
        if (this.sec.kind === 'updates') return this.labels.updates;
        return headingText(this.sec) || `${this.kindLabel} · ${this.sec.id}`;
    }

    get isUpdates() {
        return this.sec.kind === 'updates';
    }

    get headingLabel() {
        return this.isUpdates ? format(this.labels.updateHeading, VARS) : this.labels.heading;
    }

    get headKey() {
        return `heading:${this.sec.id}`;
    }

    get noVersionLabel() {
        return format(this.labels.headingNoVersion, VARS);
    }

    get noVersionKey() {
        return `heading:${this.sec.id}:nov`;
    }

    get idCls() {
        return { invalid: sharedId(tp.t) === this.sec.id };
    }

    get sites() {
        return SITE_IDS.map(id => ({ id, name: SITES[id].name, on: showsOn(this.sec, id) }));
    }

    get nowhere() {
        return !SITE_IDS.some(id => showsOn(this.sec, id));
    }

    get spoiler() {
        return !!this.sec.spoiler;
    }

    get isText() {
        return this.sec.kind === 'text';
    }

    get textKey() {
        return `sec:${this.sec.id}:text`;
    }

    get suggestionsLabel() {
        return tp.lang === BASE ? this.labels.suggestions : format(this.labels.suggestionsIn, { lang: langLabel(tp.lang) });
    }

    get suggestions() {
        const own = tp.lang === BASE ? this.sec.suggestions : ownTr(this.sec, 'suggestions', tp.lang);
        return (own || []).join('\n');
    }

    get suggestionsPlaceholder() {
        return tp.lang === BASE ? '' : (this.sec.suggestions || []).join('\n');
    }

    get isList() {
        return this.sec.kind === 'list';
    }

    get isPlans() {
        return this.sec.kind === 'plans';
    }

    get planFilter() {
        return this.sec.filter || 'all';
    }

    get formatLabel() {
        return FORMATS[this.sec.kind] ? format(this.labels[`format_${this.sec.kind}`], VARS) : '';
    }

    get formatKey() {
        return `format:${this.sec.id}`;
    }

    get formatPlaceholder() {
        return FORMATS[this.sec.kind] || '';
    }

    get kindNote() {
        return NOTES.includes(this.sec.kind) ? format(this.labels[`note_${this.sec.kind}`], VARS) : '';
    }

    up() {
        const i = tp.t.sections.indexOf(this.sec);
        moveSection(i, i - 1);
    }

    down() {
        const i = tp.t.sections.indexOf(this.sec);
        moveSection(i, i + 1);
    }

    async removeSec() {
        const ok = await confirmModal(format(this.labels.removeAsk, { name: this.name }), { title: this.labels.removeTitle, ok: this.labels.removeOk });
        if (ok) removeSection(this.sec);
    }

    rename(e) {
        const id = e.currentTarget.value.replace(/\W/g, '');
        if (ui.sel === this.sec.id) ui.sel = id;
        this.sec.id = id;
    }

    /** Which sites show it: every site again means no list (a section without `sites` shows everywhere). */
    setSite(e, { s }) {
        const on = SITE_IDS.filter(id => (id === s.id ? e.detail : showsOn(this.sec, id)));
        if (on.length === SITE_IDS.length) delete this.sec.sites;
        else this.sec.sites = on;
    }

    setSpoiler(e) {
        if (e.detail) this.sec.spoiler = true;
        else delete this.sec.spoiler;
    }

    setSuggestions(e) {
        const lines = e.currentTarget.value.split('\n').filter(x => x.trim());
        if (tp.lang === BASE) this.sec.suggestions = lines;
        else setTr(this.sec, 'suggestions', tp.lang, lines);
    }

    setPlanFilter(e) {
        this.sec.filter = e.currentTarget.value;
    }
}
