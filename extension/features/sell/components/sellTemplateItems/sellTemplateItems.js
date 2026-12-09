// <g-sell-template-items sec={section}>: a section's items – phrases each offer ticks (list, condition, payment: on
// here = ticked to start with), lines (about the game) or delivery methods: a method's name, its usual price, the
// places it's available at (personal pickup: one per line) and what it does on a portal that handles delivery
// itself (kept, shown without its price, or left out). Texts in the language edited; + adds one, × removes one.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { BASE, langLabel, ownTr, setTr } from '../../../../core/lang.js';
import { CONTROLLED_RULES, freeItemId } from '../../template.js';
import { sp, keyOf } from '../../sell-template-data.js';

export class SellTemplateItems extends Component {
    static sheets = ['../../../models/components/model.css', '../sell-editor.css'];
    sec = prop();
    sp = sp;

    get canEdit() {
        return !sp.readOnly;
    }

    get isDelivery() {
        return this.sec.kind === 'delivery';
    }

    /** about: lines always shown (when their variables are filled); the others are ticked per offer */
    get ticks() {
        return this.sec.kind !== 'about';
    }

    get itemLook() {
        return this.ticks ? '' : 'plain';
    }

    get heading() {
        return this.labels[`head_${this.sec.kind}`] || this.labels.head_list;
    }

    get addText() {
        return this.labels[`add_${this.sec.kind}`] || this.labels.add_list;
    }

    get placesLabel() {
        return sp.lang === BASE ? this.labels.places : format(this.labels.placesIn, { lang: langLabel(sp.lang) });
    }

    get rules() {
        return CONTROLLED_RULES.map(id => ({ id, label: this.labels[`rule_${id}`] }));
    }

    get rows() {
        return (this.sec.items || []).map(it => ({
            key: keyOf(it),
            it,
            on: it.on !== false,
            fieldKey: `item:${this.sec.id}:${it.id}`,
            places: ((sp.lang === BASE ? it.places : ownTr(it, 'places', sp.lang)) || []).join('\n'),
            placesBase: sp.lang === BASE ? '' : (it.places || []).join('\n'),
            rule: it.controlled || 'keep',
        }));
    }

    setOn(e, { r }) {
        r.it.on = e.detail;
    }

    rename(e, { r }) {
        r.it.id = e.currentTarget.value.replace(/\W/g, '');
    }

    setPrice(e, { r }) {
        r.it.price = e.currentTarget.value.trim();
    }

    setPlaces(e, { r }) {
        const lines = e.currentTarget.value.split('\n').filter(x => x.trim());
        if (sp.lang === BASE) r.it.places = lines;
        else setTr(r.it, 'places', sp.lang, lines);
    }

    setRule(e, { r }) {
        r.it.controlled = e.currentTarget.value;
    }

    removeItem(e, { r }) {
        const list = this.sec.items;
        list.splice(list.indexOf(r.it), 1);
    }

    addItem() {
        const prefix = { delivery: 'method', about: 'line' }[this.sec.kind] || 'item';
        const fresh = { id: freeItemId(this.sec, prefix), text: '' };
        if (this.sec.kind === 'delivery') Object.assign(fresh, { price: '', places: [], on: true, controlled: 'keep' });
        else if (this.ticks) fresh.on = true;
        this.sec.items = this.sec.items || [];
        this.sec.items.push(fresh);
    }
}
