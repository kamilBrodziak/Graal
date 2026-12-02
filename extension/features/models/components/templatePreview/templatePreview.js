// <g-template-preview>: the template rendered with a made-up model (template-data.js sampleModel) as each site gets it –
// Printables, MakerWorld, the forum; HTML and BBCode as text – in the language edited. On Sections the section picked
// is outlined (and scrolled into view) and the rest dimmed; clicking a section in the preview picks it. Above it: the template texts this
// sample shows in English (each a link to its field). Sticky beside the form.
import { Component, format } from '../../../../core/ui/component/component.js';
import { langLabel, tr } from '../../../../core/lang.js';
import { bbcodeToHtml } from '../../../../core/bbcode.js';
import { escapeText, copyDescription } from '../../model-actions.js';
import { renderBlocks, blocksToHtml, blocksToBBCode, titleFor, showsOn } from '../../template.js';
import { SITES } from '../../../publish/sites.js';
import { tp, ui, raw, pvSite, showPreview, sampleModel, sampleCtx, untranslatedNow, goToKey, pickSection, selected } from '../../template-data.js';

export class TemplatePreview extends Component {
    ui = ui;

    get code() {
        return ui.pv === 'html' || ui.pv === 'bbcode';
    }

    get what() {
        if (ui.pv === 'html') return this.labels.whatHtml;
        if (ui.pv === 'bbcode') return this.labels.whatBbcode;
        return format(this.labels.whatSite, { site: SITES[pvSite()].name, lang: langLabel(tp.lang) });
    }

    get dot() {
        return `sdot ${pvSite()}`;
    }

    get look() {
        return `pv ${ui.pv}`;
    }

    /** The section picked on Sections (outlined in the preview), else none. */
    get picked() {
        return ui.tab === 'sections' ? selected() : null;
    }

    /** The block the preview keeps in view. */
    get current() {
        return this.picked?.id || '';
    }

    get rendered() {
        tp.rev;
        const m = sampleModel();
        const t = raw();
        const ctx = sampleCtx();
        const opts = { lang: tp.lang, site: pvSite() };
        const blocks = renderBlocks(m, t, ctx, opts);
        const title = titleFor(m, t, ctx, opts);
        if (ui.pv === 'html') return blocksToHtml(blocks);
        if (ui.pv === 'bbcode') return `${title}\n\n${blocksToBBCode(blocks)}`;
        const sel = this.picked?.id;
        const wrap = (b, html) => `<div class="${['blk', sel ? (b.sid === sel ? 'cur' : 'dim') : ''].join(' ')}" data-sid="${escapeText(b.sid)}">${html}</div>`;
        if (ui.pv === 'forum') return `<p class="pv-title">${escapeText(title)}</p><div class="bb">${blocks.map(b => wrap(b, bbcodeToHtml(blocksToBBCode([b])))).join('')}</div>`;
        const summary = ui.pv === 'printables' ? tr(m, 'summary', tp.lang) : '';
        return `<p class="pv-title">${escapeText(title)}</p>${summary ? `<p class="pv-sum">${escapeText(summary)}</p>` : ''}${blocks.map(b => wrap(b, blocksToHtml([b]))).join('')}`;
    }

    /** The picked section isn't on this site (so nothing is outlined). */
    get notHere() {
        const sec = this.picked;
        return sec && !showsOn(sec, pvSite()) ? format(this.labels.notHere, { site: SITES[pvSite()].name }) : '';
    }

    get untranslated() {
        return untranslatedNow().map((it, i) => ({ ...it, key: `${i}:${it.key}`, fieldKey: it.key, text: it.label }));
    }

    get untranslatedTitle() {
        const n = this.untranslated.length;
        return format(n === 1 ? this.labels.untranslatedOne : this.labels.untranslatedN, { n, lang: langLabel(tp.lang) });
    }

    pickTab(e) {
        showPreview(e.detail);
    }

    jump(e) {
        goToKey(e.detail.fieldKey);
    }

    /** A click on a section in the preview picks it (on Sections). */
    pickBlock(e) {
        if (ui.tab !== 'sections' || this.code) return;
        const el = e.composedPath().find(n => n.dataset?.sid);
        if (el) pickSection(el.dataset.sid);
    }

    copy() {
        copyDescription(sampleModel(), raw(), sampleCtx(), { lang: tp.lang, site: pvSite() });
    }
}
