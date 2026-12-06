// <g-publish-panel>: the site panel on Printables / MakerWorld / the forum. With a job: the model's card first (New /
// Update, language, when prepared), the files it uploads with their badges (an update: changed – untick to keep the
// site's –, new, to move, to remove on the site), then each screen's steps (Fill, Fill all), copy buttons, extra file
// sets and the reminder that you press the site's button yourself. Without one: the models to pick from, or yours on
// this site (and the forum's "Find my posts"). State and actions: ../../panel-data.js.
import { Component, format } from '../../../../core/ui/component/component.js';
import { pp, prepareRow, anotherModel, openUrl, findPosts, runStep, runScreen, toggleSkip, copy, endJob, confirmSubmitted } from '../../panel-data.js';

const GROUP = { stl: 'STL', threeMf: '3MF', photos: 'photos' };
const KIND_CLS = { changed: 'badge warn', added: 'badge ok', moved: 'badge', removed: 'badge bad' };
const COPIES = ['title', 'message', 'description', 'tags', 'summary'];

export class PublishPanel extends Component {
    pp = pp;

    get loading() {
        return this.pp.view === 'loading';
    }

    get noIndex() {
        return this.pp.view === 'noIndex';
    }

    get failed() {
        return this.pp.view === 'failed';
    }

    get picking() {
        return this.pp.view === 'pick';
    }

    get listing() {
        return this.pp.view === 'list';
    }

    get preparing() {
        return this.pp.view === 'preparing';
    }

    get hasJob() {
        return this.pp.view === 'job' && Boolean(this.pp.job);
    }

    get onForum() {
        return this.pp.site === 'forum';
    }

    get failedText() {
        return format(this.labels.couldNotLoad, { error: this.pp.error });
    }

    get pickIntro() {
        return this.onForum ? this.labels.pickForum : format(this.labels.pickSite, { site: this.pp.siteName });
    }

    get rows() {
        return this.pp.models.map(m => ({ ...m, key: m.id, hasUrl: Boolean(m.url) }));
    }

    get noRows() {
        return this.pp.models.length === 0;
    }

    get editLabel() {
        return this.onForum ? this.labels.post : this.labels.edit;
    }

    get listHeading() {
        return format(this.labels.yourModels, { site: this.pp.siteName, n: this.pp.models.length });
    }

    get noteText() {
        return this.pp.note ? this.labels[this.pp.note] : '';
    }

    get forum() {
        return this.pp.forum;
    }

    get forumHint() {
        return this.forum?.ours ? this.labels.forumScans : this.labels.forumNotYours;
    }

    get forumTitle() {
        return this.forum?.ours ? this.labels.findPostsTitle : this.labels.findPostsOnlyYours;
    }

    get forumBlocked() {
        return !this.forum?.ours || this.forum?.busy;
    }

    get forumResult() {
        const f = this.forum;
        if (!f || f.busy || (!f.posts && !f.error)) return '';
        if (f.error) return `✗ ${f.error}`;
        return format(f.found.length ? this.labels.postsFound : this.labels.postsNone, { posts: f.posts, n: f.found.length });
    }

    get forumFound() {
        return (this.forum?.found || []).map(x => ({
            key: x.key,
            text: format(x.kind === 'post' ? this.labels.itsPost : this.labels.updatePost, { title: x.title, id: x.id }) + (x.date ? ` (${x.date})` : ''),
        }));
    }

    get prep() {
        return this.pp.prep;
    }

    get prepText() {
        const p = this.prep;
        if (!p) return '';
        if (p.failed) return format(this.labels.couldNotPrepare, { error: p.failed });
        if (p.elsewhere) return this.labels.preparingElsewhere;
        return p.text || format(p.mode === 'update' ? this.labels.preparingUpdate : this.labels.preparingNew, { title: p.model.title });
    }

    get prepCls() {
        return this.prep?.failed ? 'bad' : 'muted';
    }

    /* ---------- the job ---------- */

    get job() {
        return this.pp.job;
    }

    get modeBadge() {
        return this.job.mode === 'update' ? this.labels.modeUpdate : this.labels.modeNew;
    }

    get modeCls() {
        return this.job.mode === 'update' ? 'badge warn' : 'badge accent';
    }

    get preparedText() {
        return format(this.labels.prepared, { lang: this.job.lang, when: new Date(this.job.createdAt).toLocaleString() });
    }

    get staleText() {
        const s = this.job.stale;
        if (!s) return '';
        const parts = [s.added.length && format(this.labels.staleNew, { names: s.added.join(', ') }), s.removed.length && format(this.labels.staleGone, { names: s.removed.join(', ') })].filter(
            Boolean
        );
        return `${parts.join('. ')}. ${this.labels.staleHint}`;
    }

    get files() {
        return this.job.files;
    }

    get filesHead() {
        const f = this.files;
        if (!f.update) return this.labels.filesNew;
        if (f.source === 'none') return f.warning || this.labels.everyFile;
        return format(this.labels.filesSame, { n: f.same }) + ' ' + (f.source === 'hash' ? this.labels.byContent : this.labels.byList);
    }

    get fileRows() {
        const L = this.labels;
        return this.files.rows.map(r => ({
            ...r,
            group: r.count ? `${r.count} ${GROUP[r.g]}` : GROUP[r.g],
            badge: L[`k_${r.kind}`],
            badgeCls: KIND_CLS[r.kind],
            isChanged: r.kind === 'changed',
            text: r.count ? '' : r.name,
            sub:
                r.kind === 'changed'
                    ? r.sameSize
                        ? L.sameSize
                        : L.deleteOld
                    : r.kind === 'moved'
                      ? format(L.moveTo, { from: r.from || L.top, to: r.to || L.top })
                      : r.kind === 'removed'
                        ? L.removeOnSite
                        : '',
            tip: r.count ? r.name : r.sameSize ? L.sameSizeTitle : '',
        }));
    }

    get hasFiles() {
        return this.files.rows.length > 0 || this.files.update;
    }

    get screens() {
        return this.job.screens.map(s => ({ s, key: s.key, name: s.name, steps: s.steps.map(st => this.stepOf(st)) }));
    }

    get extras() {
        return this.job.extra.map(st => this.stepOf(st, this.labels.attach));
    }

    get hasExtras() {
        return this.job.extra.length > 0;
    }

    get copies() {
        return COPIES.filter(k => this.job.copies[k]).map(k => ({ key: k, label: this.labels[`copy_${k}`] }));
    }

    get copiedText() {
        const c = this.pp.copied;
        if (!c) return '';
        return c === 'blocked' ? this.labels.clipboardBlocked : format(this.labels.copied, { what: this.labels[`copy_${c}`] });
    }

    get neverText() {
        return format(this.pp.site === 'makerworld' ? this.labels.neverMw : this.labels.never, { button: this.onForum ? this.labels.buttonForum : this.labels.buttonSite });
    }

    stepOf(st, first = this.labels.fill) {
        return {
            st,
            key: st.key,
            label: st.label,
            button: st.busy ? this.labels.working : !st.ran ? first : st.ok ? this.labels.again : this.labels.retry,
            lines: st.lines.map(l => ({ key: l.key, cls: l.ok ? 'ok' : 'bad', text: `${l.ok ? '✓' : '✗'} ${l.detail}` })),
        };
    }

    useModel(e, { m }) {
        prepareRow(m);
    }

    openModel(e, { m }) {
        openUrl(m.url);
    }

    scanPosts() {
        findPosts();
    }

    fillStep(e, { x }) {
        runStep(x.st);
    }

    fillAll(e, { c }) {
        runScreen(c.s);
    }

    tickFile(e, { f }) {
        toggleSkip(f.name, !e.currentTarget.checked);
    }

    openProfile() {
        openUrl(this.job.profileUrl);
    }

    copyIt(e, { k }) {
        copy(k.key);
    }

    pickAnother() {
        anotherModel();
    }

    endIt() {
        endJob();
    }

    recordIt() {
        confirmSubmitted();
    }
}
