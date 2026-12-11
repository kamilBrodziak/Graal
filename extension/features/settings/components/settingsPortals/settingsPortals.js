// <g-settings-portals>: Settings › Portals – the sale portals your offers go to (the Sell template previews them):
// the built-in ones and your own. Each one: whether you sell there, its name, country and "new offer" page, the
// format it takes (plain text, BBCode, HTML), its languages (one or more: the description repeats in each), its
// limits, what its own form asks for (a price, the condition, exchanges: the sell template leaves those sections out
// there) and whether it handles delivery itself; and its teaching – Teach… opens its "new offer" page with the
// teaching panel (features/sell/teach-sync.js), and what's taught (or still missing) shows here. Saved in portals.json
// (features/sell/portals.js).
import { Component, format, currentLanguage } from '../../../../core/ui/component/component.js';
import { confirmModal, fmtDate, toast } from '../../../../core/ui/dom.js';
import { LANGS, langLabel } from '../../../../core/lang.js';
import { rs } from '../../../../app/reactive-state.js';
import { portalList, newPortalId, PORTAL_FORMATS, PORTAL_FIELDS, DELIVERY_MODES } from '../../../sell/portals.js';
import { teachStatus } from '../../../sell/teaching.js';
import { startTeaching } from '../../../sell/teach-sync.js';
import { persistPortals } from '../../settings-data.js';

export class SettingsPortals extends Component {
    opened = new Set();
    newName = '';

    /** Your main currency ("" – the portal follows it when you change it), then your other currencies. */
    get currencies() {
        const main = rs.settings.currency || 'PLN';
        return [{ id: '', label: format(this.labels.currencyMain, { currency: main }) }, ...(rs.settings.currencies || []).filter(c => c !== main).map(c => ({ id: c, label: c }))];
    }

    get formats() {
        return PORTAL_FORMATS.map(id => ({ id, label: this.labels[`format_${id}`] }));
    }

    get deliveries() {
        return DELIVERY_MODES.map(id => ({ id, label: this.labels[`delivery_${id}`] }));
    }

    get rows() {
        const have = LANGS.map(l => l.id);
        return portalList(rs.portals, have).map(p => {
            const open = this.opened.has(p.id);
            return {
                id: p.id,
                p,
                open,
                arrow: open ? '▾' : '▸',
                cls: p.on ? '' : 'off',
                summary: [this.labels[`format_${p.format}`], p.langs.map(langLabel).join(' + '), p.country].filter(Boolean).join(' · '),
                ...this.teaching(p),
                langs: LANGS.map(l => ({ id: l.id, label: l.label, on: p.langs.includes(l.id) })),
                fields: PORTAL_FIELDS.map(f => ({ id: f, label: this.labels[`field_${f}`], on: p.fields[f] })),
                changed: p.builtIn && !!rs.portals.portals?.[p.id] && Object.keys(rs.portals.portals[p.id]).some(k => k !== 'on'),
                own: !p.builtIn,
            };
        });
    }

    get canAdd() {
        return !!this.newName.trim();
    }

    toggle(e, { r }) {
        const next = new Set(this.opened);
        if (next.has(r.id)) next.delete(r.id);
        else next.add(r.id);
        this.opened = next;
    }

    setOn(e, { r }) {
        this.edit(r.id).on = e.detail;
    }

    setText(e, { r }) {
        const key = e.currentTarget.dataset.field;
        this.edit(r.id)[key] = e.currentTarget.value.trim();
    }

    setNumber(e, { r }) {
        const key = e.currentTarget.dataset.field;
        this.edit(r.id)[key] = Math.max(0, Math.round(Number(e.currentTarget.value) || 0));
    }

    setCurrency(e, { r }) {
        this.edit(r.id).currency = e.currentTarget.value;
    }

    setFormat(e, { r }) {
        this.edit(r.id).format = e.currentTarget.value;
    }

    setDelivery(e, { r }) {
        this.edit(r.id).delivery = e.currentTarget.value;
    }

    setLang(e, { r, l }) {
        const langs = r.p.langs.filter(x => x !== l.id);
        if (e.currentTarget.checked) langs.push(l.id);
        // the order of Settings › Languages; a portal always has one
        this.edit(r.id).langs = LANGS.map(x => x.id).filter(id => langs.includes(id));
        if (!this.edit(r.id).langs.length) this.edit(r.id).langs = [l.id];
    }

    setField(e, { r, f }) {
        this.edit(r.id).fields = { ...r.p.fields, [f.id]: e.detail };
    }

    async reset(e, { r }) {
        const ok = await confirmModal(format(this.labels.resetAsk, { portal: r.p.name }), { title: this.labels.resetTitle, ok: this.labels.reset });
        if (!ok) return;
        // whether you sell there and what it was taught stay
        const { on, taught } = rs.portals.portals[r.id] || {};
        rs.portals.portals[r.id] = { ...(on === undefined ? {} : { on }), ...(taught ? { taught } : {}) };
        persistPortals();
    }

    async removePortal(e, { r }) {
        const ok = await confirmModal(format(this.labels.removeAsk, { portal: r.p.name }), { title: this.labels.removeTitle, ok: this.labels.remove });
        if (!ok) return;
        delete rs.portals.portals[r.id];
        persistPortals();
    }

    async teachIt(e, { r }) {
        try {
            const how = await startTeaching(r.p, currentLanguage());
            if (how !== 'opened') toast(this.labels[`teach_${how}`], 'error');
        } catch (err) {
            toast(format(this.labels.teach_failed, { error: err.message }), 'error');
        }
    }

    async forgetTaught(e, { r }) {
        const ok = await confirmModal(format(this.labels.forgetAsk, { portal: r.p.name }), { title: this.labels.forgetTitle, ok: this.labels.forgetTaught });
        if (!ok) return;
        delete this.edit(r.id).taught;
    }

    typeName(e) {
        this.newName = e.currentTarget.value;
    }

    addPortal() {
        const name = this.newName.trim();
        if (!name) return;
        rs.portals.portals ||= {};
        const id = newPortalId(rs.portals, name);
        rs.portals.portals[id] = { name, format: 'text', langs: [LANGS[1]?.id || LANGS[0].id], fields: {}, delivery: 'own', on: true };
        this.newName = '';
        this.opened = new Set([...this.opened, id]);
        persistPortals();
    }

    /** What a portal was taught: its badge, what's missing, the Teach… button's hint. */
    teaching(p) {
        const st = teachStatus(p);
        const field = id => this.labels[`tfield_${id}`] || id;
        const missing = [];
        if (st.missing.length) missing.push(format(this.labels.teachMissing, { fields: st.missing.map(field).join(', ') }));
        if (st.noAnswer.length) missing.push(this.labels.teachNoAnswer);
        if (st.noNext.length) missing.push(format(this.labels.teachNoNext, { screens: st.noNext.map(i => i + 1).join(', ') }));
        return {
            taught: st.state !== 'none',
            teachState: st.state === 'none' ? this.labels.notTaught : format(this.labels[st.state === 'taught' ? 'taughtOn' : 'partlyOn'], { date: fmtDate(st.at), n: st.screens }),
            teachCls: { badge: true, accent: st.state === 'taught', warn: st.state === 'partly' },
            teachMissing: missing.map((t, k) => ({ k, t })),
            teachTitle: p.url ? this.labels.teachTitle : this.labels.teachNoUrl,
            teachHint: p.url ? this.labels.teachHint : this.labels.teachNoUrl,
        };
    }

    /** Your changes to a portal (made when first changed), saved a moment later. */
    edit(id) {
        rs.portals.portals ||= {};
        rs.portals.portals[id] ||= {};
        persistPortals();
        return rs.portals.portals[id];
    }
}
