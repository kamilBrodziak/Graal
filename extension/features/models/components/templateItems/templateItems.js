// <g-template-items sec={section}>: a list section's items – each with its id (models remember their ticks by it), its
// text in the language edited, whether new models have it ticked, and under ⋯ when it ticks itself (a file name
// matching a regex) and the old text Import recognises it by; the slots: each model's own items, the game's
// expansions and its upgrades (one of each in the whole template). ↑ / ↓ move a row, × removes it.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { tp, keyOf } from '../../template-data.js';

const SLOTS = ['@custom', '@expansions', '@upgrades'];

export class TemplateItems extends Component {
    static sheets = ['../model.css'];
    sec = prop();
    tp = tp;
    opened = new Set();

    get canEdit() {
        return !tp.readOnly;
    }

    get rows() {
        const sid = this.sec.id;
        return (this.sec.items || []).map(it => {
            const key = keyOf(it);
            const open = this.opened.has(key);
            const up = it.id === '@upgrades';
            return {
                key,
                it,
                plain: !SLOTS.includes(it.id),
                group: it.id === '@expansions' || up,
                fieldKey: it.id === '@expansions' ? `slot:${sid}` : up ? `slot:${sid}:up` : `item:${sid}:${it.id}`,
                slotLabel: up ? this.labels.upgradesSlot : this.labels.expansionsSlot,
                slotHint: up ? this.labels.upgradesHint : this.labels.expansionsHint,
                placeholder: up ? this.labels.upgradesPlaceholder : this.labels.expansionsPlaceholder,
                open,
                optIcon: open ? '⌃' : '⋯',
                when: it.when || '',
                match: it.match || '',
                autoNote: it.when ? format(this.labels.autoNote, { when: it.when }) : '',
            };
        });
    }

    /** Each slot once: own items per section, expansions and upgrades in the whole template. */
    get canCustom() {
        return !this.has(this.sec, '@custom');
    }

    get canExpansions() {
        return !tp.t.sections.some(s => this.has(s, '@expansions'));
    }

    get canUpgrades() {
        return !tp.t.sections.some(s => this.has(s, '@upgrades'));
    }

    tick(e, { r }) {
        r.it.on = e.currentTarget.checked;
    }

    rename(e, { r }) {
        r.it.id = e.currentTarget.value.replace(/\W/g, '');
    }

    setWhen(e, { r }) {
        const v = e.currentTarget.value;
        if (v) r.it.when = v;
        else delete r.it.when;
    }

    setMatch(e, { r }) {
        const v = e.currentTarget.value;
        if (v) r.it.match = v;
        else delete r.it.match;
    }

    toggleOpen(e, { r }) {
        const next = new Set(this.opened);
        if (next.has(r.key)) next.delete(r.key);
        else next.add(r.key);
        this.opened = next;
    }

    up(e, { r }) {
        this.move(r.it, -1);
    }

    down(e, { r }) {
        this.move(r.it, 1);
    }

    removeItem(e, { r }) {
        const list = this.sec.items;
        list.splice(list.indexOf(r.it), 1);
    }

    /** A new item goes before the section's own items (they stay last), and opens its options. */
    addItem() {
        const list = (this.sec.items = this.sec.items || []);
        const at = list.findIndex(x => x.id === '@custom');
        const ids = new Set(list.map(x => x.id));
        let n = list.length + 1;
        while (ids.has(`item${n}`)) n++;
        list.splice(at < 0 ? list.length : at, 0, { id: `item${n}`, text: '', on: true });
        this.opened = new Set([...this.opened, keyOf(list[at < 0 ? list.length - 1 : at])]);
    }

    addCustom() {
        this.add({ id: '@custom' });
    }

    addExpansions() {
        this.add({ id: '@expansions' });
    }

    addUpgrades() {
        this.add({ id: '@upgrades', text: '**Upgrades**' });
    }

    add(item) {
        this.sec.items = this.sec.items || [];
        this.sec.items.push(item);
    }

    has(sec, id) {
        return (sec.items || []).some(x => x.id === id);
    }

    move(it, d) {
        const list = this.sec.items;
        const i = list.indexOf(it);
        const j = i + d;
        if (i < 0 || j < 0 || j >= list.length) return;
        list.splice(i, 1);
        list.splice(j, 0, it);
    }
}
