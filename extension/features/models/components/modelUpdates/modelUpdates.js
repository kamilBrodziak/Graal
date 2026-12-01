// <g-model-updates>: the model's updates (newest first) – each a version, a date, its points (one per line, "- " for
// a sub-point; in another language its translation) and whether it shows. Minor / Major update add one dated today
// (a major one starts with "Major redesign, all files replaced…").
import { Component, format } from '../../../../core/ui/component/component.js';
import { confirmModal } from '../../../../core/ui/dom.js';
import { ownTr, setTr } from '../../../../core/lang.js';
import { nextVersion, todayIso, currentVersion } from '../../../../core/text.js';
import { mp, translating } from '../../model-data.js';

const toText = items =>
    (items || [])
        .map(x =>
            x
                .split('\n')
                .map((l, j) => (j ? `  ${l}` : l))
                .join('\n')
        )
        .join('\n');
const fromText = txt => {
    const out = [];
    for (const line of txt.split('\n')) {
        if (/^\s*-\s+/.test(line) && out.length) out[out.length - 1] += `\n- ${line.replace(/^\s*-\s+/, '')}`;
        else if (line.trim()) out.push(line.trim());
    }
    return out;
};

export class ModelUpdates extends Component {
    static sheets = ['../model.css'];
    mp = mp;

    get current() {
        return format(this.labels.current, { v: currentVersion(mp.model.updates) });
    }

    get minorLabel() {
        return format(this.labels.minor, { v: nextVersion(mp.model.updates, false) });
    }

    get majorLabel() {
        return format(this.labels.major, { v: nextVersion(mp.model.updates, true) });
    }

    get rows() {
        const tr = translating();
        return (mp.model.updates || []).map((u, i) => ({
            key: i,
            u,
            i,
            on: u.on !== false,
            text: tr ? toText(ownTr(u, 'items', mp.lang) || []) : toText(u.items),
            placeholder: tr ? toText(u.items) : this.labels.points,
            fieldKey: `upd:${i}`,
            lines: Math.max(2, toText(u.items).split('\n').length),
        }));
    }

    get none() {
        return !(mp.model.updates || []).length;
    }

    addMinor() {
        this.add(false);
    }

    addMajor() {
        this.add(true);
    }

    setVersion(e, { r }) {
        r.u.version = e.currentTarget.value;
    }

    setDate(e, { r }) {
        r.u.date = e.currentTarget.value;
    }

    showIt(e, { r }) {
        r.u.on = e.detail;
    }

    async dropUpdate(e, { r }) {
        if (await confirmModal(this.labels.removeAsk)) mp.model.updates.splice(r.i, 1);
    }

    editText(e, { r }) {
        const items = fromText(e.currentTarget.value);
        if (translating()) setTr(r.u, 'items', mp.lang, items);
        else r.u.items = items;
    }

    add(major) {
        const updates = mp.model.updates || (mp.model.updates = []);
        updates.unshift({ version: nextVersion(updates, major), date: todayIso(), items: [major ? format(this.labels.majorText, { v: currentVersion(updates) }) : ''], on: true });
        mp.model.updatedAt = new Date().toISOString();
    }
}
