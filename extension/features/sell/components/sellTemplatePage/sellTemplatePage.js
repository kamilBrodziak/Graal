// <g-sell-template-page>: the sell offer template (#/templates/sell) – its title with the version shown (an older one
// read-only), the language its texts are edited in and "+ Section" (a section of any kind); the rail on the left (the
// tabs, the outline of the sections, Find a setting, the portals), the open tab (Titles, Variables, a section,
// Portals, Translations, Versions) and the sticky preview of sample offers. What they share is sell-template-data.js.
import { Component, format } from '../../../../core/ui/component/component.js';
import { BASE, langLabel } from '../../../../core/lang.js';
import { state, latestSellTemplate } from '../../../../app/state.js';
import { SELL_KINDS } from '../../template.js';
import { sp, ui, setLang, addSection, openVersion, selected, sharedId } from '../../sell-template-data.js';

export class SellTemplatePage extends Component {
    static sheets = ['../../../models/components/page.css'];
    sp = sp;
    ui = ui;

    get heading() {
        return sp.readOnly ? format(this.labels.readOnlyTitle, { v: sp.t.version }) : this.labels.title;
    }

    get canEdit() {
        return !sp.readOnly;
    }

    get version() {
        sp.rev;
        return String(sp.t.version);
    }

    get versions() {
        sp.rev;
        const latest = latestSellTemplate().version;
        return [...state.sellTemplates]
            .sort((a, b) => b.version - a.version)
            .map(x => ({ id: String(x.version), label: format(x.version === latest ? this.labels.versionLatest : this.labels.versionOld, { v: x.version }) }));
    }

    get onTranslations() {
        return ui.tab === 'translations';
    }

    get addItems() {
        return SELL_KINDS.map(k => ({ key: k, name: this.labels[`kind_${k}`], sub: this.labels[`kindHint_${k}`] }));
    }

    get facts() {
        sp.rev;
        const v = sp.t.version;
        return [format(v === latestSellTemplate().version ? this.labels.versionIsLatest : this.labels.versionIs, { v }), format(this.labels.sectionsN, { n: sp.t.sections.length })];
    }

    get readOnlyNote() {
        return format(this.labels.readOnlyNote, { v: sp.t.version, latest: latestSellTemplate().version });
    }

    get sameIdNote() {
        const id = sharedId(sp.t);
        return id ? format(this.labels.sameId, { id }) : '';
    }

    get showLangBar() {
        return sp.lang !== BASE && ui.tab !== 'translations' && ui.tab !== 'versions';
    }

    get langNote() {
        return format(this.labels.editingLang, { lang: langLabel(sp.lang) });
    }

    get on() {
        return { [ui.tab]: true };
    }

    get section() {
        return ui.tab === 'sections' ? selected() : null;
    }

    pickVersion(e) {
        const v = Number(e.currentTarget.value);
        openVersion(v === latestSellTemplate().version ? undefined : v);
    }

    pickLang(e) {
        setLang(e.detail);
    }

    add(e) {
        addSection(e.detail);
    }

    openLatest() {
        openVersion();
    }
}
