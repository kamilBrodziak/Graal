// <g-game-bought>: the Bought tab – the game (or the one item), its expansions and upgrades in this tab, the standalone
// games put under it (each with its own expansions under it), its bundles (one price for several of its items, members
// under them), and the form for your own entries. An expansion BGG lists for several of your games says so (⇄ also for…). Prices, dates and
// links are the orders' (read-only here: <g-paid-cell>). With Orders & prices turned off (Settings › Features) only
// the items: no prices, dates, orders or bundles.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { confirmModal } from '../../../../core/ui/dom.js';
import { state } from '../../../../app/state.js';
import { rs, live, plain, toRaw, bumpData, features } from '../../../../app/reactive-state.js';
import { shortExpansionName, expansionsOf, extrasOf, yearText } from '../../bgg.js';
import { bundleOfItem, priced, effectivePrice } from '../../costs.js';
import { soldOf } from '../../pieces.js';
import { canPutUnder, homeOf, otherBases } from '../../family.js';
import { statusBadgeList } from '../../badges.js';
import { forgetItem } from '../../../orders/data.js';
import { tabOf, bggUrl, pricesOn, niceDate } from '../../view.js';
import { raw, kindOf, kindKey, isExtra, piecesHere, piecesOf, boughtBefore, money, kidsOf, ownKidsOf, standalonesHere, familyBundles, gameHere, persist } from '../../games-data.js';

const statusText = it =>
    statusBadgeList(it, true)
        .map(b => b.label)
        .join('|');
const same = (m, it) => m.kind === kindOf(it) && m.id === it.id;

export class GameBought extends Component {
    static sheets = ['../games.css'];
    item = prop();
    kind = prop();
    dragging = null;
    /** the row whose expansion (or game) is being moved to another game / whose variant is being typed */
    movingKey = '';
    variantKey = '';
    /** the row whose number of pieces is being typed */
    piecesKey = '';

    get game() {
        return this.kind === 'game';
    }

    /** A drop on the table's header takes an item out of its bundle (when nothing else is outside one). */
    get headDrop() {
        return this.bundling ? '' : undefined;
    }

    /** The paid columns: price, when it was bought, its order. */
    get prices() {
        return pricesOn();
    }

    /** Items can join and leave this game's bundles here. */
    get bundling() {
        return this.game && tabOf().edit && pricesOn();
    }

    get addable() {
        return this.game && tabOf().edit;
    }

    /** The table's rows, in order: items, each standalone game under it with its own items, then each bundle with its members. */
    get rows() {
        const it = this.item;
        const game = this.game;
        const kids = game ? kidsOf(it) : [];
        const bundles = this.bundling ? familyBundles(it) : [];
        const inABundle = k => bundles.some(b => (b.items || []).some(m => same(m, k)));
        const rows = [];
        if (!inABundle(it)) rows.push(this.itemRow(it, { label: game ? this.labels.kind_baseGame : null }));
        if (!game) return rows;
        for (const k of ownKidsOf(it).filter(k => !inABundle(k))) rows.push(this.itemRow(k, { base: it }));
        // a standalone's own row stays even in a bundle (its expansions are listed under it)
        for (const s of standalonesHere(it)) {
            rows.push(this.itemRow(s, { base: it, standalone: true }));
            for (const k of ownKidsOf(s).filter(k => !inABundle(k))) rows.push(this.itemRow(k, { base: s, nest: true }));
        }
        for (const b of bundles) rows.push(...this.bundleRows(b, it, kids));
        return rows;
    }

    /** The row's ⋯ menu: move to another game, back to BGG's game, put a game under another / back to its own row, the variant, delete. */
    act(e, { r }) {
        if (e.detail === 'move' || e.detail === 'putUnder') this.movingKey = r.key;
        else if (e.detail === 'unlink' || e.detail === 'ownRow') {
            delete r.it.myBaseId;
            persist();
        } else if (e.detail === 'variant') {
            this.variantKey = r.key;
        } else if (e.detail === 'pieces') this.piecesKey = r.key;
        else if (e.detail === 'delete') this.removeExtra(r);
        else if (e.detail === 'deleteBundle') this.removeBundle(r);
    }

    moveDone() {
        this.movingKey = '';
    }

    variantKeydown(e, { r }) {
        if (e.key === 'Enter') e.currentTarget.blur();
        else if (e.key === 'Escape') {
            e.currentTarget.value = r.variant;
            e.currentTarget.blur();
        }
    }

    /** Which version you have (paid.variant, also set in the order editor / capture panel); empty removes it. */
    variantDone(e, { r }) {
        if (this.variantKey !== r.key) return;
        const v = e.currentTarget.value.trim();
        this.variantKey = '';
        const it = r.it;
        if (v === (it.paid?.variant || '')) return;
        if (v) {
            if (!it.paid) it.paid = {};
            it.paid.variant = v;
        } else if (it.paid) {
            delete it.paid.variant;
            if (!Object.keys(it.paid).length) delete it.paid;
        }
        persist();
    }

    piecesKeydown(e, { r }) {
        if (e.key === 'Enter') e.currentTarget.blur();
        else if (e.key === 'Escape') {
            e.currentTarget.value = r.left;
            e.currentTarget.blur();
        }
    }

    /** How many of your own entry you have (the ones sold come on top): over what its order says. */
    piecesDone(e, { r }) {
        if (this.piecesKey !== r.key) return;
        const n = Math.floor(Number(e.currentTarget.value));
        this.piecesKey = '';
        if (!(n > 0) || n === r.left) return;
        const before = boughtBefore(r.it).reduce((a, b) => a + b.n, 0);
        r.it.qty = Math.max(1, n + soldOf(toRaw(r.it)) - before);
        persist();
    }

    /** Your own entry removed: out of its order and bundles too (else they'd point at nothing), logged. */
    async removeExtra(r) {
        const it = r.it;
        if (!(await this.ask(format(this.labels.confirmRemove, { name: it.name })))) return;
        const db = rs.bgg;
        // orders on the raw data (a filter through the proxy would put proxies into the saved arrays)
        const orders = forgetItem(raw(), 'extra', it.id);
        if (orders.length) bumpData();
        for (const b of Object.values(db.bundles || {})) b.items = plain((b.items || []).filter(m => !(m.kind === 'extra' && m.id === it.id)));
        delete db.extras[it.id];
        state.store
            .log('fix', `Removed your ${it.kind || 'entry'} "${it.name}"${orders.length ? ' (and from its order)' : ''}`, {
                id: it.id,
                paid: toRaw(it.paid) || null,
                orders: orders.map(o => o.id),
            })
            .catch(() => {});
        persist();
    }

    takeOut(e, { r }) {
        this.move(r.drag, r.from, '');
    }

    addToBundle(e, { r }) {
        this.move(e.detail, '', r.it.id);
    }

    /* drag and drop: a row's grip (⠿) onto a bundle's rows joins it; onto the other rows (or the header) leaves it */
    dragStart(e, { r }) {
        this.dragging = { key: r.drag, from: r.from };
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', r.drag);
        e.dataTransfer.setDragImage(e.currentTarget.closest('tr'), 12, 12);
    }

    dragOver(e) {
        const to = e.currentTarget.dataset.drop;
        if (!this.dragging || to === undefined || to === this.dragging.from) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        this.mark(to);
    }

    drop(e) {
        const to = e.currentTarget.dataset.drop;
        const d = this.dragging;
        this.dragEnd();
        if (!d || to === undefined || to === d.from) return;
        e.preventDefault();
        this.move(d.key, d.from, to);
    }

    dragEnd() {
        this.dragging = null;
        this.mark(null);
    }

    async removeBundle(r) {
        if (!(await this.ask(format(this.labels.confirmRemoveBundle, { name: r.it.name })))) return;
        delete rs.bgg.bundles[r.it.id];
        persist();
    }

    /** An item ("kind:id") out of bundle `from` and into bundle `to` ('' for none). */
    move(key, from, to) {
        const i = key.indexOf(':');
        const [kind, id] = [key.slice(0, i), key.slice(i + 1)];
        const bundles = rs.bgg.bundles;
        if (from && bundles[from]) bundles[from].items = plain((bundles[from].items || []).filter(m => !(m.kind === kind && m.id === id)));
        if (to && bundles[to]) (bundles[to].items = bundles[to].items || []).push({ kind, id });
        persist();
    }

    /** Highlights where a dragged row would go: a bundle's rows, or (out of a bundle) the table. */
    mark(to) {
        const root = this.shadowRoot;
        root.querySelectorAll('.dropon').forEach(el => el.classList.remove('dropon'));
        if (to === null) return;
        if (to) root.querySelectorAll(`tr[data-drop="${CSS.escape(to)}"]`).forEach(tr => tr.classList.add('dropon'));
        else root.querySelector('table')?.classList.add('dropon');
    }

    /** The app's dialog asking before a removal (Remove / Cancel). */
    ask(text) {
        return confirmModal(text, { title: this.labels.confirmTitle, ok: this.labels.delete, cancel: this.labels.cancel });
    }

    /**
     * One item. opts: base (its game: short name, status only when different), label (instead of its name), inBundle
     * (its price is the bundle's: a way out instead), standalone (a game put under `base`), nest (under a standalone).
     */
    itemRow(it, { base = null, label = null, inBundle = null, standalone = false, nest = false } = {}) {
        const db = raw();
        const extra = isExtra(it);
        const exp = !extra && it.type === 'expansion';
        const bundle = inBundle ? null : bundleOfItem(db, kindOf(it), it.id);
        const key = `${inBundle ? `b:${inBundle.id}:` : ''}${kindOf(it)}:${it.id}`;
        const here = extra ? piecesHere(it) : { left: 0, n: 1 };
        const all = extra ? piecesOf(it) : 1;
        const also = exp ? otherBases(db, toRaw(it), homeOf(db, toRaw(it), gameHere)) : [];
        return {
            key,
            type: { item: true },
            it: live(it),
            cls: [inBundle ? 'inb' : '', nest ? 'nest' : '', standalone ? 'sa' : ''].filter(Boolean).join(' '),
            name: label || (base ? shortExpansionName(it.name, base.name) : it.name),
            url: extra ? '' : bggUrl(it),
            year: label ? '' : yearText(it),
            variant: it.paid?.variant || '',
            badges: base && !extra && statusText(it) !== statusText(base) ? statusBadgeList(it, true) : [],
            sub: label ? '' : this.labels[`kind_${kindKey(it, extra)}`],
            also: also.length ? format(this.labels.alsoFor, { names: also.map(g => g.name).join(', ') }) : '',
            // "🔗 game…" only where it has no game here (a loose expansion); under its game: the ⋯ menu's "Move…"
            link: !extra && it.type === 'expansion' && tabOf().edit && !base,
            yourLink: !!(base && exp && it.myBaseId),
            moving: this.movingKey === key,
            pieces: here.n > 1 && this.piecesKey !== key ? here.n : 0,
            left: here.left,
            editPieces: this.piecesKey === key,
            // some of them are in another tab
            paidForAll: extra && pricesOn() && here.n < all && priced(it.paid) ? format(this.labels.paidForAll, { n: all }) : '',
            before: pricesOn() ? this.beforeRows(it) : [],
            showVariant: !!it.paid?.variant && this.variantKey !== key,
            editVariant: this.variantKey === key,
            actions: this.actionsOf(it, extra, base, standalone, here.left),
            inBundle: inBundle && live(inBundle),
            inOther: bundle ? format(this.labels.inTheBundle, { name: bundle.name }) : '',
            own: !inBundle && !bundle,
            // drag: "kind:id" when it can join / leave a bundle here (a game's Bought tab); from: its bundle;
            // dropTo: where something dropped on this row goes (its bundle, or '' – out of any)
            drag: this.bundling && (inBundle || !bundle) ? `${kindOf(it)}:${it.id}` : '',
            from: inBundle?.id || '',
            dropTo: this.bundling ? inBundle?.id || '' : undefined,
        };
    }

    /** The times it was bought before the purchase in its price's columns, each a link to its order. */
    beforeRows(it) {
        return boughtBefore(it).map(({ at, paid, order }) => {
            const price = priced(paid) ? money(effectivePrice(paid).total, paid.currency) : '–';
            return {
                key: order.id,
                href: features().privacy ? '' : `#/orders?open=${encodeURIComponent(order.id)}`,
                text: format(at ? this.labels.before : this.labels.beforeNoDate, { date: niceDate(at), price }),
            };
        });
    }

    /** What a row's ⋯ menu offers. */
    actionsOf(it, extra, base, standalone, left) {
        if (!tabOf().edit) return [];
        const l = this.labels;
        const out = [];
        if (!extra && it.type === 'expansion' && base) {
            out.push({ key: 'move', name: l.move });
            if (it.myBaseId) out.push({ key: 'unlink', name: l.unlink });
        }
        // a game: under another one (one level), or back to its own row
        if (!extra && it.type !== 'expansion') {
            if (standalone || it.myBaseId) out.push({ key: 'ownRow', name: l.ownRow });
            else if (canPutUnder(raw(), toRaw(it))) out.push({ key: 'putUnder', name: l.putUnder });
        }
        out.push({ key: 'variant', name: it.paid?.variant ? l.changeVariant : l.setVariant });
        if (extra && left) out.push({ key: 'pieces', name: l.setPieces });
        if (extra) out.push({ key: 'delete', name: l.delete });
        return out;
    }

    /** A bundle: one price and date for several items of a game; its members under it. */
    bundleRows(b, g, kids) {
        const db = raw();
        const keyOf = m => `${m.kind}:${m.id}`;
        // the game's items and those of the games put under it, each once
        const all = [g, ...standalonesHere(g)].flatMap((x, i) => [
            { kind: 'bgg', id: x.id, name: i ? shortExpansionName(x.name, g.name) : g.name },
            ...expansionsOf(db, x.id)
                .filter(e => e.inCollection)
                .map(e => ({ kind: 'bgg', id: e.id, name: shortExpansionName(e.name, x.name) })),
            ...extrasOf(db, x.id).map(e => ({ kind: 'extra', id: e.id, name: e.name })),
        ]);
        const cands = all.filter((c, i) => all.findIndex(d => keyOf(d) === keyOf(c)) === i);
        const members = b.items || [];
        const isIn = c => members.some(m => m.kind === c.kind && m.id === c.id);
        const shown = new Set(kids.map(k => `${kindOf(k)}:${k.id}`));
        return [
            {
                key: `B:${b.id}`,
                type: { bundle: true },
                it: b,
                dropTo: b.id,
                actions: tabOf().edit ? [{ key: 'deleteBundle', name: this.labels.deleteBundle }] : [],
                title: format(this.labels.bundle, { name: b.name }),
                count: format(this.labels.bundleItems, { n: members.length }),
                cands: cands.filter(c => !isIn(c)).map(c => ({ key: keyOf(c), name: c.name })),
            },
            // the game, and members not shown in this tab
            ...members
                .filter(m => !shown.has(keyOf(m)) && !(m.kind === 'bgg' && m.id === g.id))
                .map(m => ({
                    key: `m:${b.id}:${keyOf(m)}`,
                    type: { member: true },
                    it: b,
                    m,
                    drag: keyOf(m),
                    from: b.id,
                    dropTo: b.id,
                    name: cands.find(c => c.kind === m.kind && c.id === m.id)?.name || (m.kind === 'bgg' ? db.items[m.id]?.name : db.extras[m.id]?.name) || '?',
                })),
            ...(members.some(m => m.kind === 'bgg' && m.id === g.id) ? [this.itemRow(g, { label: this.labels.kind_baseGame, inBundle: b })] : []),
            ...kids.filter(k => members.some(m => same(m, k))).map(k => this.itemRow(k, { base: g, inBundle: b })),
        ];
    }
}
