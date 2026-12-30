// <g-link-bubble rich={surface}>: the small box under a link in a rich text area (core/ui/rich-surface.js) while the
// caret is in it – where it goes (a click opens it), change it, take it away, and name it after its page: the page's
// title, read when you ask (core/link-name.js), goes in the text field for you to keep or change. Escape closes it.
// The same under a picture you click (or the caret right after it): its address, and the link it's in, if any.
import { Component, prop } from '../../core/ui/component/component.js';
import {
    linkAtCaret,
    linkAddress,
    addressOf,
    textOf,
    changeLink,
    removeLink,
    pictureOf,
    pictureAddress,
    selectPicture,
    pictureLink,
    onlyPicture,
    changePicture,
    removePicture,
} from '../../core/ui/rich-links.js';
import { besideStyle, whenMoved } from '../../core/ui/beside.js';
import { linkName } from '../../core/link-name.js';

export class LinkBubble extends Component {
    rich = prop();
    /** a file can take a picture's place: the button sends "swap" with the picture */
    uploads = prop(false);
    shown = false;
    editing = false;
    /** it's under a picture, not a link */
    picture = false;
    reading = false;
    url = '';
    /** where a click on the picture goes; '' when it isn't a link */
    linkUrl = '';
    text = '';
    /** the link holds only text, so it can be typed here */
    plain = true;
    bad = false;
    badLink = false;
    /** said under the fields: the name is from the address */
    fromAddress = false;
    at = '';

    /** Where the link goes, https:// added when it was left out; "" when it isn't an address. */
    get address() {
        const url = linkAddress(this.url);
        // a picture's can't be a template's variable
        return this.picture && !/^https?:/i.test(url) ? '' : url;
    }

    /** The same for the picture's link. */
    get linkAddress() {
        return linkAddress(this.linkUrl);
    }

    /** What the box shows and opens: the link; a picture that isn't one, itself. */
    get goes() {
        return (this.picture && this.linkAddress) || this.address;
    }

    get isWeb() {
        return /^https?:/i.test(this.goes);
    }

    get short() {
        return this.goes.replace(/^https?:\/\/(www\.)?/i, '');
    }

    get canName() {
        return this.plain && this.isWeb;
    }

    get canSwap() {
        return this.picture && this.uploads;
    }

    get editTitle() {
        return this.picture ? this.labels.editPicture : this.labels.edit;
    }

    get removeTitle() {
        return this.picture ? this.labels.removePicture : this.labels.unlink;
    }

    get nameTitle() {
        return this.reading ? this.labels.reading : this.labels.name;
    }

    get cantName() {
        return this.reading || !this.canName;
    }

    get nameCls() {
        return this.reading ? 'ib name busy' : 'ib name';
    }

    get urlCls() {
        return this.bad ? 'url bad' : 'url';
    }

    get urlTitle() {
        return this.picture ? this.labels.pictureAddress : this.labels.address;
    }

    get linkCls() {
        return this.badLink ? 'to bad' : 'to';
    }

    get anyBad() {
        return this.bad || this.badLink;
    }

    connectedCallback() {
        this.link = null;
        this.dismissed = null;
        this.moved = () => this.follow();
        this.placed = () => this.place();
        this.typed = e => this.escape(e);
        this.clicked = e => this.pickPicture(e);
        document.addEventListener('click', this.clicked, true);
        document.addEventListener('selectionchange', this.moved);
        document.addEventListener('keydown', this.typed);
    }

    disconnectedCallback() {
        document.removeEventListener('click', this.clicked, true);
        document.removeEventListener('selectionchange', this.moved);
        this.unmoved?.();
        document.removeEventListener('keydown', this.typed);
    }

    renderedCallback() {
        if (this.shown) this.place();
    }

    /** A button's press keeps the caret in the text. */
    keep(e) {
        e.preventDefault();
    }

    edit() {
        this.editing = true;
        this.bad = false;
        this.badLink = false;
        this.fromAddress = false;
    }

    /** Another file in this picture's place: whoever holds the box uploads it. */
    swap() {
        const pic = this.link;
        this.close();
        this.dispatch('swap', pic);
    }

    typeText(e) {
        this.text = e.currentTarget.value;
        this.fromAddress = false;
    }

    typeUrl(e) {
        // a link showing its own address keeps showing it
        if (this.plain && this.text === this.url) this.text = e.currentTarget.value;
        this.url = e.currentTarget.value;
        this.bad = false;
    }

    typeLink(e) {
        this.linkUrl = e.currentTarget.value;
        this.badLink = false;
    }

    fieldKey(e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        this.save();
    }

    /** The page's title into the text field; ✓ puts it in the link. */
    async name() {
        const link = this.link;
        const url = this.address;
        if (!url || this.reading) return;
        if (!this.editing) this.edit();
        this.reading = true;
        const got = await linkName(url);
        this.reading = false;
        // closed, or another link, since
        if (this.link !== link || !this.editing) return;
        this.text = got.name;
        this.fromAddress = !got.read;
    }

    save() {
        const url = this.address;
        const { link, picture, linkAddress: to } = this;
        this.bad = !url;
        this.badLink = picture && !to && !!this.linkUrl.trim();
        if (this.anyBad) return;
        this.close();
        if (!link?.isConnected) return;
        if (picture) changePicture(this.rich, link, { url, link: to });
        else changeLink(this.rich, link, { url, text: this.plain ? this.text : null });
    }

    cancel() {
        this.close();
        this.rich?.restore();
    }

    unlink() {
        const { link, picture } = this;
        this.close();
        if (!link?.isConnected) return;
        if (picture) removePicture(this.rich, link);
        else removeLink(this.rich, link);
    }

    /** A click on a picture selects it, with the box under it. */
    pickPicture(e) {
        const el = this.rich?.el;
        const target = e.composedPath()[0];
        if (!el?.isContentEditable || !el.contains(target)) return;
        const pic = pictureOf(target);
        if (!pic) return;
        this.close();
        this.dismissed = null;
        selectPicture(this.rich, pic);
        this.show(pic, true);
    }

    /** The picture is still the one selected. */
    get picked() {
        const r = this.rich?.range();
        return !!r && !!this.link?.isConnected && !r.collapsed && r.intersectsNode(this.link);
    }

    /** The caret moved: the box under the link it's in now, or gone. */
    follow() {
        if (this.editing) {
            // the text was drawn again (undo, another section) or you went on in it
            if (!this.link?.isConnected || this.rich?.range()) this.close();
            else return;
        }
        if (this.picture && this.picked) return;
        const on = this.rich?.el?.isContentEditable;
        const link = on ? linkAtCaret(this.rich) : null;
        if (!link) {
            this.dismissed = null;
            if (this.shown) this.close();
            return;
        }
        if (link === this.dismissed || (this.dismissed && link.contains(this.dismissed))) return;
        const pic = link.nodeName === 'A' ? onlyPicture(link) : link;
        if (pic === this.link && pic) return;
        this.show(pic || link, !!pic);
    }

    /** The box under a link, or a picture. */
    show(el, picture) {
        this.link = el;
        this.picture = picture;
        const around = picture ? pictureLink(el) : null;
        this.url = picture ? pictureAddress(el) : addressOf(el);
        this.linkUrl = around ? addressOf(around) : '';
        this.plain = !picture && textOf(el) !== null;
        this.text = this.plain ? textOf(el) : '';
        this.shown = true;
        this.unmoved?.();
        this.unmoved = whenMoved(this.rich.el, this.placed);
        this.place();
    }

    /** Under the link (above it when there's no room), inside the window; hidden while the link is scrolled away. */
    place() {
        if (!this.shown) return;
        const area = this.rich?.el?.getBoundingClientRect();
        const line = this.link?.getBoundingClientRect();
        const box = this.refs.box?.getBoundingClientRect() || { width: 0, height: 0 };
        if (!area || !line) return;
        const at = besideStyle(line, box, area, { width: window.innerWidth, height: window.innerHeight });
        if (at !== this.at) this.at = at;
    }

    escape(e) {
        if (e.key !== 'Escape' || !this.shown) return;
        const link = this.link;
        if (this.editing) this.cancel();
        else this.close();
        this.dismissed = link;
    }

    close() {
        this.unmoved?.();
        this.unmoved = null;
        this.shown = false;
        this.editing = false;
        this.picture = false;
        this.link = null;
    }
}
