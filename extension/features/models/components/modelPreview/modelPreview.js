// <g-model-preview>: the description as each site gets it (Printables, MakerWorld, the forum; HTML and BBCode as
// text), in that site's language and in the app's theme (each site's own dark look in the dark theme), with Copy in
// its header. Above it: what the last Publish found missing (each a link to the field), the template's checks, and
// what would go out in English. Sticky beside the form.
import { Component, format } from '../../../../core/ui/component/component.js';
import { langLabel, tr } from '../../../../core/lang.js';
import { bbcodeToHtml } from '../../../../core/bbcode.js';
import { escapeText, copyDescription } from '../../model-actions.js';
import { renderDescription, renderBBCode, titleFor } from '../../template.js';
import { siteLang } from '../../../../app/state.js';
import { toRaw } from '../../../../core/vendor/reactivity.js';
import { mp, ui, PREVIEWS, pvSiteOf, showPreview, template, ctx, untranslatedNow, lintNow, issuesNow, goTo, siteName } from '../../model-data.js';

/** the checks model-data.js checkFor() adds itself (the others come worded from the template checks) */
const OWN_CHECKS = ['game', 'title', 'folder', 'links'];

export class ModelPreview extends Component {
    ui = ui;

    get tabs() {
        return PREVIEWS.map(p => ({ id: p.id, label: this.labels[`pv_${p.id}`], title: format(this.labels.inLang, { lang: langLabel(siteLang(p.site)) }) }));
    }

    get site() {
        return pvSiteOf(ui.pv);
    }

    get code() {
        return ui.pv === 'html' || ui.pv === 'bbcode';
    }

    get what() {
        if (ui.pv === 'html') return this.labels.whatHtml;
        if (ui.pv === 'bbcode') return this.labels.whatBbcode;
        return `${this.labels[`pv_${ui.pv}`]} · ${langLabel(mp.lang)}`;
    }

    get dot() {
        return `sdot ${this.site}`;
    }

    get look() {
        return `pv ${ui.pv}`;
    }

    get rendered() {
        mp.rev;
        const m = toRaw(mp.model);
        const t = template();
        const opts = { lang: mp.lang, site: this.site };
        const title = titleFor(m, t, ctx(), opts);
        if (ui.pv === 'html') return renderDescription(m, t, ctx(), opts);
        if (ui.pv === 'bbcode') return `${title}\n\n${renderBBCode(m, t, ctx(), opts)}`;
        if (ui.pv === 'forum') return `<p class="pv-title">${escapeText(title)}</p><div class="bb">${bbcodeToHtml(renderBBCode(m, t, ctx(), opts))}</div>`;
        const summary = tr(m, 'summary', mp.lang);
        return `<p class="pv-title">${escapeText(title)}</p>${ui.pv === 'printables' && summary ? `<p class="pv-sum">${escapeText(summary)}</p>` : ''}${renderDescription(m, t, ctx(), opts)}`;
    }

    get issues() {
        return mp.issues
            ? issuesNow().map((it, i) => ({
                  ...it,
                  key: `${i}:${it.key}`,
                  where: it.scope === 'template' ? this.labels.inTemplate : it.scope === 'plan' ? this.labels.onPlans : '',
                  text: this.issueText(it),
              }))
            : [];
    }

    get issuesTitle() {
        return format(this.labels.issuesTitle, { site: siteName(mp.issues), lang: langLabel(mp.lang), n: this.issues.length });
    }

    get ready() {
        return !!mp.issues && !this.issues.length;
    }

    get readyText() {
        return format(this.labels.ready, { site: siteName(mp.issues) });
    }

    get lint() {
        return lintNow().map((text, key) => ({ key, text }));
    }

    get untranslated() {
        return untranslatedNow().map((it, i) => ({ ...it, key: `${i}:${it.key}`, where: it.scope === 'template' ? this.labels.inTemplate : it.scope === 'plan' ? this.labels.onPlans : '' }));
    }

    get untranslatedTitle() {
        const n = this.untranslated.length;
        return format(n === 1 ? this.labels.untranslatedOne : this.labels.untranslatedN, { n, lang: langLabel(mp.lang) });
    }

    pickTab(e) {
        showPreview(e.detail);
    }

    copy() {
        copyDescription(toRaw(mp.model), template(), ctx(), { lang: mp.lang, site: this.site });
    }

    hideIssues() {
        mp.issues = '';
    }

    jump(e, { it }) {
        goTo(it);
    }

    /** A check's label: the editor's own (game, title…) in words; the template checks' as they come. */
    issueText(it) {
        return OWN_CHECKS.includes(it.label) ? this.labels[`issue_${it.label}`] : it.label;
    }
}
