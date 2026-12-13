// <g-insert-page>: an insert's page (#/insert/<id>) – someone else's insert: its photos (one big, the others under it),
// the description and tags the site or the shop gave, beside what you say about it (<g-insert-about>: the game and
// expansions, status, filament or price) and, for a model to print, its files (<g-insert-files>). Refresh reads the
// page again (your own fields stay); Trash asks first.
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate, toast } from '../../../../core/ui/dom.js';
import { iv, current, refetch, trashInsert, sourceName } from '../../inserts-data.js';
import { kindOf, mdToHtml } from '../../insert.js';

export class InsertPage extends Component {
    static sheets = ['../inserts.css'];
    photo = 0;
    asking = false;
    refreshing = false;
    error = '';

    get ins() {
        return current();
    }

    get missing() {
        return !this.ins;
    }

    get heading() {
        return this.ins.title || this.labels.untitled;
    }

    get openText() {
        return format(this.labels.openOn, { site: sourceName(this.ins) });
    }

    get refreshText() {
        return this.refreshing ? this.labels.refreshing : this.labels.refresh;
    }

    get facts() {
        const i = this.ins;
        return [
            i.author ? format(this.labels.by, { name: i.author }) : '',
            i.license,
            i.published ? format(this.labels.published, { date: fmtDate(i.published) }) : '',
            i.updated && i.updated !== i.published ? format(this.labels.updated, { date: fmtDate(i.updated) }) : '',
            format(this.labels.read, { date: fmtDate(i.fetchedAt) }),
            this.statsText,
        ].filter(Boolean);
    }

    get statsText() {
        const s = this.ins.stats || {};
        return ['downloads', 'likes', 'makes', 'prints']
            .filter(k => Number(s[k]) > 0)
            .map(k => format(this.labels[`stat_${k}`], { n: s[k] }))
            .join(' · ');
    }

    get trashText() {
        return format(this.labels.trashAsk, { title: this.heading });
    }

    get images() {
        return this.ins.images || [];
    }

    get bigStyle() {
        const u = this.images[Math.min(this.photo, this.images.length - 1)];
        return u ? `background-image: url("${u}")` : '';
    }

    get thumbs() {
        if (this.images.length < 2) return [];
        return this.images.map((u, i) => ({
            key: u,
            i,
            cls: i === this.photo ? 'thumb on' : 'thumb',
            style: `background-image: url("${u}")`,
            title: format(this.labels.photoN, { n: i + 1 }),
        }));
    }

    get descHtml() {
        return mdToHtml(this.ins.description || this.ins.summary || '');
    }

    /** A model to print has files (a shop's product doesn't). */
    get printed() {
        return kindOf(this.ins) === 'print';
    }

    connectedCallback() {
        // another insert opened: its first photo
        this.watch(
            () => iv.id,
            () => {
                this.photo = 0;
                this.error = '';
                this.asking = false;
            }
        );
    }

    async refresh() {
        this.refreshing = true;
        this.error = '';
        try {
            await refetch(this.ins);
            toast(this.labels.refreshed);
        } catch (e) {
            this.error = e.message;
        } finally {
            this.refreshing = false;
        }
    }

    askTrash() {
        this.asking = true;
    }

    cancelTrash() {
        this.asking = false;
    }

    trashIt() {
        trashInsert(this.ins);
        this.asking = false;
        location.hash = '#/inserts';
    }

    pickPhoto(e, { t }) {
        this.photo = t.i;
    }
}
