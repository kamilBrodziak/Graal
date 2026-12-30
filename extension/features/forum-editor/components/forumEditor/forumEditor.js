// <g-forum-editor>: the rich editor in a phpBB forum's page (../../editor/editor.html, in place of the forum's
// buttons): the toolbar, the banner for tags the editor doesn't know (Teach these), the editable text – or its
// BBCode – with the names offered for an @mention, and the previews beside it. What it shows and does is
// ../../editor/editor-data.js.
import { Component, format } from '../../../../core/ui/component/component.js';
import {
    fe,
    surfaceReady,
    edited,
    teach,
    forumPreview,
    pickMention,
    moveMention,
    placeMention,
    closeMention,
    paste,
    copied,
    typedSmiley,
    typedListMark,
    undoListMark,
    closeUnknown,
    uploadPictures,
} from '../../editor/editor-data.js';
import { typedSlash, slashKey, pickSlash, closeSlash, placeSlash } from '../../editor/commands.js';
import { inList, command, unwrapBlockAtStart, richSurface } from '../../editor/surface.js';

/** Keys with Ctrl (⌘ on a Mac) -> what they do; by the key's place, so they work with any keyboard layout. */
const SHORTCUTS = {
    KeyB: () => command('bold'),
    KeyI: () => command('italic'),
    KeyU: () => command('underline'),
    'Shift+KeyX': () => (fe.page?.tags?.includes('s') ? command('strikeThrough') : null),
    KeyK: () => (fe.page?.url !== false ? (fe.asking = 'url') : null),
    'Shift+Digit7': () => command('insertOrderedList'),
    'Shift+Digit8': () => command('insertUnorderedList'),
};

/** The list of names at its tallest, and the room it needs to the right (px). */
const NAMES_HEIGHT = 240;
const NAMES_WIDTH = 200;

export class ForumEditor extends Component {
    static sheets = ['../../../../core/ui/rich-surface.css'];
    fe = fe;
    rich = richSurface;
    drawn = false;

    get hasUnknown() {
        return fe.unknown.length > 0;
    }

    get unknownText() {
        return format(this.labels.unknown, { tags: fe.unknown.map(t => `[${t}]`).join(', ') });
    }

    get teachLabel() {
        return fe.teaching ? this.labels.teaching : this.labels.teach;
    }

    get taughtText() {
        const t = fe.taught;
        if (!t) return '';
        if (t.failed) return this.labels[`teachFailed_${t.failed}`] || this.labels.teachFailed_failed;
        const tags = xs => xs.map(x => `[${x}]`).join(', ');
        const parts = [];
        if (t.works.length) parts.push(format(this.labels.taughtWorks, { tags: tags(t.works) }));
        if (t.not.length) parts.push(format(this.labels.taughtNot, { tags: tags(t.not) }));
        return parts.join(' ');
    }

    get hasNames() {
        return !fe.mention.away && (fe.mention.loading || fe.mention.items.length > 0);
    }

    get names() {
        return fe.mention.items.map((m, i) => ({
            ...m,
            text: m.group ? format(this.labels.group, { name: m.name, n: m.count }) : `@${m.name}`,
            cls: i === fe.mention.at ? 'on' : '',
        }));
    }

    get namesAt() {
        return this.listAt(fe.mention);
    }

    get hasCommands() {
        return !fe.slash.away && fe.slash.items.length > 0;
    }

    get commands() {
        return fe.slash.items.map((c, i) => ({ ...c, cls: i === fe.slash.at ? 'on' : '' }));
    }

    get commandsAt() {
        return this.listAt(fe.slash);
    }

    connectedCallback() {
        // leaving the editor for the forum's page (the frame loses focus) counts as leaving the box too
        this.listen(window, 'blur', () => this.leave());
        this.listen(window, 'resize', placeMention);
        this.listen(window, 'resize', placeSlash);
    }

    renderedCallback() {
        // the arrows went past what the list shows
        this.refs.commands?.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
        if (this.drawn || !this.refs.surface) return;
        this.drawn = true;
        surfaceReady(this.refs.surface);
    }

    teach() {
        teach();
    }

    closeBanner() {
        closeUnknown();
    }

    closeTaught() {
        fe.taught = null;
    }

    /** Another file in a picture's place. */
    swapPicture(e) {
        uploadPictures(e.detail);
    }

    edit(e) {
        if (e.inputType === 'insertText' && !typedListMark()) typedSmiley();
        edited();
        typedSlash(e);
    }

    /** The preview follows the editor's scrolling, the names their line. */
    follow(e) {
        fe.scroll = e.currentTarget.scrollTop;
        placeMention();
        placeSlash();
    }

    keys(e) {
        if (slashKey(e)) return;
        if (undoListMark(e)) return;
        if (fe.mention.items.length && !fe.mention.away) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                return moveMention(e.key === 'ArrowDown' ? 1 : -1);
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault();
                return pickMention(fe.mention.items[fe.mention.at]);
            }
        }
        if (e.key === 'Escape') closeMention();
        if (this.shortcut(e)) return;
        if (e.key === 'Backspace' && !e.ctrlKey && !e.altKey && !e.metaKey && unwrapBlockAtStart()) {
            e.preventDefault();
            return;
        }
        // in a list, Tab makes the item a level deeper and Shift+Tab a level back ([list] in [list]); elsewhere Tab
        // leaves the editor as usual – BBCode has no indent
        if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey && inList()) {
            e.preventDefault();
            command(e.shiftKey ? 'outdent' : 'indent');
            return;
        }
        // a line break, as the forum's box has (a list's Enter makes its next item)
        if (e.key === 'Enter' && !e.shiftKey && !inList()) {
            e.preventDefault();
            command('insertLineBreak');
        }
    }

    /** A word processor's shortcuts: Ctrl+B / I / U, Ctrl+Shift+X (strikethrough), Ctrl+K (a link), Ctrl+Shift+7 / 8 (lists). */
    shortcut(e) {
        if (!(e.ctrlKey || e.metaKey) || e.altKey) return false;
        const k = e.code;
        const run = SHORTCUTS[`${e.shiftKey ? 'Shift+' : ''}${k}`];
        if (!run) return false;
        e.preventDefault();
        run();
        return true;
    }

    leave() {
        closeMention();
        closeSlash();
        if (fe.tab === 'forum') forumPreview();
    }

    pasteIn(e) {
        e.preventDefault();
        const data = e.clipboardData;
        paste({ html: data?.getData('text/html') || '', text: data?.getData('text/plain') || '' });
    }

    copyOut(e) {
        const c = copied();
        if (!c || !e.clipboardData) return;
        e.preventDefault();
        e.clipboardData.setData('text/html', c.html);
        e.clipboardData.setData('text/plain', c.text);
        if (e.type === 'cut') command('delete');
    }

    pickName(e, { n }) {
        e.preventDefault();
        pickMention(n);
    }

    pickCommand(e, { c }) {
        e.preventDefault();
        pickSlash(c);
    }

    /** Where a list goes by its line: the editor is a frame of its own, which cuts what goes past its edge, so over the line when there's no room under it. */
    listAt({ x, top, bottom }) {
        const under = innerHeight - bottom - 8;
        const up = under < NAMES_HEIGHT && top - 8 > under;
        return {
            left: `${Math.round(Math.max(4, Math.min(x, innerWidth - NAMES_WIDTH)))}px`,
            top: up ? 'auto' : `${Math.round(bottom + 4)}px`,
            bottom: up ? `${Math.round(innerHeight - top + 4)}px` : 'auto',
            maxHeight: `${Math.round(Math.min(NAMES_HEIGHT, up ? top - 8 : under))}px`,
        };
    }
}
