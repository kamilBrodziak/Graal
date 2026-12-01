// <g-template-translations>: the Translations tab – every text of the template worth translating, English next to its
// translation in the language edited (the page switched to a language besides English for this tab), grouped by
// section (a group's name opens the section). "Missing" shows only what isn't translated yet; a row you type into
// stays until you switch the filter or the language.
import { Component, format } from '../../../../core/ui/component/component.js';
import { BASE, LANGS, hasTr, langLabel } from '../../../../core/lang.js';
import { showsOn, templateTexts } from '../../template.js';
import { tp, ui, SITE_IDS, setTab, pickSection, headingText } from '../../template-data.js';

export class TemplateTranslations extends Component {
    static sheets = ['../model.css'];
    tp = tp;
    touched = new Set();
    touchedLang = '';

    get noLangs() {
        return !LANGS.some(l => l.id !== BASE);
    }

    get fromTo() {
        return format(this.labels.fromTo, { lang: langLabel(tp.lang) });
    }

    get all() {
        return templateTexts(tp.t).map(g => ({ ...g, rows: g.rows.map(r => ({ ...r, missing: !hasTr(r.obj, r.field, tp.lang) })) }));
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
        const kept = this.touchedLang === tp.lang ? this.touched : new Set();
        return this.all
            .map(g => {
                const rows = g.rows.filter(r => !ui.onlyMissing || r.missing || kept.has(r.key));
                const n = g.rows.filter(r => r.missing).length;
                return {
                    id: g.id,
                    name: this.groupName(g),
                    dots: g.sec ? SITE_IDS.map(site => ({ key: site, cls: showsOn(g.sec, site) ? `sdot ${site}` : 'sdot' })) : [],
                    badge: n ? format(this.labels.missingIn, { n }) : this.labels.done,
                    badgeCls: n ? 'badge warn' : 'badge accent',
                    rows: rows.map(r => ({
                        key: r.key,
                        obj: r.obj,
                        field: r.field,
                        en: r.obj[r.field],
                        long: String(r.obj[r.field] || '').length > 60,
                        what: format(this.labels[`what_${r.what}`] || r.what, { id: r.name }),
                    })),
                };
            })
            .filter(g => g.rows.length);
    }

    get allDone() {
        return ui.onlyMissing && !this.groups.length;
    }

    get allDoneText() {
        return format(this.labels.allDone, { lang: langLabel(tp.lang) });
    }

    pickFilter(e) {
        ui.onlyMissing = e.detail === 'missing';
        this.touched = new Set();
    }

    openGroup(e, { g }) {
        if (g.id === '@titles') return setTab('titles');
        if (g.id === '@vars') return setTab('vars');
        pickSection(g.id);
    }

    /** A row typed into stays on the Missing list until the filter or the language changes. */
    touch(e, { r }) {
        if (this.touchedLang !== tp.lang) {
            this.touchedLang = tp.lang;
            this.touched = new Set();
        }
        if (!this.touched.has(r.key)) this.touched = new Set([...this.touched, r.key]);
    }

    groupName(g) {
        if (g.id === '@titles') return this.labels.titles;
        if (g.id === '@vars') return this.labels.vars;
        if (g.sec.kind === 'updates') return this.labels.updates;
        return headingText(g.sec) || `${this.labels[`kind_${g.sec.kind}`] || g.sec.kind} · ${g.sec.id}`;
    }
}
