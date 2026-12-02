// <g-model-basics>: the Basics tab – the game (suggested from your BGG collection; any name works), the title
// (generated from the template's pattern unless it's your own: the MakerWorld and forum titles under it), the
// expansions and upgrades (<g-model-expansions>), the Printables summary, and where it's published (links and dates:
// Sync and the site panel fill them in).
import { Component, format } from '../../../../core/ui/component/component.js';
import { langLabel, ownTr, setTr } from '../../../../core/lang.js';
import { shortenTitle } from '../../../../core/text.js';
import { statusBadgeList, gameSuggestMeta } from '../../../games/badges.js';
import { search, findGame, isOwned, yearText } from '../../../games/bgg.js';
import { state, setGameName } from '../../../../app/state.js';
import { siteIdFromUrl, profileIdFromUrl } from '../../published.js';
import { mp, ui, titleIsCustom, titleOn, translating, changed, template } from '../../model-data.js';
import { SITES } from '../../../publish/sites.js';

const MW_MAX = SITES.makerworld.titleMax;
const LINK_SITES = ['printables', 'makerworld', 'forum'];

export class ModelBasics extends Component {
    static sheets = ['../model.css'];
    mp = mp;
    ui = ui;

    get custom() {
        return titleIsCustom();
    }

    get titleNow() {
        return titleOn('printables');
    }

    get counter() {
        return format(this.labels.counter, { n: this.titleNow.length, max: MW_MAX });
    }

    get counterCls() {
        return this.titleNow.length > MW_MAX ? 'small over' : 'small muted';
    }

    get mwOwn() {
        return (ownTr(mp.model, 'titleMakerWorld', mp.lang) || '').trim();
    }

    get mwLine() {
        if (this.titleNow.length <= MW_MAX && !this.mwOwn) return '';
        const t = titleOn('makerworld');
        return format(this.mwOwn ? this.labels.mwOwn : this.labels.mwShort, { title: t, n: t.length, max: MW_MAX });
    }

    get forumTitle() {
        return titleOn('forum');
    }

    /** The template has an Upgrades slot (a list item @upgrades): the model lists its upgrades too. */
    get hasUpgrades() {
        mp.rev;
        return template().sections.some(s => (s.items || []).some(i => i.id === '@upgrades'));
    }

    get linked() {
        const id = mp.model.bggId;
        return id ? state.bgg.items[id] : null;
    }

    get linkedHref() {
        return this.linked ? `https://boardgamegeek.com/boardgame/${this.linked.id}` : '';
    }

    get linkedYear() {
        return this.linked ? yearText(this.linked) : '';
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
                placeholder: this.labels[`link_${site}`],
                date: (p?.date || '').slice(0, 10),
                updated: (p?.updated || '').slice(0, 10),
                off: !p?.url,
            };
        });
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

    setCustom(e) {
        mp.model.customTitle = e.detail;
        if (e.detail && !(mp.model.title || '').trim()) mp.model.title = this.titleNow;
    }

    editMwTitle() {
        const v = prompt(format(this.labels.mwPrompt, { lang: langLabel(mp.lang), max: MW_MAX }), titleOn('makerworld'));
        if (v === null) return;
        setTr(mp.model, 'titleMakerWorld', mp.lang, v.trim() === shortenTitle(this.titleNow, MW_MAX) ? '' : v.trim().slice(0, MW_MAX));
    }

    async setLocalName(e) {
        await setGameName(mp.model.game, mp.lang, e.currentTarget.value);
        changed();
    }

    /** the game's list of expansions / upgrades changed (games.json): the title and the preview follow */
    extrasChanged() {
        changed();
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
}
