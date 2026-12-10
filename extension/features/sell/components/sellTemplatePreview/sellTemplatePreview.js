// <g-sell-template-preview>: a made-up offer (template/samples.js: a game with what comes with it, accessories only,
// an insert only) rendered with the template as each portal you sell on gets it – plain text in the template's text
// style, BBCode or HTML (shown rendered, or as code), once per language the portal is set to – with its title and
// the portal's limits. On Sections the section picked is outlined (and scrolled into view) and the rest dimmed;
// clicking a section in the preview picks it. Sticky beside the form.
import { Component, format } from '../../../../core/ui/component/component.js';
import { toast } from '../../../../core/ui/dom.js';
import { escapeHtml } from '../../../../core/md.js';
import { bbcodeToHtml } from '../../../../core/bbcode.js';
import { langLabel } from '../../../../core/lang.js';
import { renderOffer, formatBlocks, styleFor, langHeading } from '../../template.js';
import { portalAsks } from '../../portals.js';
import { sp, ui, raw, portals, pvPortal, showPortal, sample, sampleCtx, pickSection, selected, sectionOn, spec, sampleId } from '../../sell-template-data.js';

export class SellTemplatePreview extends Component {
    ui = ui;
    asCode = false;

    get portal() {
        return pvPortal();
    }

    get noPortals() {
        return !this.portal;
    }

    get tabs() {
        return portals().map(p => ({ id: p.id, label: p.name, title: `${this.labels[`format_${p.format}`]} · ${p.langs.map(langLabel).join(' + ')}` }));
    }

    get samples() {
        return spec().samples.map(id => ({ id, label: this.labels[`sample_${id}`] }));
    }

    get manySamples() {
        return spec().samples.length > 1;
    }

    get sampleId() {
        return sampleId();
    }

    get sampleHint() {
        return sp.kind === 'list' ? this.labels.sampleList : this.labels.sample;
    }

    get canCode() {
        return this.portal?.format !== 'text';
    }

    get views() {
        return [
            { id: 'look', label: this.labels.viewLook },
            { id: 'code', label: this.labels[`viewCode_${this.portal?.format}`] || this.labels.viewCode_html },
        ];
    }

    get view() {
        return this.asCode && this.canCode ? 'code' : 'look';
    }

    get code() {
        return this.view === 'code';
    }

    /** The portal as the preview renders it: in the language you edit when the portal doesn't get that one. */
    get shown() {
        const p = this.portal;
        return p.langs.includes(sp.lang) ? p : { ...p, langs: [sp.lang] };
    }

    get langNote() {
        const p = this.portal;
        if (!p || p.langs.includes(sp.lang)) return '';
        return format(this.labels.otherLang, { portal: p.name, langs: p.langs.map(langLabel).join(' + '), lang: langLabel(sp.lang) });
    }

    get offer() {
        sp.rev;
        return renderOffer(sample(), raw(), this.shown, { lang: sp.lang, ctx: sampleCtx() });
    }

    get what() {
        const p = this.shown;
        return `${p.name} · ${p.langs.map(langLabel).join(' + ')}`;
    }

    get look() {
        return `pv ${this.portal.format === 'text' ? 'plain' : this.portal.format === 'bbcode' ? 'forum' : 'printables'}`;
    }

    get titleLine() {
        return this.offer.title;
    }

    get titleCount() {
        const max = this.portal.titleMax;
        const n = [...this.offer.title].length;
        return max ? format(this.labels.countMax, { n, max }) : format(this.labels.count, { n });
    }

    get warnings() {
        const r = this.offer;
        const p = this.portal;
        return [r.titleOver ? format(this.labels.titleOver, { max: p.titleMax }) : '', r.textOver ? format(this.labels.textOver, { n: [...r.text].length, max: p.textMax }) : ''].filter(Boolean);
    }

    /** The section picked on Sections (outlined in the preview), else none. */
    get picked() {
        return ui.tab === 'sections' ? selected() : null;
    }

    get current() {
        return this.picked?.id || '';
    }

    get notHere() {
        const sec = this.picked;
        const p = this.portal;
        if (!sec || !p) return '';
        if (portalAsks(sec.kind, p)) return format(this.labels.asks, { portal: p.name });
        if (!sectionOn(sec, p.id)) return format(this.labels.notHere, { portal: p.name });
        return '';
    }

    get rendered() {
        const r = this.offer;
        if (this.code) return r.text;
        const p = this.shown;
        const style = styleFor(raw(), p);
        const sel = this.picked?.id;
        const wrap = b => `<div class="${['blk', sel ? (b.sid === sel ? 'cur' : 'dim') : ''].join(' ')}" data-sid="${escapeHtml(b.sid)}">${this.blockHtml(b, p.format, style)}</div>`;
        const body = r.blocks.map(x => (r.langs.length > 1 ? `<p class="pv-sep"><strong>${escapeHtml(langHeading(raw(), x.lang))}</strong></p>` : '') + x.blocks.map(wrap).join('')).join('');
        return `<p class="pv-title">${escapeHtml(r.title)}</p>${body}`;
    }

    pickPortal(e) {
        showPortal(e.detail);
    }

    pickSample(e) {
        ui.sample = e.detail;
    }

    pickView(e) {
        this.asCode = e.detail === 'code';
    }

    /** A click on a section in the preview picks it (on Sections). */
    pickBlock(e) {
        if (ui.tab !== 'sections' || this.code) return;
        const el = e.composedPath().find(n => n.dataset?.sid);
        if (el) pickSection(el.dataset.sid);
    }

    async copy() {
        const r = this.offer;
        try {
            const items = { 'text/plain': new Blob([`${r.title}\n\n${r.text}`], { type: 'text/plain' }) };
            if (r.format === 'html') items['text/html'] = new Blob([r.text], { type: 'text/html' });
            await navigator.clipboard.write([new ClipboardItem(items)]);
            toast(this.labels.copied);
        } catch (e) {
            toast(format(this.labels.clipboardBlocked, { error: e.message }), 'error');
        }
    }

    /** One block as the portal shows it. */
    blockHtml(b, fmt, style) {
        if (fmt === 'bbcode') return bbcodeToHtml(formatBlocks([b], 'bbcode', style));
        if (fmt === 'html') return formatBlocks([b], 'html', style);
        return `<div class="txt">${escapeHtml(formatBlocks([b], 'text', style))}</div>`;
    }
}
