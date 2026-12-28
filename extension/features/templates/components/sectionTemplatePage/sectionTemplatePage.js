// <g-section-template-page>: a section template (#/templates/model, /sell, /list, /month, /year, /want: template-data.js `mt.kind`) – its
// sections on the left (and what's filled in on each model or offer: the titles, the inputs; for sale portals their
// text style and own titles), the section picked as one rich text (<g-template-editor>) with the sites it shows on,
// the offer types it's for, its versions (a language's, a site's own), the records that keep their own text for it,
// and beside it a record as the template writes it (<g-template-preview>), the section picked outlined. What they
// share is ../../template-data.js.
import { Component, format } from '../../../../core/ui/component/component.js';
import { toast } from '../../../../core/ui/dom.js';
import { LANGS, langLabel } from '../../../../core/lang.js';
import { DEFAULT_FORUM_TITLE } from '../../../models/template.js';
import { DEFAULT_TITLE_PATTERN } from '../../../../core/text.js';
import { sectionOn } from '../../sections.js';
import {
    mt,
    kind,
    sites,
    langOfVariant,
    selected,
    pickSection,
    editedText,
    setEditedText,
    addVariant,
    removeVariant,
    toggleSite,
    toggleType,
    setOptional,
    renameSection,
    addSection,
    removeSection,
    moveSection,
    ownTextRecords,
    useOnAll,
    setTitlePattern,
    changed,
} from '../../template-data.js';

/** The model template's sites have their own colour; a sale portal a plain dot. */
const DOT_SITES = ['printables', 'makerworld', 'forum'];
const dotOf = site => (DOT_SITES.includes(site) ? `sdot ${site}` : 'sdot portal');

export class SectionTemplatePage extends Component {
    mt = mt;
    dragFrom = -1;
    confirmAll = false;

    get ready() {
        return !!mt.t;
    }

    get isModel() {
        return mt.kind === 'model';
    }

    get forSale() {
        return !this.isModel && !this.isPost;
    }

    /** A post from your data (a month, a year, want to buy): nothing is filled in on it, only its title is a pattern. */
    get isPost() {
        return !!kind().post;
    }

    get heading() {
        return this.word('title');
    }

    get errorText() {
        return this.word('cantRead');
    }

    get perRecord() {
        return this.word('per');
    }

    get rows() {
        const all = sites();
        return (mt.t?.sections || []).map((s, i) => {
            const on = all.filter(site => sectionOn(s, site.id));
            const many = all.length > DOT_SITES.length;
            const versions = Object.keys(s.variants || {}).length + Object.keys(s.langs || {}).length;
            return {
                id: s.id,
                i,
                name: s.name || this.labels.unnamed,
                cls: ['oi', s.id === mt.sel ? 'on' : '', s.off ? 'optional' : ''].join(' '),
                dots: many ? [] : on.map(site => ({ key: site.id, cls: dotOf(site.id) })),
                count: many ? `${on.length}/${all.length}` : '',
                own: versions ? format(this.labels.ownVersions, { n: versions }) : '',
            };
        });
    }

    get inputsCls() {
        return ['oi', mt.sel === '@inputs' ? 'on' : ''].join(' ');
    }

    get titlesCls() {
        return ['oi', mt.sel === '@titles' ? 'on' : ''].join(' ');
    }

    get portalsCls() {
        return ['oi', mt.sel === '@portals' ? 'on' : ''].join(' ');
    }

    get onInputs() {
        return mt.sel === '@inputs';
    }

    get onTitles() {
        return mt.sel === '@titles' && this.isModel;
    }

    get onSaleTitles() {
        return mt.sel === '@titles' && this.forSale;
    }

    get onPostTitle() {
        return mt.sel === '@titles' && this.isPost;
    }

    get hasInputs() {
        return !this.isPost;
    }

    get titlesLabel() {
        return this.isPost ? this.labels.postTitle : this.labels.titles;
    }

    get titleVarsHint() {
        return this.word('titleVars');
    }

    get titleLangs() {
        return LANGS.map(l => ({ id: l.id, label: langLabel(l.id) }));
    }

    get onPortals() {
        return mt.sel === '@portals';
    }

    get section() {
        return selected();
    }

    get sectionName() {
        return selected()?.name || '';
    }

    get optional() {
        return !!selected()?.off;
    }

    get optionalLabel() {
        return this.word('optional');
    }

    get optionalHint() {
        return this.word('optionalHint');
    }

    get siteSwitches() {
        const sec = selected();
        if (!sec) return [];
        return sites().map(site => ({ id: site.id, name: site.name, on: sectionOn(sec, site.id), dot: dotOf(site.id) }));
    }

    get hasTypes() {
        return !!kind().types;
    }

    get typeSwitches() {
        const sec = selected();
        const all = kind().types || [];
        if (!sec) return [];
        return all.map(t => ({ id: t, name: this.labels[`type_${t}`], on: !sec.types?.length || sec.types.includes(t) }));
    }

    /** Every site's version, then each language's, then each site with its own. */
    get variantTabs() {
        const sec = selected();
        if (!sec) return [];
        const langs = Object.keys(sec.langs || {});
        const own = Object.keys(sec.variants || {});
        const name = id => sites().find(s => s.id === id)?.name || id;
        return [
            { id: '', label: own.length || langs.length ? this.labels.variantOthers : this.labels.variantAll },
            ...langs.map(l => ({ id: `lang:${l}`, label: format(this.labels.variantLang, { lang: langLabel(l) }) })),
            ...own.map(site => ({ id: site, label: format(this.labels.variantSite, { site: name(site) }) })),
        ];
    }

    /** Languages and sites that may get their own version (none yet; a site the section shows on). */
    get variantChoices() {
        const sec = selected();
        if (!sec) return [];
        const langs = kind()
            .langs(mt.t)
            .filter(l => !sec.langs?.[l])
            .map(l => ({ key: `lang:${l}`, name: format(this.labels.versionIn, { lang: langLabel(l) }) }));
        const own = sites()
            .filter(site => sectionOn(sec, site.id) && !sec.variants?.[site.id])
            .map(site => ({ key: site.id, name: site.name }));
        return [...langs, ...own];
    }

    get addVariantLabel() {
        return !this.isModel ? this.labels.addVersion : this.labels.addVariant;
    }

    get variantNote() {
        const l = langOfVariant(mt.variant);
        if (l) return format(this.labels.variantLangNote, { lang: langLabel(l) });
        if (!mt.variant) return selected()?.variants || selected()?.langs ? this.labels.variantOthersNote : this.labels.variantAllNote;
        return format(this.labels.variantSiteNote, { site: sites().find(s => s.id === mt.variant)?.name || mt.variant });
    }

    get text() {
        mt.rev;
        return editedText();
    }

    get ownText() {
        const n = ownTextRecords().length;
        if (!n) return '';
        return n === 1 ? this.word('ownTextOne') : format(this.word('ownTextN'), { n });
    }

    get confirmAllText() {
        return format(this.word('useOnAllAsk'), { n: ownTextRecords().length });
    }

    get usingText() {
        return this.word('usingTemplate');
    }

    get titlePattern() {
        return mt.t?.titlePattern || '';
    }

    get forumTitlePattern() {
        return mt.t?.forumTitlePattern || '';
    }

    get defaultPattern() {
        return DEFAULT_TITLE_PATTERN;
    }

    get defaultForumPattern() {
        return DEFAULT_FORUM_TITLE;
    }

    pick(e, { r }) {
        this.confirmAll = false;
        pickSection(r.id);
    }

    dragStart(e, { r }) {
        this.dragFrom = r.i;
        e.dataTransfer.effectAllowed = 'move';
    }

    dragOver(e) {
        if (this.dragFrom < 0) return;
        e.preventDefault();
        e.currentTarget.classList.add('over');
    }

    dragLeave(e) {
        e.currentTarget.classList.remove('over');
    }

    drop(e, { r }) {
        e.preventDefault();
        e.currentTarget.classList.remove('over');
        moveSection(this.dragFrom, r.i);
        this.dragFrom = -1;
    }

    add() {
        addSection(this.labels.newSection);
    }

    pickTitles() {
        mt.sel = '@titles';
    }

    pickInputs() {
        mt.sel = '@inputs';
    }

    pickPortals() {
        mt.sel = '@portals';
    }

    setTitle(e) {
        setTitlePattern('titlePattern', e.currentTarget.value);
    }

    setForumTitle(e) {
        setTitlePattern('forumTitlePattern', e.currentTarget.value);
    }

    pickTitleLang(e) {
        mt.lang = e.detail;
    }

    titleEdited() {
        changed();
    }

    rename(e) {
        renameSection(e.currentTarget.value);
    }

    flipSite(e, { s }) {
        toggleSite(s.id);
    }

    flipType(e, { t }) {
        toggleType(t.id);
    }

    dropSection() {
        removeSection();
    }

    flipOptional(e) {
        setOptional(e.currentTarget.checked);
    }

    pickVariant(e) {
        mt.variant = e.detail;
    }

    newVariant(e) {
        addVariant(e.detail);
    }

    dropVariant() {
        removeVariant(mt.variant);
    }

    textChanged(e) {
        setEditedText(e.detail);
    }

    askUseOnAll() {
        this.confirmAll = true;
    }

    cancelUseOnAll() {
        this.confirmAll = false;
    }

    async useTemplateOnAll() {
        this.confirmAll = false;
        const n = await useOnAll();
        toast(format(this.word('usedOnAll'), { n }));
    }

    /** A text in the kind's words (<key>_sell, <key>_month…; a list post's: also <key>_sell, a post's: <key>_post), else the model template's. */
    word(key) {
        const ways = [mt.kind, mt.kind === 'list' && 'sell', this.isPost && 'post'].filter(Boolean).map(w => `${key}_${w}`);
        return this.labels[ways.find(k => k in this.labels) || key];
    }
}
