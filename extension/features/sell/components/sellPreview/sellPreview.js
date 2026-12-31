// <g-sell-preview offer={offer} template={template}>: an offer (or the list post, with the list template) as each
// portal you sell on gets it – its title with the portal's limit, the text in every language the portal is set to,
// shown as the portal shows it or as code (BBCode, HTML) – with Copy (the title and the text, rich HTML for portals
// that take it). Sticky beside the form; the section you're on is outlined (and scrolled into view), a click on one
// brings it up in the form.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { toast } from '../../../../core/ui/dom.js';
import { escapeHtml } from '../../../../core/md.js';
import { bbcodeToHtml } from '../../../../core/bbcode.js';
import { langLabel } from '../../../../core/lang.js';
import { langHeading } from '../../template.js';
import { renderSell } from '../../sections/render.js';
import { portals, renderCtx, sv, asPortalGets } from '../../sell-data.js';

export class SellPreview extends Component {
    sv = sv;
    offer = prop(null);
    template = prop(null);
    asCode = false;

    get portal() {
        const all = portals();
        return all.find(p => p.id === sv.pv) || all[0] || null;
    }

    get noPortals() {
        return !this.portal;
    }

    get tabs() {
        return portals().map(p => ({ id: p.id, label: p.name, title: `${this.labels[`format_${p.format}`]} · ${p.langs.map(langLabel).join(' + ')}` }));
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

    get result() {
        const p = this.portal;
        return renderSell(this.shown, this.template, p, { lang: p.langs[0], ctx: renderCtx(p.langs[0]) });
    }

    /** The offer (or the list post) with its prices in the portal's currency and language. */
    get shown() {
        const p = this.portal;
        return asPortalGets(this.offer, this.template, p, p.langs[0]);
    }

    /** Prices converted for this portal (it takes another currency): from what to what. */
    get convertedNote() {
        const s = this.shown;
        const c = s.converted || (s.offers || []).find(o => o.converted)?.converted;
        return c ? format(this.labels.converted, c) : '';
    }

    get what() {
        const p = this.portal;
        return `${p.name} · ${p.langs.map(langLabel).join(' + ')}`;
    }

    get look() {
        return `pv ${this.portal.format === 'text' ? 'plain' : this.portal.format === 'bbcode' ? 'forum' : 'printables'}`;
    }

    get titleLine() {
        return this.result.title;
    }

    get titleCount() {
        const max = this.portal.titleMax;
        const n = [...this.result.title].length;
        return max ? format(this.labels.countMax, { n, max }) : format(this.labels.count, { n });
    }

    get warnings() {
        const r = this.result;
        const p = this.portal;
        return [r.titleOver ? format(this.labels.titleOver, { max: p.titleMax }) : '', r.textOver ? format(this.labels.textOver, { n: [...r.text].length, max: p.textMax }) : ''].filter(Boolean);
    }

    get rendered() {
        const r = this.result;
        if (this.code) return r.text;
        const p = this.portal;
        const body = r.parts
            .map(
                x =>
                    (r.langs.length > 1 ? `<p class="pv-sep"><strong>${escapeHtml(langHeading(this.template, x.lang))}</strong></p>` : '') +
                    x.sections.map(b => `<div class="blk${b.id && b.id === sv.sec ? ' cur' : ''}" data-sid="${escapeHtml(b.id)}">${this.blockHtml(b.text, p.format)}</div>`).join('')
            )
            .join('');
        return `<p class="pv-title">${escapeHtml(r.title)}</p>${body}`;
    }

    /** A click on a section brings it up in the form. */
    pickBlock(e) {
        if (this.code) return;
        const el = e.composedPath().find(n => n.dataset?.sid);
        if (el) this.dispatch('picksection', el.dataset.sid);
    }

    pickPortal(e) {
        sv.pv = e.detail;
    }

    pickView(e) {
        this.asCode = e.detail === 'code';
    }

    async copy() {
        const r = this.result;
        try {
            const items = { 'text/plain': new Blob([`${r.title}\n\n${r.text}`], { type: 'text/plain' }) };
            if (r.format === 'html') items['text/html'] = new Blob([r.text], { type: 'text/html' });
            await navigator.clipboard.write([new ClipboardItem(items)]);
            toast(this.labels.copied);
        } catch (e) {
            toast(format(this.labels.clipboardBlocked, { error: e.message }), 'error');
        }
    }

    /** One section as the portal shows it. */
    blockHtml(text, fmt) {
        if (fmt === 'bbcode') return bbcodeToHtml(text);
        if (fmt === 'html') return text;
        return `<div class="txt">${escapeHtml(text)}</div>`;
    }
}
