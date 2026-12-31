// <g-sell-offer-section offer={offer} sec={section}>: one section of the sell offer template on an offer's Description tab
// – on / off for this offer and its text, filled in as the preview's portal gets it, to type in (<g-template-editor>):
// what you change goes where it belongs (a tick, your words about the game, a carrier left out), or becomes this offer's
// own text in that language (sections/filled.js; "edited", Back to the template drops it). + Line puts back a
// template's line the offer has off; ⋯ shows the same things as fields: the ticks, the game's facts, how much it was played.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { toRaw } from '../../../../core/vendor/reactivity.js';
import { stripMd } from '../../../../core/md.js';
import { sellTemplate } from '../../../../app/state.js';
import { ownSection, recordShows, recordSectionOn, sectionTextFor, templateChanged, useTemplateText, hasBody } from '../../../templates/sections.js';
import { parse } from '../../../templates/engine/syntax.js';
import { sectionFilled, offLines, filled, figures, readsSame } from '../../../models/sections/filled.js';
import { editOffer, OFFER_KEPT } from '../../sections/filled.js';
import { sv, changed, portals, langFor, placeOf, typed, backToAuto } from '../../sell-data.js';
import { usedInputs, pickOfferSection, conditionSection, factsIn } from '../../offer-sections.js';

/** The parts of an offer an edit of its text may change. */
const EDITED = ['inputs', 'about', 'played', 'typed', 'delivery', 'sections'];
const copy = x => JSON.parse(JSON.stringify(x));

export class SellOfferSection extends Component {
    static sheets = ['../../../models/components/model.css'];
    static uses = { 'g-template-editor': '../../../templates/components/templateEditor/templateEditor.js' };
    offer = prop(null);
    sec = prop(null);
    showTemplateText = false;
    /** what's being typed: shown as it is until you leave the text (null: the section as it's filled) */
    typing = null;
    /** you write in a section this offer has nothing for */
    writing = false;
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

    get notHere() {
        const p = this.portal;
        return !!p && !recordSectionOn(this.offer, this.sec, p.id);
    }

    get badges() {
        const out = [];
        if (this.sec.off) out.push({ key: 'opt', cls: 'badge', label: this.labels.optional, hint: this.labels.optionalHint });
        if (this.own) out.push({ key: 'own', cls: 'badge accent', label: this.labels.own, hint: this.labels.ownHint });
        if (this.changedNote) out.push({ key: 'changed', cls: 'badge warn', label: this.labels.changed, hint: this.labels.changedHint });
        if (this.notHere) out.push({ key: 'not', cls: 'badge warn', label: format(this.labels.notOn, { site: this.portal.name }), hint: this.labels.notOnHint });
        return out;
    }

    get tpl() {
        return sellTemplate('sell');
    }

    /** Where the text is shown for: the preview's portal, in the language it shows. */
    get at() {
        return placeOf(this.portal, langFor(this.portal));
    }

    /** What the pills show: the price, the facts… as they are now. */
    get values() {
        return figures(this.at.scopeOf(copy(this.offer)), OFFER_KEPT);
    }

    get filledText() {
        return sectionFilled(copy(this.offer), toRaw(this.sec), this.at).text;
    }

    get shownText() {
        const now = this.filledText;
        return this.typing !== null && readsSame(this.typing, now) ? this.typing : now;
    }

    /** This offer has nothing the section says (no sleeves…): it's left out. */
    get empty() {
        return !this.own && !this.writing && this.typing === null && !hasBody(parse(this.filledText));
    }

    get templateText() {
        const at = this.at;
        return filled(sectionTextFor(toRaw(this.sec), at.site, at.textLang), at.scopeOf(copy(this.offer)), OFFER_KEPT).text;
    }

    /** The template's lines this offer has off, by their first words. */
    get backItems() {
        if (!this.on || this.own) return [];
        const at = this.at;
        return offLines(sectionTextFor(toRaw(this.sec), at.site, at.textLang), at.scopeOf(copy(this.offer)), at.template, OFFER_KEPT).map(({ id, line }) => {
            const words = stripMd(line.bb.replace(/\[[^\]]*\]/g, '').replace(/\{\{(\w+)\}\}/g, (m, p) => this.values[p] ?? ''));
            return { key: id, name: words.length > 60 ? `${words.slice(0, 58)}…` : words };
        });
    }

    get inputs() {
        return [...new Set([...usedInputs(this.offer, this.sec), ...usedInputs(this.offer, this.sec, this.at)])];
    }

    /** The ticks that change nothing in the text shown, only in another language's or portal's (BGG's English description). */
    get elsewhere() {
        const here = usedInputs(this.offer, this.sec, this.at);
        return this.inputs.filter(i => !here.includes(i)).map(i => i.id);
    }

    /** It says how much the game was played. */
    get plays() {
        return conditionSection(this.offer)?.id === this.sec.id;
    }

    get facts() {
        const about = this.offer.about || {};
        return factsIn(this.offer, this.sec).map(id => ({
            id,
            label: this.labels[id === 'blurb' && !this.offer.typed?.blurb ? 'fact_blurbBgg' : `fact_${id}`],
            value: about[id] || '',
            isLong: id === 'blurb',
            // you typed it over, and the game is in your collection to take it from again
            typed: !!this.offer.typed?.[id] && !!this.offer.bggId,
        }));
    }

    get fieldsOpen() {
        return !!sv.fields[this.sec.id];
    }

    get moreItems() {
        if (!this.on || !(this.inputs.length || this.facts.length || this.plays)) return [];
        return [{ key: 'fields', name: this.fieldsOpen ? this.labels.hideFields : this.labels.showFields, sub: this.labels.fieldsHint }];
    }

    get compareLabel() {
        return this.showTemplateText ? this.labels.hideCompare : this.labels.compare;
    }

    /** Not on the preview's portal, or only its own text. */
    get siteNote() {
        const p = this.portal;
        if (!p) return '';
        if (this.notHere) return format(this.labels.notOnSite, { site: p.name });
        if (this.sec.variants?.[p.id] !== undefined) return format(this.labels.siteNote, { site: p.name });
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

    /** What was typed, where it belongs in the offer. */
    textChanged(e) {
        const before = copy(this.offer);
        const after = editOffer(before, copy(this.sec), e.detail, this.at);
        this.typing = e.detail;
        let any = false;
        for (const k of EDITED) {
            if (JSON.stringify(after[k]) === JSON.stringify(before[k])) continue;
            any = true;
            if (after[k] === undefined) delete this.offer[k];
            else this.offer[k] = copy(after[k]);
        }
        if (any) changed(this.offer);
    }

    write() {
        this.writing = true;
    }

    leaveText() {
        this.typing = null;
    }

    putBack(e) {
        (this.offer.inputs ||= {})[e.detail] = true;
        changed(this.offer);
    }

    more() {
        sv.fields = { ...sv.fields, [this.sec.id]: !this.fieldsOpen };
    }

    setFact(e, { f }) {
        (this.offer.about ||= {})[f.id] = e.target.value;
        typed(this.offer, f.id);
    }

    factAuto(e, { f }) {
        backToAuto(this.offer, f.id);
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
        changed(this.offer);
    }

    flipTemplateText() {
        this.showTemplateText = !this.showTemplateText;
    }

    /** This offer's state of the section (made when first changed). */
    state() {
        this.offer.sections ||= {};
        this.offer.sections[this.sec.id] ||= {};
        return this.offer.sections[this.sec.id];
    }
}
