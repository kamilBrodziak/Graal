// <g-model-section sec={section}>: one section of the template on the Description tab – on / off for this model, its
// heading (the sites it's limited to, a forum spoiler, "not on <site>" when the preview's site doesn't get it), and its
// content by kind: text (the template's, or this model's own), list (items to tick, each with this model's own text
// if you want one; your own items; the expansions / upgrades slot from Basics), features, updates, links, plans.
// Translating: a template text without a translation can be translated right here (saved in the template).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { fillVars, inline, paragraphs } from '../../../../core/md.js';
import { langLabel, tr, hasTr, ownTr, setTr, ownTrIn, setTrIn, spliceTr, needsWords } from '../../../../core/lang.js';
import { state, gameNames } from '../../../../app/state.js';
import { itemOn, buildVars, showsOn, plansFor, planVars, PUBLISH_SITES, enabledExpansions, enabledUpgrades } from '../../template.js';
import { mp, template, ctx, pvSite, translating, saveTemplateTr, sectionHeading } from '../../model-data.js';
import { marks } from '../../../../core/ui/marks.js';
import { SITES } from '../../../publish/sites.js';

export class ModelSection extends Component {
    static sheets = ['../model.css'];
    sec = prop();
    mp = mp;

    /** This model's state of the section (read only: own() makes it when a handler writes). */
    get st() {
        return mp.model.sections?.[this.sec.id] || {};
    }

    get on() {
        return !this.st.off;
    }

    get vars() {
        mp.rev;
        return buildVars(mp.model, template());
    }

    get heading() {
        const sec = this.sec;
        if (sec.kind === 'updates') return this.labels.updates;
        return sectionHeading(sec);
    }

    get headKey() {
        return `heading:${this.sec.id}`;
    }

    get headCls() {
        return { untr: marks.untr.has(this.headKey), invalid: marks.invalid.has(this.headKey) };
    }

    /** Shown on the sites the preview's site isn't one of. */
    get published() {
        return !this.st.off && showsOn(this.sec, pvSite());
    }

    get badges() {
        const sec = this.sec;
        const out = [];
        if (Array.isArray(sec.sites)) out.push({ key: 'sites', cls: 'badge', label: sec.sites.map(s => PUBLISH_SITES.find(x => x.id === s)?.label || s).join(' + '), hint: this.labels.sitesHint });
        if (!showsOn(sec, pvSite())) out.push({ key: 'not', cls: 'badge warn', label: format(this.labels.notOn, { site: SITES[pvSite()].name }), hint: this.labels.notOnHint });
        if (sec.spoiler) out.push({ key: 'spoiler', cls: 'badge', label: this.labels.spoiler, hint: this.labels.spoilerHint });
        out.push({ key: 'kind', cls: 'badge', label: this.labels[`kind_${sec.kind}`] || sec.kind, hint: '' });
        return out;
    }

    get headingTr() {
        const sec = this.sec;
        return sec.kind !== 'updates' && this.missing(sec, 'heading') ? { base: sec.heading, key: this.headKey } : null;
    }

    get trTitle() {
        return format(this.labels.trTitle, { lang: langLabel(mp.lang) });
    }

    /* ---------- text ---------- */

    get isText() {
        return this.sec.kind === 'text';
    }

    get textKey() {
        return `sec:${this.sec.id}:text`;
    }

    get ownText() {
        const st = this.st;
        const ownEn = typeof st.text === 'string';
        const ownHere = translating() ? typeof ownTr(st, 'text', mp.lang) === 'string' : ownEn;
        return ownHere || (ownEn && translating()) || !this.sec.text;
    }

    get templateHtml() {
        return paragraphs(fillVars(tr(this.sec, 'text', mp.lang) || '', this.vars) || '');
    }

    get textTr() {
        return this.missing(this.sec, 'text') ? { base: this.sec.text, key: this.textKey } : null;
    }

    get suggestions() {
        return (tr(this.sec, 'suggestions', mp.lang) || []).map((text, i) => ({ key: i, text, shown: `"${text}"` }));
    }

    get canReset() {
        return !!this.sec.text && (!translating() || typeof ownTr(this.st, 'text', mp.lang) === 'string');
    }

    get textCls() {
        return { tpl: true, untr: marks.untr.has(this.textKey), invalid: marks.invalid.has(this.textKey) };
    }

    /* ---------- list ---------- */

    get isList() {
        return this.sec.kind === 'list';
    }

    get items() {
        mp.rev;
        const sec = this.sec;
        const st = this.st;
        const vars = this.vars;
        const c = ctx();
        return (sec.items || []).map(it => {
            const base = { key: it.id, id: it.id };
            if (it.id === '@custom') return { ...base, custom: true, rows: this.customRows() };
            if (it.id === '@expansions' || it.id === '@upgrades') {
                const up = it.id === '@upgrades';
                const names = up ? enabledUpgrades(mp.model, c) : enabledExpansions(mp.model, c);
                const notes = mp.model[up ? 'upgradeNotes' : 'expansionNotes'] || {};
                const slotKey = up ? `slot:${sec.id}:up` : `slot:${sec.id}`;
                return {
                    ...base,
                    slot: true,
                    html: inline(fillVars(tr(it, 'text', mp.lang), vars) ?? tr(it, 'text', mp.lang) ?? ''),
                    grouped: !!(it.text || '').trim(),
                    note: up ? this.labels.upgradesFrom : this.labels.expansionsFrom,
                    names: names.map(n => ({ key: n, text: notes[n] ? `${n} – ${notes[n]}` : n })),
                    slotKey,
                    slotTr: names.length && this.missing(it, 'text') ? { base: it.text, find: t => t.sections.find(s => s.id === sec.id)?.items?.find(i => i.id === it.id) } : null,
                };
            }
            const key = `item:${sec.id}:${it.id}`;
            const on = itemOn(mp.model, sec, it, c);
            const ownEn = typeof st.overrides?.[it.id] === 'string';
            const ownHere = translating() ? typeof ownTrIn(st, 'overrides', it.id, mp.lang) === 'string' : ownEn;
            const tplText = tr(it, 'text', mp.lang);
            const text = fillVars(tplText, vars);
            const explicit = typeof st.items?.[it.id] === 'boolean';
            return {
                ...base,
                item: true,
                on,
                fieldKey: key,
                editing: ownHere || (translating() && ownEn),
                viaTr: translating(),
                own: st.overrides?.[it.id] ?? '',
                trBase: st.overrides?.[it.id] ?? tplText,
                html: inline(text === null ? tplText : text),
                cls: { txt: true, dim: text === null, untr: marks.untr.has(key), invalid: marks.invalid.has(key) },
                rowCls: on ? 'it2' : 'it2 off',
                auto: !!it.when && !explicit,
                autoHint: format(this.labels.autoHint, { when: it.when }),
                backToAuto: explicit && !!it.when,
                ownHere,
                tplText,
                itemTr: on && !ownHere && this.missing(it, 'text') ? { base: it.text, find: t => t.sections.find(s => s.id === sec.id)?.items?.find(i => i.id === it.id) } : null,
            };
        });
    }

    get baseLangNow() {
        return !translating();
    }

    /* ---------- links, plans ---------- */

    get isLinks() {
        return this.sec.kind === 'links';
    }

    get isPlans() {
        return this.sec.kind === 'plans';
    }

    get isFeatures() {
        return this.sec.kind === 'features';
    }

    get isUpdates() {
        return this.sec.kind === 'updates';
    }

    get plans() {
        mp.rev;
        const names = gameNames(mp.lang);
        return plansFor(this.sec, mp.model, state.plans.items).map(p => {
            const v = planVars(p, '', { lang: mp.lang, gameNames: names });
            return { key: p.id, game: v.game, text: v.text ? ` – ${v.text}` : '' };
        });
    }

    get plansNote() {
        return this.sec.spoiler ? `${this.labels.plansFrom} ${this.labels.plansSpoiler}` : this.labels.plansFrom;
    }

    /* ---------- handlers ---------- */

    /** Typing or clicking in a section makes it the one the preview outlines. */
    pickMe() {
        if (mp.sec !== this.sec.id) mp.sec = this.sec.id;
    }

    toggleSection(e) {
        if (e.detail) delete this.own().off;
        else this.own().off = true;
    }

    translateHeading(e) {
        saveTemplateTr(t => t.sections.find(s => s.id === this.sec.id), 'heading', e.currentTarget.value);
    }

    translateText(e) {
        saveTemplateTr(t => t.sections.find(s => s.id === this.sec.id), 'text', e.currentTarget.value);
    }

    translateItem(e, { it }) {
        saveTemplateTr((it.slotTr || it.itemTr).find, 'text', e.currentTarget.value);
    }

    customize() {
        setTr(this.own(), 'text', mp.lang, tr(this.sec, 'text', mp.lang) || '');
    }

    useTemplate() {
        if (translating()) setTr(this.own(), 'text', mp.lang, '');
        else delete this.own().text;
    }

    insert(e, { s }) {
        const st = this.own();
        const tplText = tr(this.sec, 'text', mp.lang) || '';
        const ownEn = typeof st.text === 'string';
        const cur = translating() ? (ownTr(st, 'text', mp.lang) ?? (ownEn ? '' : tplText)) : ownEn ? st.text : this.sec.text || '';
        setTr(st, 'text', mp.lang, `${(cur || '').trim()}\n\n${s.text}`.trim());
    }

    tick(e, { it }) {
        const st = this.own();
        st.items = { ...(st.items || {}), [it.id]: e.currentTarget.checked };
    }

    backToAuto(e, { it }) {
        delete this.own().items[it.id];
    }

    override(e, { it }) {
        setTrIn(this.own(), 'overrides', it.id, mp.lang, it.tplText);
    }

    resetItem(e, { it }) {
        const st = this.own();
        setTrIn(st, 'overrides', it.id, mp.lang, translating() ? '' : undefined);
        if (st.overrides && !Object.keys(st.overrides).length) delete st.overrides;
    }

    editOverride(e, { it }) {
        const st = this.own();
        st.overrides = { ...(st.overrides || {}), [it.id]: e.currentTarget.value };
    }

    editCustom(e, { c }) {
        this.own().custom[c.i] = e.currentTarget.value;
    }

    dropCustom(e, { c }) {
        this.own().custom.splice(c.i, 1);
        spliceTr(this.own(), 'custom', c.i, 1);
    }

    addCustom() {
        const st = this.own();
        st.custom = [...(st.custom || []), ''];
    }

    /** This model's state of the section, made when it's first written. */
    own() {
        const m = mp.model;
        if (!m.sections) m.sections = {};
        if (!m.sections[this.sec.id]) m.sections[this.sec.id] = {};
        return m.sections[this.sec.id];
    }

    /** A template text that has no translation in this language yet (and gets published): translate it here. */
    missing(obj, key) {
        return translating() && this.published && needsWords(obj?.[key]) && !hasTr(obj, key, mp.lang);
    }

    customRows() {
        return (this.st.custom || []).map((txt, i) => ({ key: i, i, txt, fieldKey: `custom:${this.sec.id}:${i}` }));
    }
}
