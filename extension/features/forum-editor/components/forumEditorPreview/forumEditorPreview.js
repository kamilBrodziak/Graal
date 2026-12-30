// <g-forum-editor-preview>: beside the editor, your post as the forum shows it – "As you type" (drawn here as you
// type) or "As on the forum" (the forum's own preview; the tabs and ↻ are in the toolbar), both with the forum's own
// stylesheet (the page loaded it: the forum refuses its files to this frame). A line under it says when the text
// changed since the forum's preview, what it waits for, or what went wrong. Drawn in a sandboxed frame: nothing in a
// post runs (no scripts; same origin only so it can follow the editor's scrolling, also after each redraw).
import { Component, format } from '../../../../core/ui/component/component.js';
import { fe, currentTree } from '../../editor/editor-data.js';
import { surface } from '../../editor/surface.js';
import { pairsOf, scrollAlong } from '../../editor/preview-scroll.js';
import { previewHtml, forumWords } from '../../render.js';
import { escapeHtml } from '../../../../core/md.js';

/**
 * The frame's own touches: room around the post; a spoiler as the forum draws it (Spoiler: and its small button),
 * opening and closing without a script (a <details>; the button lets the click through and says Pokaż or Ukryj).
 */
const LOOK =
    'html,body{margin:0}body{padding:10px 12px;min-height:100%;box-sizing:border-box}.mention{font-weight:700}' +
    'details.mg-spoiler>summary{list-style:none;cursor:pointer}details.mg-spoiler>summary::-webkit-details-marker{display:none}' +
    'a.mg-player{display:block;background-color:#000}a.mg-player>span{position:absolute;left:50%;top:50%;width:68px;height:48px;margin:-24px 0 0 -34px;border-radius:12px;background:#f00}' +
    'a.mg-player>span::after{content:"";position:absolute;left:27px;top:14px;border-style:solid;border-width:10px 0 10px 17px;border-color:transparent transparent transparent #fff}' +
    'body .responsive-hide{display:inline!important}details.mg-spoiler>summary input{pointer-events:none}details.mg-spoiler[open] .mg-show,details.mg-spoiler:not([open]) .mg-hide{display:none}';

/**
 * The forum's spoilers (a title with a button needing the forum's script, the content hidden) -> ones that open
 * here; the button's words are the forum's own (its script's 'Ukryj'), else forum-words.json's.
 */
/**
 * The forum's embedded players (YouTube…) need scripts, which the preview runs none of: each becomes a link to the
 * video in the player's place and size, its picture (the forum's own background) with a play button over it.
 */
function stillPlayers(html) {
    if (!/<iframe/i.test(html)) return html;
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
    for (const frame of doc.querySelectorAll('iframe')) {
        const src = frame.getAttribute('src') || '';
        const id = /youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})/.exec(src)?.[1];
        const a = doc.createElement('a');
        a.className = 'mg-player';
        a.setAttribute('href', id ? `https://www.youtube.com/watch?v=${id}` : src);
        a.setAttribute('style', frame.getAttribute('style') || '');
        if (id && !/background/.test(a.getAttribute('style'))) a.style.background = `url(https://i.ytimg.com/vi/${id}/hqdefault.jpg) 50% 50% / cover`;
        a.append(doc.createElement('span'));
        frame.replaceWith(a);
    }
    return doc.body.firstElementChild.innerHTML;
}

function openableSpoilers(html, words) {
    if (!/quotetitle/.test(html)) return html;
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
    for (const title of doc.querySelectorAll('.quotetitle')) {
        const content = title.nextElementSibling;
        const button = title.querySelector('input[type=button], button');
        if (!content?.classList.contains('quotecontent') || !button) continue;
        const hide = /value\s*=\s*'([^']+)'/.exec(button.getAttribute('onclick') || '')?.[1] || words.hide;
        button.removeAttribute('onclick');
        button.classList.add('mg-show');
        const other = button.cloneNode();
        other.className = 'mg-hide';
        other.setAttribute('value', hide);
        button.after(other);
        const details = doc.createElement('details');
        details.className = 'mg-spoiler';
        const summary = doc.createElement('summary');
        summary.className = 'quotetitle';
        summary.append(...title.childNodes);
        // the forum hides the content with inline styles for its button to undo: the <details> does it now
        for (const el of [content, ...content.querySelectorAll('[style]')]) if (el.style.display === 'none') el.style.removeProperty('display');
        details.append(summary, content);
        title.replaceWith(details);
    }
    return doc.body.firstElementChild.innerHTML;
}

export class ForumEditorPreview extends Component {
    fe = fe;
    matched = null;

    get onForum() {
        return fe.tab === 'forum';
    }

    get stale() {
        return this.onForum && fe.forum.text !== null && fe.forum.text !== fe.text && !fe.loading;
    }

    get waitText() {
        const w = fe.waiting;
        if (!w || !fe.loading) return '';
        const at = new Date(w.until).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        return format(this.labels[`wait_${w.why}`] || this.labels.wait_gap, { at });
    }

    get failText() {
        if (!this.onForum || fe.loading || !fe.forum.failed) return '';
        return this.labels[`failed_${fe.forum.failed}`] || this.labels.failed_failed;
    }

    get errors() {
        return this.onForum ? fe.forum.errors.map((text, i) => ({ key: i, text })) : [];
    }

    get hasErrors() {
        return this.errors.length > 0;
    }

    /** The frame's page: the post's HTML in the forum's markup and stylesheet, its address for relative links. */
    get doc() {
        const page = fe.page;
        if (!page) return '';
        let body;
        if (this.onForum) body = stillPlayers(openableSpoilers(fe.forum.html ?? '', forumWords(page.lang)));
        else {
            void fe.localVersion; // drawn again a moment after you type
            body = previewHtml(currentTree(), { smilies: page.smilies, lang: page.lang, looks: fe.looks });
            body = stillPlayers(openableSpoilers(body, forumWords(page.lang)));
        }
        const css = String(page.css || '').replace(/<\/style/gi, '<\\/style');
        return `<!doctype html><html><head><meta charset="utf-8"><base href="${escapeHtml(page.href || page.origin)}" target="_blank"><style>${css}</style><style>${LOOK}</style></head><body class="section-viewtopic"><div id="wrap" class="wrap"><div class="post bg2"><div class="inner"><div class="postbody"><div class="content">${body}</div></div></div></div></div></body></html>`;
    }

    connectedCallback() {
        this.watch(
            () => fe.scroll,
            () => this.follow()
        );
    }

    /** Beside what the editor shows (also once a redraw loaded). */
    follow() {
        const doc = this.refs.frame?.contentDocument;
        const root = doc?.scrollingElement;
        const content = doc?.querySelector('.content');
        const editor = surface();
        if (!root || !content || !editor) return;
        // the same pieces of text in both: found again when either was drawn anew or the text changed
        const m = this.matched;
        if (m?.content !== content || m.text !== fe.text || m.pairs.of.some(p => !p.node.isConnected)) this.matched = { content, text: fe.text, pairs: pairsOf(editor, content) };
        scrollAlong(editor, root, this.matched.pairs);
    }
}
