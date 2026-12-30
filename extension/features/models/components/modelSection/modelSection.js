// <g-model-section sec={section}>: one section of the model template on the Description tab – on / off for this model and
// its text, filled in as the preview's site gets it, to type in (<g-template-editor>): what you change goes to your
// lines, features, updates, values and switches where it belongs, or becomes this model's own text for that site
// (sections/filled.js; "edited", Back to the template drops it). + Line puts back a template's line the model has off;
// ⋯ shows the same things as fields, one by one (the inputs, <g-model-features>, <g-model-updates>).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { needsWords } from '../../../../core/lang.js';
import { marks } from '../../../../core/ui/marks.js';
import { SITES } from '../../../publish/sites.js';
import { inputValue, inputIsAuto } from '../../sections/scope.js';
import { ownSection, modelShows, modelSectionOn, sectionTextFor, templateChanged } from '../../sections/render.js';
import { editSection, sectionFilled, offLines, filled, figures, readsSame } from '../../sections/filled.js';
import { modelScope } from '../../sections/scope.js';
import { useTemplateText } from '../../../templates/sections.js';
import { toRaw } from '../../../../core/vendor/reactivity.js';
import { stripMd } from '../../../../core/md.js';
import { nextVersion } from '../../../../core/text.js';
import { mp, template, ctx, pvSite, translating, sectionInputs, sectionUses, pickSection } from '../../model-data.js';

/** The parts of a model an edit of its text may change. */
const EDITED = ['inputs', 'features', 'updates', 'i18n', 'expansionNotes', 'upgradeNotes', 'sections'];
const copy = x => JSON.parse(JSON.stringify(x));

export class ModelSection extends Component {
    static sheets = ['../model.css'];
    static uses = { 'g-template-editor': '../../../templates/components/templateEditor/templateEditor.js' };
    sec = prop();
    mp = mp;
    showTemplateText = false;
    /** what's being typed: shown as it is until you leave the text (null: the section as it's filled) */
    typing = null;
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
        if (this.own) {
            const here = sectionTextFor(ownSection(mp.model, this.sec.id), pvSite()) !== sectionTextFor(this.sec, pvSite());
            out.push({ key: 'own', cls: 'badge accent', label: here ? this.labels.own : this.labels.ownElsewhere, hint: this.labels.ownHint });
        }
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

    /** Where the text is shown for: the preview's site, in the language edited. */
    get at() {
        return { template: toRaw(template()), ctx: ctx(), site: pvSite(), lang: mp.lang };
    }

    get scope() {
        mp.rev;
        return modelScope(toRaw(mp.model), this.at.template, this.at.ctx, this.at);
    }

    /** What the pills show: the model's figures and names as they are now. */
    get values() {
        return figures(this.scope);
    }

    get filledText() {
        mp.rev;
        return sectionFilled(toRaw(mp.model), toRaw(this.sec), this.at).text;
    }

    get shownText() {
        const now = this.filledText;
        return this.typing !== null && readsSame(this.typing, now) ? this.typing : now;
    }

    get templateText() {
        return filled(sectionTextFor(toRaw(this.sec), pvSite()), this.scope).text;
    }

    /** The template's lines this model has off, by their first words. */
    get backItems() {
        if (!this.on || this.own) return [];
        return offLines(sectionTextFor(toRaw(this.sec), pvSite()), this.scope, this.at.template).map(({ id, line }) => {
            const words = stripMd(line.bb.replace(/\[[^\]]*\]/g, '').replace(/\{\{(\w+)\}\}/g, (m, p) => this.values[p] ?? ''));
            return { key: id, name: words.length > 60 ? `${words.slice(0, 58)}…` : words };
        });
    }

    get newUpdates() {
        if (!this.on || !this.usesUpdates || this.translating) return [];
        const v = major => nextVersion(mp.model.updates, major);
        return [
            { key: 'minor', name: format(this.labels.minor, { v: v(false) }) },
            { key: 'major', name: format(this.labels.major, { v: v(true) }) },
        ];
    }

    get hasFields() {
        return this.inputs.length > 0 || this.usesFeatures || this.usesUpdates;
    }

    get fieldsOpen() {
        return !!mp.fields[this.sec.id];
    }

    get moreItems() {
        if (!this.on) return [];
        const out = [];
        if (this.usesFeatures && (mp.model.files.stlNames || []).length) out.push({ key: 'holders', name: this.labels.holders, sub: this.labels.holdersHint });
        if (this.hasFields)
            out.push({ key: 'fields', name: this.fieldsOpen ? this.labels.hideFields : this.labels.showFields, sub: this.usesFeatures ? this.labels.featureFieldsHint : this.labels.fieldsHint });
        return out;
    }

    get compareLabel() {
        return this.showTemplateText ? this.labels.hideCompare : this.labels.compare;
    }

    get siteNote() {
        const site = SITES[pvSite()].name;
        if (!modelSectionOn(mp.model, this.sec, pvSite())) return format(this.labels.notOnSite, { site });
        return this.sec.variants?.[pvSite()] !== undefined ? format(this.labels.siteNote, { site }) : '';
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

    /** What was typed, where it belongs in the model. */
    textChanged(e) {
        const before = copy(toRaw(mp.model));
        const after = editSection(before, copy(toRaw(this.sec)), e.detail, this.at);
        this.typing = e.detail;
        for (const k of EDITED) {
            if (JSON.stringify(after[k]) === JSON.stringify(before[k])) continue;
            if (after[k] === undefined) delete mp.model[k];
            else mp.model[k] = copy(after[k]);
        }
    }

    leaveText() {
        this.typing = null;
    }

    putBack(e) {
        this.ownInputs()[e.detail] = true;
    }

    addUpdate(e) {
        if (e.detail === 'major') this.refs.updates.addMajor();
        else this.refs.updates.addMinor();
        mp.fields = { ...mp.fields, [this.sec.id]: true };
    }

    more(e) {
        if (e.detail === 'holders') this.refs.features.generate();
        else mp.fields = { ...mp.fields, [this.sec.id]: !this.fieldsOpen };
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
        this.typing = null;
        useTemplateText(this.state());
    }

    flipTemplateText() {
        this.showTemplateText = !this.showTemplateText;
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
