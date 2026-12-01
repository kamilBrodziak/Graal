// <g-template-rail>: the template page's left column – the tabs (Titles, Variables, Sections, Translations, Versions),
// on Sections the outline: every section, those of the listing (Printables, MakerWorld) and those only the forum
// gets, each with the sites it shows on – pick one to edit it, drag it to move it; Find a setting (a title, a
// variable, a section, an item: Ctrl+K); how many sections each site gets.
import { Component, format } from '../../../../core/ui/component/component.js';
import { BASE, hasTr } from '../../../../core/lang.js';
import { searchByName } from '../../../../core/search.js';
import { showsOn, templateTexts } from '../../template.js';
import { SITES } from '../../../publish/sites.js';
import { tp, ui, TABS, SITE_IDS, setTab, pickSection, moveSection, groupOf, headingText, keyOf, firstOther, goToKey } from '../../template-data.js';
import { state } from '../../../../app/state.js';

export class TemplateRail extends Component {
    static sheets = ['../model.css'];
    ui = ui;
    dragFrom = -1;
    dragTo = -1;

    get canEdit() {
        return !tp.readOnly;
    }

    get dragOn() {
        return tp.readOnly ? 'false' : 'true';
    }

    /** What Translations would show missing: in the language edited, or the first one besides English. */
    get missing() {
        const lang = tp.lang !== BASE ? tp.lang : firstOther();
        if (lang === BASE) return 0;
        return templateTexts(tp.t)
            .flatMap(g => g.rows)
            .filter(r => !hasTr(r.obj, r.field, lang)).length;
    }

    get tabs() {
        tp.rev;
        const counts = { vars: (tp.t.vars || []).length, sections: tp.t.sections.length, translations: this.missing || '✓', versions: state.templates.length };
        return TABS.map(id => ({ id, label: this.labels[`tab_${id}`], count: counts[id], warn: id === 'translations' && this.missing > 0 }));
    }

    get onSections() {
        return ui.tab === 'sections';
    }

    get groups() {
        const rows = { listing: [], forum: [] };
        tp.t.sections.forEach((sec, i) => {
            const off = !SITE_IDS.some(site => showsOn(sec, site));
            rows[groupOf(sec)].push({
                key: keyOf(sec),
                index: i,
                id: sec.id,
                name: this.nameOf(sec),
                hint: off ? this.labels.nowhere : format(this.labels.kindIs, { kind: this.labels[`kind_${sec.kind}`] || sec.kind }),
                cls: { oi: true, on: sec.id === ui.sel, off, over: i === this.dragTo && this.dragFrom !== i },
                dots: SITE_IDS.map(site => ({ key: site, cls: showsOn(sec, site) ? `sdot ${site}` : 'sdot' })),
            });
        });
        return [
            { id: 'listing', title: this.labels.listing, rows: rows.listing },
            { id: 'forum', title: this.labels.forumOnly, rows: rows.forum },
        ].filter(g => g.rows.length);
    }

    get sites() {
        return SITE_IDS.map(site => ({ id: site, dot: `sdot ${site}`, name: SITES[site].name, n: tp.t.sections.filter(s => showsOn(s, site)).length }));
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
        if (sec.kind === 'updates') return this.labels.kind_updates;
        return headingText(sec) || `${this.labels[`kind_${sec.kind}`] || sec.kind} · ${sec.id}`;
    }

    /** Everything Find a setting can find. */
    index() {
        const t = tp.t;
        const out = [
            { name: this.labels.tab_titles, where: this.labels.tabWord, tab: 'titles' },
            { name: this.labels.titlePattern, where: this.labels.tab_titles, key: 'pattern' },
            { name: this.labels.forumTitle, where: this.labels.tab_titles, key: 'forumPattern' },
            { name: this.labels.tab_vars, where: this.labels.tabWord, tab: 'vars' },
            { name: this.labels.tab_translations, where: this.labels.tabWord, tab: 'translations' },
            { name: this.labels.tab_versions, where: this.labels.tabWord, tab: 'versions' },
        ];
        for (const v of t.vars || []) out.push({ name: v.label || v.id, where: this.labels.tab_vars, key: `tvar:${v.id}` });
        for (const sec of t.sections) {
            const name = this.nameOf(sec);
            out.push({ name, where: this.labels.section, sel: sec.id });
            for (const it of sec.items || []) if (it.text && !it.id.startsWith('@')) out.push({ name: it.text.replace(/\*\*/g, ''), where: name, key: `item:${sec.id}:${it.id}` });
        }
        return out;
    }
}
