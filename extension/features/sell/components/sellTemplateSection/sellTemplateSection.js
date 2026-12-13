// <g-sell-template-section sec={section}>: the section picked in the outline – what kind it is, its heading (in the
// language edited), the icon shown before it on portals that take plain text, its id, the portals that get it (a
// portal whose own form asks for the same – a price field… – leaves it out by itself), its texts by kind (the formats
// of its lines, the words for each case) and, for a kind made of items, <g-sell-template-items>. ↑ / ↓ move it,
// × removes it.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { confirmModal } from '../../../../core/ui/dom.js';
import { BASE, langLabel, ownTr, setTr } from '../../../../core/lang.js';
import { KIND_FIELDS, ITEM_KINDS, MULTILINE } from '../../template.js';
import { portalAsks } from '../../portals.js';
import { sp, ui, moveSection, removeSection, headingText, sharedId, portals, sectionOn, setSectionOn, typesOf, setForType } from '../../sell-template-data.js';

/** The kinds with a note under their heading, and the fields with a hint under them. */
const NOTES = ['contents', 'condition', 'sleeves', 'insert', 'about', 'price', 'delivery', 'payment', 'exchange', 'stock', 'offers'];
const HINTS = ['itemFormat', 'priceFormat', 'linkFormat'];
/** Fields whose hint depends on the section's kind (its variables): fieldHint_<field>_<kind> */
const KIND_HINTS = ['itemFormat', 'linkFormat'];
/** {{variables}} as the labels write them: format(label, VARS) puts the braces in */
const VARS = Object.fromEntries(
    [
        ...['name', 'lang', 'note', 'price', 'count', 'brand', 'size', 'thickness', 'material', 'url', 'total', 'sum', 'method', 'wanted', 'wishlistUrl'],
        ...['title', 'game', 'items', 'portal', 'fits', 'sleeves', 'copies', 'days'],
    ].map(n => [n, `{{${n}}}`])
);

export class SellTemplateSection extends Component {
    static sheets = ['../../../models/components/model.css', '../sell-editor.css'];
    sec = prop();
    sp = sp;

    get canEdit() {
        return !sp.readOnly;
    }

    get kindLabel() {
        return this.labels[`kind_${this.sec.kind}`] || this.sec.kind;
    }

    get name() {
        return headingText(this.sec) || `${this.kindLabel} · ${this.sec.id}`;
    }

    get headKey() {
        return `heading:${this.sec.id}`;
    }

    get idCls() {
        return { invalid: sharedId(sp.t) === this.sec.id };
    }

    get portals() {
        return portals().map(p => {
            const asks = portalAsks(this.sec.kind, p);
            return { id: p.id, name: p.name, on: sectionOn(this.sec, p.id) && !asks, locked: sp.readOnly || asks, hint: asks ? this.labels[`asks_${this.sec.kind}`] : '' };
        });
    }

    /** An offer template's section is for some types of offer (a list post's has no types). */
    get typed() {
        return sp.kind === 'sell';
    }

    get types() {
        return typesOf(this.sec).map(t => ({ ...t, name: this.labels[`type_${t.id}`] }));
    }

    get noPortals() {
        return !portals().length;
    }

    get asksNote() {
        const names = portals()
            .filter(p => portalAsks(this.sec.kind, p))
            .map(p => p.name);
        return names.length ? format(this.labels[`asksNote_${this.sec.kind}`], { portals: names.join(', ') }) : '';
    }

    get kindNote() {
        return NOTES.includes(this.sec.kind) ? format(this.labels[`note_${this.sec.kind}`], VARS) : '';
    }

    get fields() {
        return (KIND_FIELDS[this.sec.kind] || []).map(f => ({
            id: f,
            // a field another kind has too, in this kind's words where it has its own (field_<field>_<kind>)
            label: format(this.labels[`field_${f}_${this.sec.kind}` in this.labels ? `field_${f}_${this.sec.kind}` : `field_${f}`], VARS),
            hint: HINTS.includes(f) ? format(this.labels[KIND_HINTS.includes(f) ? `fieldHint_${f}_${this.sec.kind}` : `fieldHint_${f}`], VARS) : '',
            key: `field:${this.sec.id}:${f}`,
            multi: MULTILINE.includes(f),
        }));
    }

    get hasItems() {
        return ITEM_KINDS.includes(this.sec.kind);
    }

    get isText() {
        return this.sec.kind === 'text';
    }

    get suggestionsLabel() {
        return sp.lang === BASE ? this.labels.suggestions : format(this.labels.suggestionsIn, { lang: langLabel(sp.lang) });
    }

    get suggestions() {
        const own = sp.lang === BASE ? this.sec.suggestions : ownTr(this.sec, 'suggestions', sp.lang);
        return (own || []).join('\n');
    }

    get suggestionsPlaceholder() {
        return sp.lang === BASE ? '' : (this.sec.suggestions || []).join('\n');
    }

    up() {
        const i = sp.t.sections.indexOf(this.sec);
        moveSection(i, i - 1);
    }

    down() {
        const i = sp.t.sections.indexOf(this.sec);
        moveSection(i, i + 1);
    }

    async removeSec() {
        const ok = await confirmModal(format(this.labels.removeAsk, { name: this.name }), { title: this.labels.removeTitle, ok: this.labels.removeOk });
        if (ok) removeSection(this.sec);
    }

    setIcon(e) {
        this.sec.icon = e.currentTarget.value.trim();
    }

    rename(e) {
        const id = e.currentTarget.value.replace(/\W/g, '');
        if (ui.sel === this.sec.id) ui.sel = id;
        this.sec.id = id;
    }

    setPortal(e, { p }) {
        setSectionOn(this.sec, p.id, e.detail);
    }

    setType(e, { ty }) {
        setForType(this.sec, ty.id, e.detail);
    }

    setSuggestions(e) {
        const lines = e.currentTarget.value.split('\n').filter(x => x.trim());
        if (sp.lang === BASE) this.sec.suggestions = lines;
        else setTr(this.sec, 'suggestions', sp.lang, lines);
    }
}
