// <g-profile-editor ed={e}>: the capture panel's site profile editor – where this shop shows each value. The layouts
// as pills (＋ a fallback tried when the ones before find nothing), a compact table per part (products, bundles, the
// order): the value picked, ⌖ pick it on the page, × forget it; under it the layout's test on this page, run again
// after every pick. `ed` and what it does: ../../capture/profile-editor.js.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { FIELDS } from '../../profiles.js';
import { ITEM_KEYS, MEMBER_KEYS, ORDER_KEYS } from '../../capture/profile-editor.js';

const money = (n, c) => `${(Math.round(Number(n || 0) * 100) / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${c || ''}`.trim();
const firstLine = t => {
    const s = String(t || '').split(/\n+/)[0];
    return s.length > 60 ? `${s.slice(0, 60)}…` : s;
};

export class ProfileEditor extends Component {
    ed = prop();

    get layout() {
        return this.ed.prof.layouts[this.ed.li];
    }

    get pk() {
        return this.ed.picks[this.layout.id] || {};
    }

    get headingText() {
        return format(this.labels.heading, { host: this.ed.host });
    }

    get layoutTabs() {
        return this.ed.prof.layouts.map((x, k) => ({ key: x.id, k, name: x.name, cls: k === this.ed.li ? 'ptab on' : 'ptab' }));
    }

    get canMoveEarlier() {
        return this.ed.li > 0;
    }

    get canRemoveLayout() {
        return this.ed.prof.layouts.length > 1;
    }

    get sections() {
        const L = this.labels;
        const item = this.layout.item;
        const pk = this.pk;
        const items = ITEM_KEYS.filter(k => k !== 'local' || this.ed.lang).map(k =>
            this.rowOf(k, format(L[`i_${k}`], { lang: this.ed.lang }), L[`ih_${k}`], pk[k]?.text || (k === 'second' ? '' : item[`${k}Sample`]) || '', k === 'name' || k === 'price')
        );
        const members = MEMBER_KEYS.map(k => this.rowOf(k, L[`i_${k}`], L[`ih_${k}`], pk[k]?.text || (k === 'm1' ? item.members?.sample : '') || '', false));
        const order = ORDER_KEYS.map(f => {
            const r = this.layout.fields[f];
            return this.rowOf(`f:${f}`, L[`o_${f}`], r?.label ? format(L.after, { label: firstLine(r.label) }) : '', r?.sample || '', false);
        });
        return [
            { id: 'items', name: L.secProducts, rows: items },
            { id: 'members', name: L.secBundles, rows: members },
            { id: 'order', name: L.secOrder, rows: order },
        ];
    }

    get msgText() {
        const m = this.ed.msg;
        return !m ? '' : typeof m === 'string' ? this.labels[m] : m.error;
    }

    get hasTest() {
        return Boolean(this.ed.tested);
    }

    get testCls() {
        return this.ed.tested?.found ? 'ptest' : 'ptest none';
    }

    get testHead() {
        const t = this.ed.tested;
        if (!t?.found) return this.labels.findsNothing;
        const n = t.order.items.length;
        return format(n === 1 ? this.labels.foundOne : this.labels.foundN, { n }) + (t.used.products === 'profile' ? '' : this.labels.byDefault);
    }

    get testItems() {
        const t = this.ed.tested;
        if (!t?.found) return [];
        const L = this.labels;
        return t.order.items.map((it, i) => ({
            key: i,
            text: [
                `${it.qty > 1 ? `${it.qty} × ` : ''}${it.name} – ${money(it.price, it.currency)}${it.tax ? format(L.plusTax, { tax: money(it.tax) }) : ''}`,
                it.local,
                it.variant ? format(L.variant, { v: it.variant }) : '',
                it.bundle ? format(it.bundleName ? L.bundleNamed : L.bundle, { name: it.bundleName, n: it.members.length }) : '',
            ]
                .filter(Boolean)
                .join(' · '),
        }));
    }

    get testFields() {
        const t = this.ed.tested;
        if (!t) return [];
        return FIELDS.map(f => ({
            key: f,
            name: this.labels[`o_${f}`],
            value: f === 'date' ? t.order.date || '–' : t.order.summary[f] ? money(t.order.summary[f].amount) : '–',
            how: t.used[f] || '',
            cls: t.used[f] === 'profile' ? 'tf on' : 'tf',
        }));
    }

    get deleteLabel() {
        return this.ed.confirmDelete ? this.labels.deleteAgain : this.labels.deleteProfile;
    }

    rowOf(key, name, hint, shown, required) {
        const picking = this.ed.picking === key;
        return {
            key,
            name,
            hint: hint || '',
            value: picking ? this.labels.clickOnPage : shown ? `“${firstLine(shown)}”` : required ? this.labels.required : this.labels.notPicked,
            full: shown,
            valueCls: picking ? 'pval picking' : shown ? 'pval' : required ? 'pval need' : 'pval muted',
            empty: !shown,
            pkCls: picking ? 'pk on' : 'pk',
        };
    }

    setName(e) {
        this.ed.prof.name = e.currentTarget.value;
    }

    setLayoutName(e) {
        this.layout.name = e.currentTarget.value;
    }

    pickLayout(e, { t }) {
        this.ed.hooks.selectLayout(t.k);
    }

    addLayout() {
        this.ed.hooks.addLayout();
    }

    moveEarlier() {
        this.ed.hooks.moveEarlier();
    }

    removeLayout() {
        this.ed.hooks.removeLayout();
    }

    pickValue(e, { r }) {
        this.ed.hooks.pick(r.key);
    }

    forgetValue(e, { r }) {
        this.ed.hooks.forget(r.key);
    }

    testAgain() {
        this.ed.hooks.test();
    }

    deleteProfile() {
        this.ed.hooks.remove();
    }

    cancelEdit() {
        this.ed.hooks.cancel();
    }

    saveProfile() {
        this.ed.hooks.save();
    }
}
