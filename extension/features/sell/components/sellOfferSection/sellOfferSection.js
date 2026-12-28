// <g-sell-offer-section offer={offer} sec={section}>: one section of the sell offer template on an offer's Description
// tab – on / off for this offer, its name (badges: this offer's own text, the template changed since, not on the
// preview's portal, only if switched on), the inputs it reads that no section above shows (a tick – a delivery method
// with its price beside it –, a text of your own), and its text: the template's (folded away; shown, not edited), or –
// Edit for this offer – this offer's own copy (every version: a language's, a portal's own; edited in
// <g-template-editor>; Use the template's text drops it).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { currentLanguage } from '../../../../core/ui/component/labels.js';
import { langLabel } from '../../../../core/lang.js';
import { sellTemplate } from '../../../../app/state.js';
import { ownSection, recordShows, recordSectionOn, sectionTextFor, templateChanged, customize, useTemplateText } from '../../../templates/sections.js';
import { sv, changed, portals } from '../../sell-data.js';
import { sectionInputsOf, pickOfferSection } from '../../offer-sections.js';

const LANG = 'lang:';

export class SellOfferSection extends Component {
    static sheets = ['../../../models/components/model.css', '../sell-editor.css'];
    static uses = { 'g-template-editor': '../../../templates/components/templateEditor/templateEditor.js' };
    offer = prop(null);
    sec = prop(null);
    sv = sv;
    /** the version of the text shown: '' every portal's, 'lang:pl' a language's, else a portal's own */
    variant = '';
    showTemplateText = false;
    /** the template's text shown (folded away at first: the ticks are what an offer sets) */
    open = false;
    confirmTemplate = false;

    get on() {
        return recordShows(this.offer, this.sec);
    }

    get onHint() {
        return this.sec.off ? this.labels.onHintOptional : this.labels.onHint;
    }

    get heading() {
        return this.sec.name || this.sec.id;
    }

    get own() {
        return !!ownSection(this.offer, this.sec.id);
    }

    get changedNote() {
        return templateChanged(this.offer, this.sec);
    }

    get portal() {
        return portals().find(p => p.id === sv.pv) || portals()[0] || null;
    }

    get badges() {
        const out = [];
        if (this.sec.off) out.push({ key: 'opt', cls: 'badge', label: this.labels.optional, hint: this.labels.optionalHint });
        if (this.own) out.push({ key: 'own', cls: 'badge accent', label: this.labels.own, hint: this.labels.ownHint });
        if (this.changedNote) out.push({ key: 'changed', cls: 'badge warn', label: this.labels.changed, hint: this.labels.changedHint });
        const p = this.portal;
        if (p && !recordSectionOn(this.offer, this.sec, p.id)) out.push({ key: 'not', cls: 'badge warn', label: format(this.labels.notOn, { site: p.name }), hint: this.labels.notOnHint });
        return out;
    }

    /** The inputs this section reads that no section above shows; a method's price beside its tick. */
    get inputs() {
        const all = sectionInputsOf(this.offer)[this.sec.id] || [];
        const prices = new Set(all.filter(i => i.price).map(i => i.id));
        const value = i => this.offer.inputs?.[i.id] ?? i.default;
        return all
            .filter(i => !(i.price && all.some(x => `${x.id}_price` === i.id)))
            .map(i => {
                const price = prices.has(`${i.id}_price`) ? all.find(x => x.id === `${i.id}_price`) : null;
                return {
                    id: i.id,
                    label: this.labelOf(i),
                    isYes: i.kind === 'yesno',
                    isLong: i.kind === 'longtext' || i.kind === 'lines',
                    yes: !!value(i),
                    value: Array.isArray(value(i)) ? value(i).join('\n') : String(this.offer.inputs?.[i.id] ?? ''),
                    placeholder: typeof i.default === 'string' ? i.default : '',
                    lines: i.kind === 'lines',
                    price: price ? { id: price.id, value: String(this.offer.inputs?.[price.id] ?? ''), placeholder: price.default || this.labels.price } : null,
                };
            });
    }

    get tpl() {
        return sellTemplate('sell');
    }

    /** The section's versions: this offer's own when it has its own text, else the template's. */
    get source() {
        return ownSection(this.offer, this.sec.id) || this.sec;
    }

    get textTitle() {
        return this.own ? this.labels.ownText : this.labels.templateText;
    }

    get variantTabs() {
        const langs = Object.keys(this.source.langs || {});
        const own = Object.keys(this.source.variants || {});
        if (!langs.length && !own.length) return [];
        const name = id => portals().find(p => p.id === id)?.name || id;
        return [{ id: '', label: this.labels.variantOthers }, ...langs.map(l => ({ id: `${LANG}${l}`, label: langLabel(l) })), ...own.map(id => ({ id, label: name(id) }))];
    }

    get editorText() {
        return this.textOf(this.source);
    }

    get templateText() {
        return this.textOf(this.sec);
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
        const p = this.portal;
        if (p && !recordSectionOn(this.offer, this.sec, p.id)) return format(this.labels.notOnSite, { site: p.name });
        return '';
    }

    pickMe() {
        if (sv.sec !== this.sec.id) pickOfferSection(this.sec.id);
    }

    toggleSection(e) {
        const st = this.state();
        if (this.sec.off) {
            if (e.detail) st.show = true;
            else delete st.show;
            delete st.off;
        } else if (e.detail) delete st.off;
        else st.off = true;
        changed(this.offer);
    }

    tick(e, { i }) {
        this.ownInputs()[i.id] = e.currentTarget.checked;
        changed(this.offer);
    }

    setPrice(e, { i }) {
        const v = e.currentTarget.value;
        if (v.trim()) this.ownInputs()[i.price.id] = v;
        else delete this.ownInputs()[i.price.id];
        changed(this.offer);
    }

    setText(e, { i }) {
        const v = e.currentTarget.value;
        if (!v.trim()) delete this.ownInputs()[i.id];
        else this.ownInputs()[i.id] = i.lines ? v.split('\n') : v;
        changed(this.offer);
    }

    flipText() {
        this.open = !this.open;
    }

    pickVariant(e) {
        this.variant = e.detail;
    }

    customize() {
        customize(this.state(), this.sec);
        changed(this.offer);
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
        useTemplateText(this.state());
        changed(this.offer);
    }

    flipTemplateText() {
        this.showTemplateText = !this.showTemplateText;
    }

    textChanged(e) {
        if (!this.own) return;
        const st = this.state();
        const v = this.shownVariant();
        if (v.startsWith(LANG)) st.langs = { ...(st.langs || {}), [v.slice(LANG.length)]: e.detail };
        else if (v) st.variants = { ...(st.variants || {}), [v]: e.detail };
        else st.text = e.detail;
        changed(this.offer);
    }

    /** An input's name in the app's language, the offer's facts in its {{variables}} ("👥 2–4 players"). */
    labelOf(i) {
        const label = i.i18n?.[currentLanguage()]?.label || i.label || i.id;
        return label.replace(/\{\{(\w+)\}\}/g, (m, k) => this.offer.about?.[k] || '…');
    }

    /** The text of a version: the tab picked, while the source still has it. */
    textOf(src) {
        const v = this.shownVariant();
        if (v.startsWith(LANG)) return src.langs?.[v.slice(LANG.length)] ?? src.text;
        return sectionTextFor(src, v);
    }

    shownVariant() {
        const v = this.variant;
        if (!v) return '';
        const has = v.startsWith(LANG) ? this.source.langs?.[v.slice(LANG.length)] !== undefined : this.source.variants?.[v] !== undefined;
        return has ? v : '';
    }

    /** This offer's state of the section (made when first changed). */
    state() {
        this.offer.sections ||= {};
        this.offer.sections[this.sec.id] ||= {};
        return this.offer.sections[this.sec.id];
    }

    ownInputs() {
        this.offer.inputs ||= {};
        return this.offer.inputs;
    }
}
