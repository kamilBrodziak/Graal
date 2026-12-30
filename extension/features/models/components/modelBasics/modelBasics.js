// <g-model-basics>: the Basics tab, reading like the listing – the title (generated from the template's pattern until you
// type your own; ⋯: back to it, MakerWorld's shorter one, ALL IN), the game (suggested from your BGG collection; any name
// works), the summary, what it holds (<g-model-holds>) – each a text that turns into a field where you click it, and
// where it's published (links and dates: Sync and the site panel fill them in; ⋯ changes them).
import { Component, format } from '../../../../core/ui/component/component.js';
import { langLabel, ownTr, setTr } from '../../../../core/lang.js';
import { shortenTitle } from '../../../../core/text.js';
import { statusBadgeList, gameSuggestMeta } from '../../../games/badges.js';
import { search, findGame, isOwned, yearText } from '../../../games/bgg.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { marks } from '../../../../core/ui/marks.js';
import { state, setGameName } from '../../../../app/state.js';
import { siteIdFromUrl, profileIdFromUrl } from '../../published.js';
import { mp, ui, titleIsCustom, titleOn, translating, changed } from '../../model-data.js';
import { SITES } from '../../../publish/sites.js';

const MW_MAX = SITES.makerworld.titleMax;
const LINK_SITES = ['printables', 'makerworld', 'forum'];

export class ModelBasics extends Component {
    static sheets = ['../model.css'];
    mp = mp;
    ui = ui;
    /** MakerWorld's title asked for in ⋯ */
    mwOpen = false;
    /** what's being changed of a site: { site, what: 'url' | 'dates' } */
    editing = null;

    get custom() {
        return titleIsCustom();
    }

    get titleNow() {
        return titleOn('printables');
    }

    get translating() {
        return translating();
    }

    get titleText() {
        return this.custom && !this.translating ? (mp.model.title ?? '') : this.titleNow;
    }

    get titleHint() {
        return this.custom ? '' : this.labels.generatedHint;
    }

    get titleCls() {
        return marks.invalid.has('title') ? 'title invalid' : 'title';
    }

    get titleItems() {
        const items = [
            { key: 'mw', name: this.labels.mwItem, sub: this.mwOwn ? this.labels.mwOwn : this.labels.mwShort },
            { key: 'allIn', name: mp.model.allIn ? this.labels.allInOn : this.labels.allIn, sub: this.labels.allInHint },
        ];
        if (this.custom) items.unshift({ key: 'generated', name: this.labels.generated, sub: this.labels.generatedSub });
        else items.unshift({ key: 'own', name: this.labels.customTitle, sub: this.labels.customTitleHint });
        return items;
    }

    get mwMax() {
        return MW_MAX;
    }

    get mwOwn() {
        return (ownTr(mp.model, 'titleMakerWorld', mp.lang) || '').trim();
    }

    get mwShown() {
        return this.mwOpen || !!this.mwOwn || this.titleNow.length > MW_MAX;
    }

    get mwTitle() {
        return titleOn('makerworld');
    }

    get mwNote() {
        return format(this.mwOwn ? this.labels.mwNoteOwn : this.labels.mwNoteShort, { n: this.mwTitle.length, max: MW_MAX });
    }

    get mwHint() {
        return format(this.labels.mwHint, { max: MW_MAX });
    }

    get forumTitle() {
        return titleOn('forum');
    }

    get linked() {
        const id = mp.model.bggId;
        return id ? state.bgg.items[id] : null;
    }

    get linkedHref() {
        return this.linked ? `https://boardgamegeek.com/boardgame/${this.linked.id}` : '';
    }

    get linkedName() {
        return `${this.linked.name} ${yearText(this.linked)} · ${this.labels.shared}`;
    }

    get linkedStatus() {
        return this.linked ? statusBadgeList(this.linked) : [];
    }

    get gameNote() {
        if (this.linked) return '';
        if (!Object.keys(state.bgg.items).length) return this.labels.noCollection;
        return mp.model.game ? this.labels.notInCollection : '';
    }

    get gameNameHere() {
        return translating() && mp.model.game
            ? {
                  label: format(this.labels.localName, { lang: langLabel(mp.lang) }),
                  value: state.games[mp.model.game]?.names?.[mp.lang] || '',
                  placeholder: findGame(state.bgg, { bggId: mp.model.bggId, name: mp.model.game })?.names?.[mp.lang] || mp.model.game,
              }
            : null;
    }

    get links() {
        const m = mp.model;
        return LINK_SITES.map(site => {
            const p = m.published?.[site] || null;
            return {
                id: site,
                name: this.labels[`site_${site}`],
                dot: p?.url ? `sdot ${site}` : 'sdot',
                url: p?.url || '',
                text: this.publishedText(p),
                addable: !p?.url && !(this.editing?.site === site),
                editingUrl: this.editing?.site === site && this.editing.what === 'url',
                editingDates: !!p?.url && this.editing?.site === site && this.editing.what === 'dates',
                placeholder: this.labels[`link_${site}`],
                date: (p?.date || '').slice(0, 10),
                updated: (p?.updated || '').slice(0, 10),
            };
        });
    }

    get linkItems() {
        return [
            { key: 'url', name: this.labels.changeLink },
            { key: 'dates', name: this.labels.changeDates },
        ];
    }

    get gamePlaceholder() {
        return Object.keys(state.bgg.items).length ? this.labels.gamePlaceholder : this.labels.gameExample;
    }

    get focusGame() {
        return !!mp.isNew && !mp.model.game;
    }

    /** the game field's suggestions (<g-suggest-field>): your BGG games, or only the ones you own */
    get findGame() {
        return q =>
            search(
                Object.values(state.bgg.items).filter(i => i.type === 'game'),
                q,
                { limit: 200 }
            )
                .filter(it => !ui.ownedOnly || isOwned(it))
                .slice(0, 12);
    }

    get gameMeta() {
        return gameSuggestMeta;
    }

    pickGame(e) {
        this.setGame(e.detail.name, e.detail.id);
    }

    typeGame(e) {
        this.setGame(e.detail);
    }

    setGame(name, id) {
        const g = id ? state.bgg.items[id] : findGame(state.bgg, { name });
        mp.model.game = name;
        if (g) mp.model.bggId = g.id;
        else delete mp.model.bggId;
    }

    setOwnedOnly(e) {
        ui.ownedOnly = e.detail;
        this.refs.game?.refresh();
    }

    /** Typed over: the title is yours from here on. */
    typeTitle(e) {
        mp.model.customTitle = true;
        mp.model.title = e.currentTarget.value.replace(/\s*\n\s*/g, ' ');
        marks.invalid.delete('title');
    }

    /** Left empty: the generated one again. */
    leaveTitle() {
        if (!(mp.model.title || '').trim()) mp.model.customTitle = false;
    }

    /** A title and a summary are one line, however it wraps. */
    oneLine(e) {
        if (e.key === 'Enter') e.preventDefault();
    }

    /** The generated title as the start of your own. */
    ownTitle() {
        if (!(mp.model.title || '').trim()) mp.model.title = this.titleNow;
        mp.model.customTitle = true;
    }

    pickTitleItem(e) {
        if (e.detail === 'own') this.ownTitle();
        else if (e.detail === 'generated') mp.model.customTitle = false;
        else if (e.detail === 'allIn') mp.model.allIn = !mp.model.allIn;
        else this.mwOpen = true;
    }

    /** MakerWorld's title: empty, or as it's shortened anyway, follows the title. */
    setMwTitle(e) {
        const v = e.currentTarget.value.trim();
        setTr(mp.model, 'titleMakerWorld', mp.lang, v === shortenTitle(this.titleNow, MW_MAX) ? '' : v.slice(0, MW_MAX));
        e.currentTarget.value = this.mwTitle;
        this.mwOpen = false;
    }

    async setLocalName(e) {
        await setGameName(mp.model.game, mp.lang, e.currentTarget.value);
        changed();
    }

    /** the game's list of expansions / upgrades changed (games.json): the title and the preview follow */
    extrasChanged() {
        changed();
    }

    openLink(e, { l }) {
        this.editing = { site: l.id, what: 'url' };
    }

    editLink(e, { l }) {
        this.editing = { site: l.id, what: e.detail };
    }

    closeEdit() {
        this.editing = null;
    }

    linkKeys(e) {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Enter' || e.key === 'Escape') this.editing = null;
    }

    /** A pasted link: the site's id (and MakerWorld's 3MF profile) from it; "published" today unless it has a date. */
    setLink(e, { l }) {
        const site = l.id;
        const url = e.currentTarget.value.trim();
        const p = mp.model.published[site] || {};
        const id = siteIdFromUrl(site, url) || (url.match(/[?&]p=(\d+)/) || [])[1] || '';
        mp.model.published[site] = url
            ? {
                  ...p,
                  url,
                  ...(id ? { id } : {}),
                  ...(site === 'makerworld' && profileIdFromUrl(url) ? { profileId: profileIdFromUrl(url) } : {}),
                  date: p.date || new Date().toISOString(),
              }
            : null;
    }

    setDate(e, { l }) {
        const key = e.currentTarget.dataset.which;
        const p = mp.model.published[l.id];
        if (!p) return;
        const v = e.currentTarget.value;
        if (!v) delete p[key];
        else if ((p[key] || '').slice(0, 10) !== v) p[key] = `${v}T12:00:00.000Z`;
    }

    publishedText(p) {
        if (!p?.url) return this.labels.notPublished;
        const out = [p.date && format(this.labels.publishedOn, { date: fmtDate(p.date) }), p.updated && format(this.labels.updatedOn, { date: fmtDate(p.updated) })];
        return out.filter(Boolean).join(' · ');
    }
}
