// <g-sell-template-rail>: the sell template page's left column – the tabs (Titles, Variables, Sections, Portals,
// Translations, Versions), on Sections the outline of the sections (each with the portals that leave it out) – pick
// one to edit it, drag it to move it; Find a setting (a title, a variable, a section, an item: Ctrl+K); how many
// sections each portal you sell on gets.
import { Component, format } from '../../../../core/ui/component/component.js';
import { BASE, hasTr } from '../../../../core/lang.js';
import { searchByName } from '../../../../core/search.js';
import { sellTemplateTexts, TITLE_KEYS } from '../../template.js';
import { portalAsks } from '../../portals.js';
import { sp, ui, TABS, setTab, pickSection, moveSection, headingText, keyOf, firstOther, goToKey, portals, sectionOn } from '../../sell-template-data.js';
import { state } from '../../../../app/state.js';

export class SellTemplateRail extends Component {
    static sheets = ['../../../models/components/model.css'];
    ui = ui;
    dragFrom = -1;
    dragTo = -1;

    get canEdit() {
        return !sp.readOnly;
    }

    get dragOn() {
        return sp.readOnly ? 'false' : 'true';
    }

    /** What Translations would show missing: in the language edited, or the first one besides English. */
    get missing() {
        const lang = sp.lang !== BASE ? sp.lang : firstOther();
        if (lang === BASE) return 0;
        return sellTemplateTexts(sp.t)
            .flatMap(g => g.rows)
            .filter(r => !hasTr(r.obj, r.field, lang)).length;
    }

    get tabs() {
        sp.rev;
        const counts = { vars: (sp.t.vars || []).length, sections: sp.t.sections.length, portals: portals().length, translations: this.missing || '✓', versions: state.sellTemplates.length };
        return TABS.map(id => ({ id, label: this.labels[`tab_${id}`], count: counts[id], warn: id === 'translations' && this.missing > 0 }));
    }

    get onSections() {
        return ui.tab === 'sections';
    }

    get rows() {
        const ps = portals();
        return sp.t.sections.map((sec, i) => {
            const skipped = ps.filter(p => !sectionOn(sec, p.id) || portalAsks(sec.kind, p));
            const off = ps.length > 0 && skipped.length === ps.length;
            const kind = format(this.labels.kindIs, { kind: this.labels[`kind_${sec.kind}`] || sec.kind });
            return {
                key: keyOf(sec),
                index: i,
                id: sec.id,
                icon: sec.icon || '',
                name: this.nameOf(sec),
                hint: skipped.length ? `${kind} · ${format(this.labels.leftOut, { portals: skipped.map(p => p.name).join(', ') })}` : kind,
                skipped: skipped.length && !off ? `−${skipped.length}` : '',
                cls: { oi: true, on: sec.id === ui.sel, off, over: i === this.dragTo && this.dragFrom !== i },
            };
        });
    }

    get portalRows() {
        return portals().map(p => ({ id: p.id, name: p.name, n: sp.t.sections.filter(sec => sectionOn(sec, p.id) && !portalAsks(sec.kind, p)).length }));
    }

    get noPortals() {
        return !portals().length;
    }

    /** Find a setting: the titles, the variables, the sections, the items. */
    get search() {
        return q => searchByName(this.index(), q, { limit: 12 });
    }

    pickTab(e) {
        setTab(e.detail);
    }

    pick(e, { o }) {
        pickSection(o.id);
    }

    dragStart(e, { o }) {
        this.dragFrom = o.index;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', o.id);
    }

    dragOver(e, { o }) {
        if (this.dragFrom < 0) return;
        e.preventDefault();
        this.dragTo = o.index;
    }

    dragLeave(e, { o }) {
        if (this.dragTo === o.index) this.dragTo = -1;
    }

    drop(e, { o }) {
        e.preventDefault();
        moveSection(this.dragFrom, o.index);
        this.dragEnd();
    }

    dragEnd() {
        this.dragFrom = -1;
        this.dragTo = -1;
    }

    pickFound(e) {
        const it = e.detail;
        if (it.key) goToKey(it.key);
        else if (it.sel) pickSection(it.sel);
        else setTab(it.tab);
    }

    /** A section's name in the outline: its heading, else what kind it is and its id. */
    nameOf(sec) {
        return headingText(sec) || `${this.labels[`kind_${sec.kind}`] || sec.kind} · ${sec.id}`;
    }

    /** Everything Find a setting can find. */
    index() {
        const t = sp.t;
        const out = TABS.map(id => ({ name: this.labels[`tab_${id}`], where: this.labels.tabWord, tab: id }));
        for (const key of TITLE_KEYS) out.push({ name: this.labels[`title_${key}`] || key, where: this.labels.tab_titles, key: `title:${key}` });
        for (const v of t.vars || []) out.push({ name: v.label || v.id, where: this.labels.tab_vars, key: `tvar:${v.id}` });
        for (const sec of t.sections) {
            const name = this.nameOf(sec);
            out.push({ name, where: this.labels.section, sel: sec.id });
            for (const it of sec.items || []) if (it.text) out.push({ name: it.text.replace(/\*\*/g, ''), where: name, key: `item:${sec.id}:${it.id}` });
        }
        return out;
    }
}
