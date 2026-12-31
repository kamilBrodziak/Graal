// <g-sell-offer-page>: an offer's page (#/sell/<id>) – where it's listed and its sales on top, then its tabs (the offer:
// price, contents, condition, delivery; its description, typed in its finished text; the photos, from a folder) beside
// the preview as each portal gets it. Your private note is under the name (never on a portal); Record a sale… opens the
// form as a popup (while there's a copy left to sell); ⋯ has Add a note and Delete, which asks first. Every change is saved
// by itself.
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate, toast } from '../../../../core/ui/dom.js';
import { teachStatus } from '../../teaching.js';
import { sellTemplate } from '../../../../app/state.js';
import { sv, current, changed, removeOffer, OFFER_TABS, portals, langFor, startFill, refreshOffers } from '../../sell-data.js';
import { langLabel } from '../../../../core/lang.js';
import { offerName } from '../../offers.js';
import { soldOut } from '../../stock.js';
import { dataVersion } from '../../../../app/reactive-state.js';
import { offerSections, pickOfferSection } from '../../offer-sections.js';

export class SellOfferPage extends Component {
    static sheets = ['../../../models/components/page.css'];
    asking = false;
    selling = false;
    /** you're in the note (empty too): it stays shown */
    inNote = false;
    /** asked for in ⋯: the field gets the focus */
    noteAsked = false;

    get offer() {
        return current();
    }

    get missing() {
        return !this.offer;
    }

    get missingText() {
        return format(this.labels.notFound, { id: sv.id });
    }

    get heading() {
        return offerName(this.offer) || this.labels.noGame;
    }

    get facts() {
        const o = this.offer;
        return [
            this.labels[`type_${o.type}`],
            format(this.labels.created, { date: fmtDate(o.createdAt) }),
            o.updatedAt !== o.createdAt ? format(this.labels.changed, { date: fmtDate(o.updatedAt) }) : '',
        ].filter(Boolean);
    }

    get noteShown() {
        return this.inNote || !!(this.offer.notes || '').trim();
    }

    get moreItems() {
        return [
            ...(this.noteShown ? [] : [{ key: 'note', name: this.labels.addNote, sub: this.labels.noteHint }]),
            { key: 'remove', name: this.labels.remove, sub: this.labels.removeHint, danger: true },
        ];
    }

    /** The template's sections for this type of offer. */
    get sections() {
        return offerSections(this.offer);
    }

    /** The text typed is one language's: which one, when the portals get several. */
    get langNote() {
        const all = portals();
        const portal = all.find(p => p.id === sv.pv) || all[0];
        const several = new Set(all.flatMap(p => p.langs)).size > 1;
        return portal && several ? format(this.labels.langNote, { lang: langLabel(langFor(portal)) }) : '';
    }

    get canSell() {
        return !soldOut(this.offer);
    }

    /** Which tab's form shows. */
    get on() {
        return Object.fromEntries(OFFER_TABS.map(id => [id, sv.otab === id]));
    }

    get template() {
        return sellTemplate('sell');
    }

    get removeText() {
        return format(this.labels.removeAsk, { game: this.heading });
    }

    /** The portals you sell on: taught ones to put the offer up on (where it's listed already says so). */
    get putItems() {
        return portals().map(p => {
            const taught = teachStatus(p).state !== 'none';
            const listed = this.offer.listings?.[p.id]?.url;
            return { key: p.id, name: p.name, sub: !taught ? this.labels.notTaught : listed ? this.labels.listedThere : '' };
        });
    }

    async putUp(e) {
        const portal = portals().find(p => p.id === e.detail);
        if (!portal) return;
        try {
            const r = await startFill(this.offer, portal);
            if (r !== 'opened') toast(format(this.labels[`put_${r}`], { portal: portal.name }), 'error');
        } catch (err) {
            toast(format(this.labels.put_failed, { error: err.message }), 'error');
        }
    }

    connectedCallback() {
        // the offers follow your collection, a sync while the page is open too
        this.watch(() => dataVersion.value, refreshOffers, { now: true });
    }

    openSale() {
        this.selling = true;
    }

    closeSale() {
        this.selling = false;
    }

    /** A section clicked in the preview: up in the form. */
    pickSection(e) {
        pickOfferSection(e.detail, { scroll: true });
    }

    more(e) {
        if (e.detail === 'remove') this.asking = true;
        else {
            this.inNote = true;
            this.noteAsked = true;
        }
    }

    openNote() {
        this.inNote = true;
    }

    setNote(e) {
        this.offer.notes = e.currentTarget.value;
        changed(this.offer);
    }

    closeNote() {
        this.inNote = false;
        this.noteAsked = false;
    }

    cancelAsk() {
        this.asking = false;
    }

    removeIt() {
        const id = sv.id;
        location.hash = '#/sell';
        removeOffer(id);
    }
}
