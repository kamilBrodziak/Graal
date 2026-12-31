// <g-template-preview>: a record as the template writes it for a site – one of your models (Printables, MakerWorld,
// the forum: BBCode drawn as the forum shows it), or a made-up offer of each type / list post (a sale portal: plain
// text, BBCode or HTML, once per language it's set to) – its title in the box's header; text or code. Sticky beside
// the section; the section picked is outlined and scrolled into view, a click on one picks it. ../../template-data.js
// preview().
import { Component, format } from '../../../../core/ui/component/component.js';
import { bbcodeToHtml } from '../../../../core/bbcode.js';
import { escapeHtml } from '../../../../core/md.js';
import { computed } from '../../../../core/vendor/reactivity.js';
import { mt, kind, previewSites, preview, pickSection } from '../../template-data.js';

export class TemplatePreview extends Component {
    mt = mt;
    code = false;
    /** the rendering, worked out once per change */
    pv = computed(() => preview());

    get samples() {
        return kind()
            .samples()
            .map(s => ({ id: s.id, name: s.name || this.labels[`sample_${s.type}`] || s.id }));
    }

    get sampleHint() {
        return kind().post ? this.labels.notePost : mt.kind === 'model' ? this.labels.modelHint : this.labels.sampleHint;
    }

    get siteTabs() {
        return previewSites().map(s => ({ id: s.id, label: s.name }));
    }

    get none() {
        return !this.pv.value;
    }

    get noneText() {
        return mt.kind === 'model' ? this.labels.noModel : this.labels.noPortal;
    }

    get note() {
        return kind().post ? this.labels.notePost : mt.kind === 'model' ? this.labels.note : this.labels.noteSell;
    }

    get siteName() {
        return previewSites().find(s => s.id === mt.site)?.name || mt.site;
    }

    get what() {
        return format(this.labels.what, { site: this.siteName, title: this.pv.value?.title || '' });
    }

    get look() {
        const f = this.pv.value?.format;
        if (mt.kind === 'model') return `pv ${mt.site}`;
        return `pv ${f === 'text' ? 'plain' : f === 'bbcode' ? 'forum' : 'printables'}`;
    }

    get dot() {
        return mt.kind === 'model' ? `sdot ${mt.site}` : 'sdot portal';
    }

    get current() {
        return mt.sel;
    }

    /** Each section in a block of its own (outlined when picked), as the site shows it – or the code itself. */
    get shown() {
        const pv = this.pv.value;
        if (!pv) return '';
        if (this.code) return pv.text;
        const as = (text, html) => html ?? (pv.format === 'bbcode' ? bbcodeToHtml(text) : pv.format === 'text' ? `<div class="txt">${escapeHtml(text)}</div>` : text);
        const blocks = pv.blocks
            .map(b =>
                b.sep
                    ? `<p class="pv-sep"><strong>${escapeHtml(b.text)}</strong></p>`
                    : `<div class="blk${b.id && b.id === mt.sel ? ' cur' : ''}" data-sid="${escapeHtml(b.id)}">${as(b.text, b.html)}</div>`
            )
            .join('');
        return pv.format === 'bbcode' ? `<div class="bb">${blocks}</div>` : blocks;
    }

    pickSample(e) {
        mt.sample = e.currentTarget.value;
    }

    pickSite(e) {
        mt.site = e.detail;
    }

    flipCode(e) {
        this.code = e.detail;
    }

    /** A click on a section in the preview picks it. */
    pickBlock(e) {
        if (this.code) return;
        const el = e.composedPath().find(n => n.dataset?.sid);
        if (el) pickSection(el.dataset.sid);
    }

    copy() {
        navigator.clipboard?.writeText(this.pv.value?.text || '');
    }
}
