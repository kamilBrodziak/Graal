// <g-sell-template-translations>: the Translations tab – every text of the sell template worth translating, English
// next to its translation in the language edited (the page switched to a language besides English for this tab),
// grouped: the titles, each section (its name opens it), the variables, each portal's own titles. "Missing" shows only
// what isn't translated yet; a row you type into stays until you switch the filter or the language.
import { Component, format } from '../../../../core/ui/component/component.js';
import { BASE, LANGS, hasTr, langLabel } from '../../../../core/lang.js';
import { sellTemplateTexts } from '../../template.js';
import { sp, ui, setTab, pickSection, headingText, allPortals } from '../../sell-template-data.js';

/** Rows whose name is a field of the template (worded by a label); the others are an item's or a variable's id. */
const NAMED = ['title', 'field'];

export class SellTemplateTranslations extends Component {
    static sheets = ['../../../models/components/model.css'];
    sp = sp;
    touched = new Set();
    touchedLang = '';

    get noLangs() {
        return !LANGS.some(l => l.id !== BASE);
    }

    get fromTo() {
        return format(this.labels.fromTo, { lang: langLabel(sp.lang) });
    }

    get all() {
        sp.rev;
        return sellTemplateTexts(sp.t).map(g => ({ ...g, rows: g.rows.map(r => ({ ...r, missing: !hasTr(r.obj, r.field, sp.lang) })) }));
    }

    get missingCount() {
        return this.all.reduce((n, g) => n + g.rows.filter(r => r.missing).length, 0);
    }

    get filters() {
        return [
            { id: 'missing', label: format(this.labels.missing, { n: this.missingCount }), warn: this.missingCount > 0 },
            { id: 'all', label: this.labels.all },
        ];
    }

    get filter() {
        return ui.onlyMissing ? 'missing' : 'all';
    }

    get groups() {
        const kept = this.touchedLang === sp.lang ? this.touched : new Set();
        return this.all
            .map(g => {
                const rows = g.rows.filter(r => !ui.onlyMissing || r.missing || kept.has(r.key));
                const n = g.rows.filter(r => r.missing).length;
                return {
                    id: g.id,
                    g,
                    name: this.groupName(g),
                    badge: n ? format(this.labels.missingIn, { n }) : this.labels.done,
                    badgeCls: n ? 'badge warn' : 'badge accent',
                    rows: rows.map(r => ({
                        key: r.key,
                        obj: r.obj,
                        field: r.field,
                        en: r.obj[r.field],
                        long: String(r.obj[r.field] || '').length > 60,
                        what: format(this.labels[`what_${r.what}`], { id: NAMED.includes(r.what) ? this.labels[`field_${r.name}`] : r.name }),
                    })),
                };
            })
            .filter(g => g.rows.length);
    }

    get allDone() {
        return ui.onlyMissing && !this.groups.length;
    }

    get allDoneText() {
        return format(this.labels.allDone, { lang: langLabel(sp.lang) });
    }

    pickFilter(e) {
        ui.onlyMissing = e.detail === 'missing';
        this.touched = new Set();
    }

    openGroup(e, { g }) {
        if (g.id === '@titles') return setTab('titles');
        if (g.id === '@vars') return setTab('vars');
        if (g.g.portal) return setTab('portals');
        pickSection(g.id);
    }

    /** A row typed into stays on the Missing list until the filter or the language changes. */
    touch(e, { r }) {
        if (this.touchedLang !== sp.lang) {
            this.touchedLang = sp.lang;
            this.touched = new Set();
        }
        if (!this.touched.has(r.key)) this.touched = new Set([...this.touched, r.key]);
    }

    groupName(g) {
        if (g.id === '@titles') return this.labels.titles;
        if (g.id === '@vars') return this.labels.vars;
        if (g.portal) return format(this.labels.portalTitles, { portal: allPortals().find(p => p.id === g.portal)?.name || g.portal });
        return headingText(g.sec) || `${this.labels[`kind_${g.sec.kind}`] || g.sec.kind} · ${g.sec.id}`;
    }
}
