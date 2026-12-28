// <g-model-section sec={section}>: one section of the model template on the Description tab – on / off for this model,
// its name (badges: this model's own text, the template changed since, not on the preview's site, only if switched
// on), the inputs it reads that no section above shows (a yes / no, a text, lines of your own: in the language edited),
// the features or updates it lists, and its text: the template's (folded away; shown, not edited), or – Edit for this model –
// this model's own copy (every site's version, edited in <g-template-editor>; Use the template's text drops it).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { needsWords } from '../../../../core/lang.js';
import { marks } from '../../../../core/ui/marks.js';
import { SITES } from '../../../publish/sites.js';
import { inputValue, inputIsAuto, SITES as SITE_IDS } from '../../sections/scope.js';
import { ownSection, modelShows, modelSectionOn, sectionTextFor, templateChanged } from '../../sections/render.js';
import { useTemplateText } from '../../../templates/sections.js';
import { mp, template, ctx, pvSite, translating, sectionInputs, sectionUses, pickSection } from '../../model-data.js';

export class ModelSection extends Component {
    static sheets = ['../model.css'];
    static uses = { 'g-template-editor': '../../../templates/components/templateEditor/templateEditor.js' };
    sec = prop();
    mp = mp;
    /** the version of the text shown: '' every site's, else a site's own */
    variant = '';
    showTemplateText = false;
    /** the template's text shown (folded away at first: the inputs are what a model sets) */
    open = false;
    confirmTemplate = false;

    /** This model's state of the section (read only: state() makes it when a handler writes). */
    get st() {
        return mp.model.sections?.[this.sec.id] || {};
    }

    get on() {
        mp.rev;
        return modelShows(mp.model, this.sec);
    }

    get onHint() {
        return this.sec.off ? this.labels.onHintOptional : this.labels.onHint;
    }

    get heading() {
        return this.sec.name || this.sec.id;
    }

    get own() {
        mp.rev;
        return !!ownSection(mp.model, this.sec.id);
    }

    get changedNote() {
        mp.rev;
        return templateChanged(mp.model, this.sec);
    }

    get badges() {
        mp.rev;
        const out = [];
        if (this.sec.off) out.push({ key: 'opt', cls: 'badge', label: this.labels.optional, hint: this.labels.optionalHint });
        if (this.own) out.push({ key: 'own', cls: 'badge accent', label: this.labels.own, hint: this.labels.ownHint });
        if (this.changedNote) out.push({ key: 'changed', cls: 'badge warn', label: this.labels.changed, hint: this.labels.changedHint });
        if (!modelSectionOn(mp.model, this.sec, pvSite())) out.push({ key: 'not', cls: 'badge warn', label: format(this.labels.notOn, { site: SITES[pvSite()].name }), hint: this.labels.notOnHint });
        return out;
    }

    get translating() {
        return translating();
    }

    /** The inputs this section reads that no section above shows. */
    get inputs() {
        mp.rev;
        const m = mp.model;
        const c = ctx();
        return (sectionInputs()[this.sec.id] || []).map(i => {
            const key = `in:${i.id}`;
            const row = { id: i.id, label: i.label, fieldKey: key, isYes: i.kind === 'yesno', isLines: i.kind === 'lines', isLong: i.kind === 'longtext', rows: i.kind === 'longtext' ? 3 : 1 };
            if (row.isYes) {
                const auto = inputIsAuto(i, m);
                return { ...row, yes: !!inputValue(i, m, c, mp.lang), auto: auto && !!i.when, canAuto: !!i.when && !auto, autoHint: format(this.labels.autoHint, { when: i.when || '' }) };
            }
            if (row.isLines) return { ...row, lines: this.lineRows(i) };
            const own = m.inputs?.[i.id];
            const fallback = typeof i.default === 'string' ? i.default : '';
            return { ...row, base: this.translating ? (typeof own === 'string' ? own : fallback) : undefined, placeholder: fallback };
        });
    }

    get usesFeatures() {
        return sectionUses(this.sec.id).has('features');
    }

    get usesUpdates() {
        return sectionUses(this.sec.id).has('updates');
    }

    get tpl() {
        return template();
    }

    /** The section's site versions: this model's own when it has its own text, else the template's. */
    get source() {
        mp.rev;
        return ownSection(mp.model, this.sec.id) || this.sec;
    }

    get textTitle() {
        return this.own ? this.labels.ownText : this.labels.templateText;
    }

    get variantTabs() {
        const own = Object.keys(this.source.variants || {});
        if (!own.length) return [];
        return [{ id: '', label: this.labels.variantOthers }, ...own.map(site => ({ id: site, label: format(this.labels.variantSite, { site: SITES[site]?.name || site }) }))];
    }

    get editorText() {
        return sectionTextFor(this.source, this.shownVariant());
    }

    get templateText() {
        return sectionTextFor(this.sec, this.shownVariant());
    }

    get textShown() {
        return this.own || this.open;
    }

    get tabsShown() {
        return this.textShown && this.variantTabs.length > 0;
    }

    get foldLabel() {
        return this.open ? this.labels.hideText : this.labels.showText;
    }

    get compareLabel() {
        return this.showTemplateText ? this.labels.hideCompare : this.labels.compare;
    }

    get siteNote() {
        if (!modelSectionOn(mp.model, this.sec, pvSite())) return format(this.labels.notOnSite, { site: SITES[pvSite()].name });
        return this.variant ? format(this.labels.siteNote, { site: SITES[this.variant]?.name || this.variant }) : '';
    }

    pickMe() {
        if (mp.sec !== this.sec.id) pickSection(this.sec.id);
    }

    toggleSection(e) {
        const st = this.state();
        if (this.sec.off) {
            if (e.detail) st.show = true;
            else delete st.show;
            delete st.off;
        } else if (e.detail) delete st.off;
        else st.off = true;
    }

    tick(e, { i }) {
        this.ownInputs()[i.id] = e.currentTarget.checked;
    }

    backToAuto(e, { i }) {
        delete this.ownInputs()[i.id];
    }

    editLine(e, { i, l }) {
        const v = e.currentTarget.value;
        if (this.translating) {
            const L = ((mp.model.i18n ||= {})[mp.lang] ||= {});
            const map = (L.inputs ||= {});
            const list = Array.isArray(map[i.id]) ? map[i.id] : [];
            list[l.n] = v;
            map[i.id] = [...list].map(x => x ?? '');
            return;
        }
        const list = [...(this.ownInputs()[i.id] || [])];
        list[l.n] = v;
        this.ownInputs()[i.id] = list;
    }

    dropLine(e, { i, l }) {
        const list = [...(this.ownInputs()[i.id] || [])];
        list.splice(l.n, 1);
        this.ownInputs()[i.id] = list;
        for (const L of Object.values(mp.model.i18n || {})) {
            const tr = L?.inputs?.[i.id];
            if (Array.isArray(tr)) L.inputs[i.id] = tr.filter((_, n) => n !== l.n);
        }
    }

    addLine(e, { i }) {
        this.ownInputs()[i.id] = [...(this.ownInputs()[i.id] || []), ''];
    }

    flipText() {
        this.open = !this.open;
    }

    pickVariant(e) {
        this.variant = e.detail;
    }

    customize() {
        const sec = this.sec;
        const st = this.state();
        st.text = sec.text;
        if (sec.variants) st.variants = { ...sec.variants };
        else delete st.variants;
        st.on = SITE_IDS.filter(site => modelSectionOn(mp.model, sec, site));
        st.base = { text: sec.text, on: [...(sec.on || [])], ...(sec.variants ? { variants: { ...sec.variants } } : {}) };
    }

    askTemplate() {
        this.confirmTemplate = true;
    }

    cancelTemplate() {
        this.confirmTemplate = false;
    }

    useTemplate() {
        this.confirmTemplate = false;
        this.showTemplateText = false;
        const st = this.state();
        useTemplateText(st);
    }

    flipTemplateText() {
        this.showTemplateText = !this.showTemplateText;
    }

    textChanged(e) {
        if (!this.own) return;
        const st = this.state();
        const v = this.shownVariant();
        if (v) st.variants = { ...(st.variants || {}), [v]: e.detail };
        else st.text = e.detail;
    }

    /** The version shown: the tab picked, while the source still has it. */
    shownVariant() {
        return this.variant && this.source.variants?.[this.variant] !== undefined ? this.variant : '';
    }

    state() {
        mp.model.sections ||= {};
        mp.model.sections[this.sec.id] ||= {};
        return mp.model.sections[this.sec.id];
    }

    ownInputs() {
        mp.model.inputs ||= {};
        return mp.model.inputs;
    }

    /** A lines input's rows: the model's lines (in another language their translations, the English grey). */
    lineRows(i) {
        const base = Array.isArray(mp.model.inputs?.[i.id]) ? mp.model.inputs[i.id] : [];
        const tr = mp.model.i18n?.[mp.lang]?.inputs?.[i.id] || [];
        return base.map((x, n) => {
            const key = `in:${i.id}:${n}`;
            const text = this.translating ? (tr[n] ?? '') : x;
            const missing = this.translating && needsWords(x) && !String(tr[n] ?? '').trim();
            return {
                key: `${n}`,
                n,
                fieldKey: key,
                text,
                placeholder: this.translating ? x : this.labels.linePlaceholder,
                tip: this.translating ? x : '',
                cls: { untr: missing && marks.untr.has(key), invalid: marks.invalid.has(key) },
            };
        });
    }
}
