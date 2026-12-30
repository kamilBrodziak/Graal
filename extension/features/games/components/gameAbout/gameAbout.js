// <g-game-about>: the General tab – what BGG says about the game (its blurb; players, the counts the community finds
// best, time, age, weight, categories, mechanics, how much it depends on its language, the languages it's out in, the
// box), your copies in your BGG collection (edition, where from, condition, comments – when it's there more than
// once, each) and its editions in your languages. Details come with Sync; the CSV export has some of them (players,
// time, weight, the community's polls).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { boxOf, boxText, countsText, statusList, yearText } from '../../bgg.js';
import { pricesOn } from '../../view.js';
import { money } from '../../games-data.js';
import { syncNote } from '../../../../app/bgg-sync.js';

/** "60–90" or "60" (a range BGG gives as two numbers). */
const range = (a, b) => (!a && !b ? '' : !b || a === b ? String(a || b) : !a ? String(b) : `${a}–${b}`);
/** Editions shown before "+N more". */
const MAX_EDITIONS = 12;

export class GameAbout extends Component {
    static css = false;
    static sheets = ['../games.css'];
    item = prop();

    /** Said while its details weren't read from BGG: they come with the next Sync, or need one that works. */
    get noDetails() {
        return this.item.detailsAt ? '' : syncNote('details', this.labels.noDetails);
    }

    get facts() {
        const it = this.item;
        const L = this.labels;
        const p = it.polls || {};
        const players = range(it.minPlayers, it.maxPlayers);
        const community = [p.best?.length ? format(L.best, { n: countsText(p.best) }) : '', p.recommended?.length ? format(L.recommended, { n: countsText(p.recommended) }) : '']
            .filter(Boolean)
            .join(' · ');
        const box = boxOf(it);
        const rows = [
            ['year', yearText(it)],
            ['players', [players, community].filter(Boolean).join(' · ')],
            ['time', range(it.minPlayTime, it.maxPlayTime) && format(L.minutes, { n: range(it.minPlayTime, it.maxPlayTime) })],
            ['age', [it.minAge ? `${it.minAge}+` : '', p.age ? format(L.communityAge, { n: p.age }) : ''].filter(Boolean).join(' · ')],
            ['weight', it.ratings?.weight ? format(L.weightOf, { n: it.ratings.weight.toFixed(2) }) : ''],
            ['categories', (it.categories || []).join(', ')],
            ['mechanics', (it.mechanics || []).join(', ')],
            ['language', p.language ? L[`language_${p.language}`] : ''],
            ['languages', (it.languages || []).join(', ')],
            ['box', box ? this.boxLine(box) : ''],
        ];
        return rows.filter(([, v]) => v).map(([id, value]) => ({ id, label: L[`fact_${id}`], value }));
    }

    /** Your entries in your BGG collection (a game can be there more than once). */
    get copies() {
        const L = this.labels;
        const list = this.item.copies || [];
        return list.map((c, i) => {
            const e = c.edition;
            const name = e?.name || (list.length > 1 ? format(L.copyN, { n: i + 1 }) : L.yourCopy);
            const lines = [
                e ? [e.year, (e.langs || []).join(', '), (e.publishers || []).slice(0, 2).join(', ')].filter(Boolean).join(' · ') : '',
                e?.box ? this.boxLine({ ...e.box, yours: true, edition: '' }) : '',
                c.quantity > 1 ? format(L.quantity, { n: c.quantity }) : '',
                c.from ? format(L.from, { from: c.from }) : '',
                c.location ? format(L.location, { where: c.location }) : '',
                c.value && pricesOn() ? format(L.value, { value: money(c.value.price, c.value.currency) }) : '',
                c.condition ? format(L.condition, { text: c.condition }) : '',
                c.comment ? format(L.comment, { text: c.comment }) : '',
                c.privateComment ? format(L.privateComment, { text: c.privateComment }) : '',
                c.wishlistPriority ? format(L.wishlistPriority, { n: c.wishlistPriority }) : '',
                c.wishlistComment ? format(L.wishlistComment, { text: c.wishlistComment }) : '',
            ].filter(Boolean);
            return { key: c.collid || String(i), name, badges: statusList({ status: c.status }), lines };
        });
    }

    get hasCopies() {
        return this.copies.length > 0;
    }

    /** BGG's editions of the game in your languages (and your copies'). */
    get editions() {
        return (this.item.versions || []).slice(0, MAX_EDITIONS).map(v => ({
            key: v.id,
            name: v.name || this.labels.unnamed,
            line: [v.year, (v.langs || []).join(', '), (v.publishers || []).slice(0, 2).join(', '), v.box ? this.boxLine({ ...v.box, edition: '' }) : ''].filter(Boolean).join(' · '),
        }));
    }

    get moreEditions() {
        const n = (this.item.versions || []).length - MAX_EDITIONS;
        return n > 0 ? format(this.labels.moreEditions, { n }) : '';
    }

    /** "296 × 296 × 72 mm, 1.9 kg (your edition: …)". */
    boxLine(box) {
        const L = this.labels;
        const size = [boxText(box), box.kg ? format(L.kg, { n: box.kg }) : ''].filter(Boolean).join(', ');
        if (!box.edition) return size;
        return format(box.yours ? L.boxYours : L.boxBgg, { size, edition: box.edition });
    }
}
