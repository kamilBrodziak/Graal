// <g-sell-fill-panel>: the fill panel on a sale portal's page – an offer put up on the portal with the form you
// taught: the screen it's on, each field with what it got (or why it was left), Fill this screen, Next screen (never
// the final button: you check the form and publish it yourself), and the listing's address once it's up (noted by
// itself when the tab reaches the portal's listing page, or the page you're on).
import { Component, format } from '../../../../core/ui/component/component.js';
import { tell, dragFrom } from '../../teach/bridge.js';
import { fp, screen, lastScreen, fillScreen, nextScreen, useThisPage, saveListing } from '../../fill/fill-data.js';

const MARK = { ok: '✓', skip: '–', error: '✗', '': '·' };

export class SellFillPanel extends Component {
    static sheets = ['../sellTeachPanel/sellTeachPanel.css'];
    fp = fp;

    get portalName() {
        return fp.job?.portal.name || '';
    }

    get lead() {
        return format(this.labels.lead, { final: fp.job.final?.text || this.labels.finalButton });
    }

    get where() {
        return format(this.labels.where, { n: fp.job.screen + 1, of: fp.job.screens.length });
    }

    get rows() {
        return fp.rows.map((r, i) => ({
            key: `${fp.job.screen}:${r.id}:${i}`,
            name: r.name || this.labels[`field_${r.id}`] || r.id,
            mark: MARK[r.state] || '·',
            cls: `fr ${r.state}`,
            text:
                r.state === 'skip' || r.state === 'error'
                    ? format(this.labels[`why_${r.why}`] || this.labels.why_failed, { text: r.text })
                    : r.id === 'photos' && r.text
                      ? format(this.labels.photosGiven, { n: r.text })
                      : r.text,
        }));
    }

    get noRows() {
        return !fp.rows.length;
    }

    get hasNext() {
        return !!screen()?.next && !lastScreen();
    }

    get nextLabel() {
        return format(this.labels.next, { text: screen()?.next?.text || '' });
    }

    get atEnd() {
        return lastScreen() && !fp.note;
    }

    get finalNote() {
        return format(this.labels.finalNote, { final: fp.job.final?.text || this.labels.finalButton });
    }

    get autoListing() {
        return !!fp.job.portal.listingUrl;
    }

    get noteText() {
        const n = fp.note;
        return n ? format(this.labels[`note_${n.key}`] || n.key, n.vars) : '';
    }

    get noteCls() {
        return { note: true, warn: fp.note?.kind === 'warn' };
    }

    grab(e) {
        if (e.composedPath().some(n => n instanceof Element && n.matches('button, input, select, a'))) return;
        dragFrom(e);
    }

    closePanel() {
        tell('close');
    }

    fill() {
        fillScreen();
    }

    next() {
        nextScreen();
    }

    setListing(e) {
        fp.listing = e.target.value;
    }

    thisPage() {
        useThisPage();
    }

    keepListing() {
        saveListing();
    }
}
