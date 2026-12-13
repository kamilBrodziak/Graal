// <g-sell-offer-contents offer={offer}>: what the offer sells – its kind, the items (the game, expansions, upgrades,
// accessories: a name, language, note and own price each), whether they go only as a set, the sleeves on the cards
// and the inserts that come with it (with Models turned on: Settings › Features). A new offer has them from your
// collection; change them freely. Changing its kind asks whether to start the contents again from your collection.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { newId } from '../../../../core/id.js';
import { changed, restartOffer } from '../../sell-data.js';
import { features } from '../../../../app/reactive-state.js';
import { OFFER_TYPES, ITEM_KINDS } from '../../offers.js';

export class SellOfferContents extends Component {
    static sheets = ['../../../models/components/model.css', '../sell-editor.css'];
    offer = prop(null);
    asking = false;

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

    get noItems() {
        return !this.items.length;
    }

    get priced() {
        return !this.offer.setOnly;
    }

    get currency() {
        return this.offer.price?.currency || '';
    }

    get sleeves() {
        return (this.offer.sleeves || []).map((s, i) => ({ key: String(i), s, i }));
    }

    get inserts() {
        return (this.offer.inserts || []).map((x, i) => ({ key: String(i), x, i }));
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

    setItem(e, { it }) {
        it[e.target.name] = e.target.value;
        changed(this.offer);
    }

    setItemPrice(e, { it }) {
        it.price = e.target.value === '' ? null : Number(e.target.value);
        changed(this.offer);
    }

    removeItem(e, { it }) {
        this.offer.items = this.items.filter(x => x !== it);
        changed(this.offer);
    }

    addItem() {
        (this.offer.items ||= []).push({ id: newId('i'), kind: this.items.length ? 'expansion' : 'game', name: '' });
        changed(this.offer);
    }

    setSetOnly(e) {
        this.offer.setOnly = e.detail;
        changed(this.offer);
    }

    setAllIn(e) {
        this.offer.allIn = e.detail;
        changed(this.offer);
    }

    setSleeve(e, { r }) {
        r.s[e.target.name] = e.target.value;
        changed(this.offer);
    }

    removeSleeve(e, { r }) {
        this.offer.sleeves.splice(r.i, 1);
        changed(this.offer);
    }

    addSleeve() {
        (this.offer.sleeves ||= []).push({ count: '', brand: '', size: '', microns: '' });
        changed(this.offer);
    }

    setInsert(e, { r }) {
        r.x[e.target.name] = e.target.value;
        changed(this.offer);
    }

    removeInsert(e, { r }) {
        this.offer.inserts.splice(r.i, 1);
        changed(this.offer);
    }

    addInsert() {
        (this.offer.inserts ||= []).push({ name: '', material: '', url: '' });
        changed(this.offer);
    }
}
