// <g-item-picker editor={ed} item={x} ctx={gameId} row>: "Saves as" – one field saying what a line (or, with `row`,
// a bundle's item) saves as; clicked, a search under it: your games, expansions and upgrades grouped by game (at most
// three, nothing until you type; the context game – the line's, the bundle's – first), each game with "＋ New
// expansion of …" / "＋ New upgrade of …", and "＋ New universal upgrade" last. A pick sets the choice and, for a new
// one, its game: no second field. A line or item just added shows only its search (no field until it's closed).
// Enter picks the first result, Escape closes.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { cleanName } from '../../reader/index.js';
import { chooseAs, pickerResults, targetInfo } from '../../review.js';

export class ItemPicker extends Component {
    static sheets = ['../orders.css'];
    editor = prop();
    item = prop();
    ctx = prop('');
    row = prop(false);
    open = false;
    q = '';

    get cat() {
        return this.editor.s.cat;
    }

    /** what it saves as, in a few words: "The Norwegians · expansion of A Feast for Odin", "New upgrade of Brass" */
    get choiceText() {
        const x = this.item;
        const L = this.labels;
        if (x.choice === 'search') return L.choose;
        if (x.choice === 'skip') return L.skipped;
        if (x.choice === 'new:universal') return L.newUniversalShort;
        // a bundle's new item without a game of its own is for the bundle's (the context one)
        const game = x.baseId || (this.row ? this.ctx : '');
        if (x.choice.startsWith('new:')) return format(L[`newOf_${x.choice.slice(4)}`] || L.newOf_upgrade, { game: this.cat.byId.get(game)?.name || '?' });
        const info = targetInfo(this.cat, { keep: true, choice: x.choice });
        if (info.missing) return L.missing;
        const type = L[`type_${info.type}`] || info.type;
        return info.game ? `${info.name} · ${format(L.typeOfGame, { type, game: info.game })}` : `${info.name} · ${type}`;
    }

    get fieldCls() {
        return `field${this.open ? ' open' : ''}${this.item.choice === 'search' ? ' none' : ''}`;
    }

    /** a line or item just added, its search open: only the search (the field would only say "Choose what it is…") */
    get bare() {
        return this.open && !!this.item.searching && this.item.choice === 'search';
    }

    get arrow() {
        return this.open ? '▴' : '▾';
    }

    get hasQuery() {
        return !!this.q.trim();
    }

    get results() {
        return pickerResults(this.cat, this.q, this.ctx);
    }

    get hint() {
        if (!this.hasQuery) return this.labels.typeHint;
        return this.results.length ? '' : this.labels.nothing;
    }

    get groups() {
        const L = this.labels;
        const x = this.item;
        const on = v => (x.choice === v ? ' on' : '');
        return this.results.map(g => ({
            key: g.game || '_universal',
            game: g.game,
            name: g.game ? g.name : L.universalGroup,
            canPick: g.canPick,
            cls: `it${on(`bgg:${g.game}`)}`,
            newExpansion: format(L.newExpansion, { game: g.name }),
            newUpgrade: format(L.newUpgrade, { game: g.name }),
            rows: g.rows.map(r => ({ ...r, cls: `it sub${on(r.value)}`, typeText: L[`type_${r.type}`] || r.type })),
        }));
    }

    connectedCallback() {
        // a line or item just added opens with its search
        this.open = !!this.item.searching;
    }

    toggleOpen() {
        this.open = !this.open;
        this.q = '';
    }

    setQ(e) {
        this.q = e.currentTarget.value;
    }

    keys(e) {
        if (e.key === 'Escape') {
            e.stopPropagation();
            this.open = false;
        }
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (!this.results.length) return;
        const r = this.results[0];
        if (r.hit && r.canPick) this.choose(`bgg:${r.game}`);
        else if (r.rows[0]) this.choose(r.rows[0].value);
    }

    pickGame(e, { g }) {
        this.choose(`bgg:${g.game}`);
    }

    pickRow(e, { r }) {
        this.choose(r.value);
    }

    newExpansion(e, { g }) {
        this.choose('new:expansion', g.game);
    }

    newUpgrade(e, { g }) {
        this.choose('new:upgrade', g.game);
    }

    newUniversal() {
        this.choose('new:universal', '');
    }

    /** the pick on the line (or the bundle's item); a new one is named after the page's text until you name it */
    choose(value, game = undefined) {
        const x = this.item;
        if (this.row) {
            x.choice = value;
            x.baseId = game ?? '';
            if (value.startsWith('new:') && !String(x.name || '').trim()) x.name = cleanName(x.text || '');
        } else {
            chooseAs(this.cat, x, value, game);
            if (value.startsWith('new:') && !String(x.newName || '').trim()) x.newName = cleanName(x.name || '');
        }
        x.searching = false;
        this.open = false;
        this.q = '';
    }
}
