// <g-template-page>: the description template (#/template) – its title with the version shown (an older one read-only),
// the language its texts are edited in and "+ Section" (a section of any kind, or the forum's sections); the rail on
// the left (the tabs, the outline of the sections, Find a setting, the sites), the open tab (Titles, Variables, a
// section, Translations, Versions) and the sticky preview with sample data. What they share is template-data.js.
import { Component, format } from '../../../../core/ui/component/component.js';
import { toast } from '../../../../core/ui/dom.js';
import { BASE, langLabel } from '../../../../core/lang.js';
import { state, latestTemplate } from '../../../../app/state.js';
import { SECTION_KINDS, hasForumSections } from '../../template.js';
import { tp, ui, setWords, setLang, addSection, addForum, openVersion, selected, usedBy, sharedId } from '../../template-data.js';

export class TemplatePage extends Component {
    static sheets = ['../page.css'];
    tp = tp;
    ui = ui;

    get heading() {
        return tp.readOnly ? format(this.labels.readOnlyTitle, { v: tp.t.version }) : this.labels.title;
    }

    get canEdit() {
        return !tp.readOnly;
    }

    get version() {
        tp.rev;
        return String(tp.t.version);
    }

    get versions() {
        tp.rev;
        const latest = latestTemplate().version;
        return [...state.templates]
            .sort((a, b) => b.version - a.version)
            .map(x => ({ id: String(x.version), label: format(x.version === latest ? this.labels.versionLatest : this.labels.versionOld, { v: x.version, n: usedBy(x.version).length }) }));
    }

    get onTranslations() {
        return ui.tab === 'translations';
    }

    get addItems() {
        const kinds = SECTION_KINDS.map(k => ({ key: k, name: this.labels[`kind_${k}`], sub: this.labels[`kindHint_${k}`] }));
        return hasForumSections(tp.t) ? kinds : [...kinds, { key: '@forum', name: this.labels.forumSections, sub: this.labels.forumSectionsHint }];
    }

    get facts() {
        tp.rev;
        const v = tp.t.version;
        const latest = latestTemplate().version;
        const n = usedBy(v).length;
        const older = state.models.filter(m => m.templateVersion < latest).length;
        return [
            format(v === latest ? this.labels.versionIsLatest : this.labels.versionIs, { v }),
            format(n === 1 ? this.labels.usedByOne : this.labels.usedByN, { n }),
            older ? format(older === 1 ? this.labels.olderOne : this.labels.olderN, { n: older }) : '',
        ].filter(Boolean);
    }

    get readOnlyNote() {
        return format(this.labels.readOnlyNote, { v: tp.t.version, latest: latestTemplate().version });
    }

    get sameIdNote() {
        const id = sharedId(tp.t);
        return id ? format(this.labels.sameId, { id }) : '';
    }

    get showLangBar() {
        return tp.lang !== BASE && ui.tab !== 'translations' && ui.tab !== 'versions';
    }

    get langNote() {
        return format(this.labels.editingLang, { lang: langLabel(tp.lang) });
    }

    get on() {
        return { [ui.tab]: true };
    }

    get section() {
        return ui.tab === 'sections' ? selected() : null;
    }

    connectedCallback() {
        setWords({ saved: this.labels.saved, unsaved: this.labels.unsaved, cantSave: this.labels.cantSave, sameId: this.labels.sameId, newVersion: this.labels.newVersion });
    }

    pickVersion(e) {
        const v = Number(e.currentTarget.value);
        openVersion(v === latestTemplate().version ? undefined : v);
    }

    pickLang(e) {
        setLang(e.detail);
    }

    add(e) {
        if (e.detail !== '@forum') return addSection(e.detail);
        addForum();
        toast(this.labels.forumAdded);
    }

    openLatest() {
        openVersion();
    }
}
