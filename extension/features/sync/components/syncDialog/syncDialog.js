// <g-sync-dialog>: ↻ Sync's dialog – first the kind of sync to run (normal: what changed on BGG since the last one;
// complete: everything again, games removed on BGG included), then each step as a fold card (a mark, its name, how it went; open: a row per change),
// the BGG question inline while it waits (import the collection's CSV or skip the games), and when it's done tiles
// with what changed. It reads ../../sync.js `report`; the automatic sync has no dialog (a toast).
import { Component, format } from '../../../../core/ui/component/component.js';
import { rs } from '../../../../app/reactive-state.js';
import { report, answerCsv, closeSync, chooseSync, SYNC_MODES } from '../../sync.js';

const SITE = { printables: 'Printables', makerworld: 'MakerWorld' };
const MARK = { ok: 'mark ok', warn: 'mark warn', err: 'mark err' };

export class SyncDialog extends Component {
    report = report;

    get headingText() {
        return this.report.running || this.report.choosing ? this.labels.syncing : this.labels.done;
    }

    get finished() {
        return !this.report.running && !this.report.choosing;
    }

    /** The kinds of sync to pick from, each with what it does. */
    get modes() {
        return SYNC_MODES.map(id => ({ id, name: this.labels[`mode_${id}`], hint: this.labels[`modeHint_${id}`] }));
    }

    /** When the last complete sync of the BGG collection was. */
    get lastFull() {
        const at = rs.bgg?.lastFull;
        return at ? format(this.labels.lastFull, { when: new Date(at).toLocaleString() }) : this.labels.neverFull;
    }

    get tiles() {
        const L = this.labels;
        const [games, names, sites] = ['games', 'names', 'sites'].map(id => this.report.steps.find(s => s.id === id));
        const word = st => (!st ? '' : st.ok === null ? L.skipped : st.ok ? L.ok : L.failed);
        const look = this.report.steps.reduce((a, st) => a + st.rows.filter(r => r.kind !== 'ok').length + (st.ok === false ? 1 : 0), 0);
        return [
            { id: 'games', k: L.tileGames, v: word(games), s: games?.ok === null ? '' : games?.text || '' },
            { id: 'names', k: L.tileNames, v: names?.sum ? String(names.sum.changed) : word(names), s: names?.sum ? L.tileNamesSub : names?.text || '' },
            {
                id: 'sites',
                k: L.tileListings,
                v: sites?.sum ? String(sites.sum.listings) : word(sites),
                s: sites?.sum ? format(L.tileListingsSub, sites.sum) : sites?.ok === null ? '' : sites?.text || '',
            },
            { id: 'look', k: L.tileLook, v: String(look), s: look ? L.tileLookSub : L.tileLookNone, noteCls: look ? 'warn' : '' },
        ];
    }

    get steps() {
        return this.report.steps.map(st => {
            const open = this.report.opened.includes(st.id);
            return {
                id: st.id,
                st,
                name: this.labels[`step_${st.id}`],
                open,
                tone: st.ok === false || st.rows.some(r => r.kind !== 'ok') ? 'warn' : '',
                markCls: st.ok === undefined ? 'mark busy' : st.ok === null ? 'mark skip' : st.ok ? 'mark ok' : 'mark err',
                line: st.ok === undefined ? st.progress || this.labels.working : this.summaryOf(st),
                hasRows: st.rows.length > 0,
                arrow: st.rows.length ? (open ? '▾' : '▸') : '',
                asking: st.id === 'games' && this.report.asking,
                rows: open ? st.rows.map(r => this.rowOf(r)) : [],
            };
        });
    }

    pickMode(e, { m }) {
        chooseSync(m.id);
    }

    toggle(e, { s }) {
        if (!s.hasRows) return;
        const o = this.report.opened;
        this.report.opened = o.includes(s.id) ? o.filter(x => x !== s.id) : [...o, s.id];
    }

    pickCsv() {
        this.refs.csv.click();
    }

    csvPicked(e) {
        answerCsv(e.currentTarget.files[0] || null);
    }

    skipGames() {
        answerCsv(null);
    }

    followLink(e, { r }) {
        if (r.internal) closeSync();
    }

    closeIt() {
        closeSync();
    }

    /** A step's outcome in words: its figures when it has them, else what it said (an error, Skipped). */
    summaryOf(st) {
        const L = this.labels;
        if (st.ok === false || !st.sum) return st.text;
        if (st.id === 'names') return st.sum.changed ? format(L.namesChanged, st.sum) : L.namesAllMatch;
        const parts = [format(L.sitesRead, st.sum)];
        if (st.sum.counted) parts.push(format(L.sitesCounted, st.sum));
        if (st.sum.unmatched) parts.push(format(L.sitesUnmatched, st.sum));
        return parts.join(' · ');
    }

    /** One report row: its mark, words around one link (a model, or a listing on its site). */
    rowOf(r) {
        const L = this.labels;
        const model = m => ({ href: `#/model/${encodeURIComponent(m.id)}`, linkText: m.title, internal: true, target: '' });
        const base = { key: r.key, markCls: MARK[r.kind], before: '', after: '', href: '', linkText: '', internal: false, target: '' };
        if (r.type === 'name') return { ...base, before: format(L.rowName, { from: r.from, to: r.to }) + (r.model ? L.rowNameModel : L.rowNamePlan), ...(r.model ? model(r.model) : {}) };
        if (r.type === 'model') {
            const what = r.changes
                .map(c => {
                    const fields = c.fields.map(f => L[`field_${f}`] || f).join(', ');
                    return c.linked ? format(fields ? L.linkedWith : L.linked, { site: SITE[c.site], fields }) : format(L.changed, { site: SITE[c.site], fields });
                })
                .join(' · ');
            return { ...base, ...model(r.model), after: `: ${what}` };
        }
        if (r.type === 'unmatched') return { ...base, before: L.unmatched, href: r.url, linkText: r.title, target: '_blank', after: format(L.unmatchedAfter, { site: SITE[r.site] }) };
        if (r.type === 'noAccount') return { ...base, before: format(L.noAccount, { site: SITE[r.site] }) };
        return { ...base, before: `${SITE[r.site] || ''}: ${r.text}` };
    }
}
