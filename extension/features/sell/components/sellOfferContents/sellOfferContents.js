// <g-sell-offer-contents offer={offer}>: what the offer sells, as chips – the game, expansions, upgrades, accessories,
// the inserts (with Models turned on: Settings › Features) and the sleeves on the cards. A click on one: its name, the
// edition's language, a note, its own price, leave it out. "+ Add" has the rest of the game's things in your
// collection, sleeves and anything you type. A new offer has them from your collection; changing its kind asks whether
// to start the contents again from it.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { newId } from '../../../../core/id.js';
import { changed, restartOffer, typed, backToAuto, couldAdd } from '../../sell-data.js';
import { features } from '../../../../app/reactive-state.js';
import { OFFER_TYPES, ITEM_KINDS } from '../../offers.js';

export class SellOfferContents extends Component {
    static sheets = ['../../../models/components/model.css'];
    offer = prop(null);
    asking = false;
    q = '';

    /** The offer's kinds: an insert offer needs Models. */
    get types() {
        return OFFER_TYPES.filter(id => id !== 'insert' || this.models).map(id => ({ id, label: this.labels[`type_${id}`] }));
    }

    get models() {
        return features().myModels;
    }

    get kinds() {
        return ITEM_KINDS.map(id => ({ id, label: this.labels[`kind_${id}`] }));
    }

    get items() {
        return this.offer.items || [];
    }

    get itemChips() {
        return this.items.map(it => ({
            it,
            name: it.name || this.labels.noName,
            more: [it.lang, it.note].filter(Boolean).join(', '),
            hint: this.labels[`kind_${it.kind}`],
            langTyped: !!this.offer.typed?.[`lang:${it.id}`] && !!it.ref,
        }));
    }

    get insertChips() {
        return this.models ? (this.offer.inserts || []).map((x, i) => ({ key: String(i), x, i, name: x.name || this.labels.kind_insert, hint: this.labels.kind_insert })) : [];
    }

    get sleeves() {
        return (this.offer.sleeves || []).map((s, i) => ({ key: String(i), s, i }));
    }

    get sleevesLabel() {
        const n = this.sleeves.reduce((sum, r) => sum + (Number(r.s.count) || 0), 0);
        return n ? format(this.labels.nSleeves, { n }) : this.labels.sleeves;
    }

    get sleevesTyped() {
        return !!this.offer.typed?.sleeves && this.items.some(x => x.ref);
    }

    get empty() {
        return !this.items.length && !this.insertChips.length;
    }

    get priced() {
        return !this.offer.setOnly;
    }

    get currency() {
        return this.offer.price?.currency || '';
    }

    get candidates() {
        const q = this.q.trim().toLowerCase();
        return couldAdd(this.offer)
            .filter(c => c.name.toLowerCase().includes(q))
            .map(c => ({ ...c, kindName: this.labels[`kind_${c.kind}`] }));
    }

    /** What you typed as an entry of your own, of each kind. */
    get freeText() {
        const name = this.q.trim();
        if (!name) return [];
        return [...ITEM_KINDS, ...(this.models ? ['insert'] : [])].map(kind => ({ kind, label: format(this.labels.addAs, { name, kind: this.labels[`kind_${kind}`] }) }));
    }

    get askText() {
        return format(this.labels.restartAsk, { type: this.labels[`type_${this.offer.type}`] });
    }

    get askPoints() {
        return [this.labels.restartWhat, this.labels.restartKeeps];
    }

    pickType(e) {
        this.offer.type = e.target.value;
        changed(this.offer);
        this.asking = true;
    }

    keepContents() {
        this.asking = false;
    }

    restart() {
        restartOffer(this.offer);
        this.asking = false;
    }

    setItem(e, { c }) {
        c.it[e.target.name] = e.target.value;
        if (e.target.name === 'lang') typed(this.offer, `lang:${c.it.id}`);
        else changed(this.offer);
    }

    followLang(e, { c }) {
        backToAuto(this.offer, `lang:${c.it.id}`);
    }

    setItemPrice(e, { c }) {
        c.it.price = e.target.value === '' ? null : Number(e.target.value);
        changed(this.offer);
    }

    leaveOut(e, { c }) {
        this.offer.items = this.items.filter(x => x.id !== c.it.id);
        changed(this.offer);
    }

    setInsert(e, { c }) {
        c.x[e.target.name] = e.target.value;
        changed(this.offer);
    }

    leaveInsertOut(e, { c }) {
        this.offer.inserts.splice(c.i, 1);
        changed(this.offer);
    }

    setSleeve(e, { r }) {
        r.s[e.target.name] = e.target.value;
        typed(this.offer, 'sleeves');
    }

    removeSleeve(e, { r }) {
        this.offer.sleeves.splice(r.i, 1);
        typed(this.offer, 'sleeves');
    }

    addSleeve() {
        (this.offer.sleeves ||= []).push({ count: '', brand: '', size: '', microns: '' });
        typed(this.offer, 'sleeves');
    }

    followSleeves() {
        backToAuto(this.offer, 'sleeves');
    }

    newSearch() {
        this.q = '';
    }

    typeName(e) {
        this.q = e.currentTarget.value;
    }

    addOne(e, { c }) {
        if (c.insert) (this.offer.inserts ||= []).push(c.insert);
        else (this.offer.items ||= []).push({ ...c.item, id: newId('i') });
        changed(this.offer);
    }

    addFree(e, { f }) {
        const name = this.q.trim();
        if (f.kind === 'insert') (this.offer.inserts ||= []).push({ name, material: '', url: '' });
        else (this.offer.items ||= []).push({ id: newId('i'), kind: f.kind, name });
        changed(this.offer);
    }
}
