// <g-earnings-import onclose={…}>: tips from PayPal – its reports page (a link: Graal does nothing there), the dates to
// pick (from the last day read; the first time the last year, the ones before it folded away), and the report's file
// dropped or chosen here, later too: PayPal takes a while to make it. A report whose dates can be read two ways asks
// which. Says what came in.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { busy } from '../../../../core/async.js';
import { isoToday } from '../../../../app/state.js';
import { rs } from '../../../../app/reactive-state.js';
import { importReport } from '../../earnings-data.js';
import { reportRanges } from '../../book.js';
import { dateIn } from '../../paypal.js';

export class EarningsImport extends Component {
    static sheets = ['../earnings.css'];
    url = prop('https://www.paypal.com/reports/dlog');
    reading = false;
    over = false;
    /** the files still to read, the first one's dates asked about */
    waiting = [];
    ask = '';
    /** what came in, or what was wrong: [{ key, cls, text }] */
    said = [];

    get ranges() {
        return reportRanges(rs.earnings.readTo, isoToday());
    }

    get next() {
        return this.ranges.next.map(r => this.rangeText(r));
    }

    get earlier() {
        return this.ranges.earlier.map(r => this.rangeText(r));
    }

    get datesHint() {
        const last = rs.earnings.readTo;
        return last ? format(this.labels.sinceLast, { date: fmtDate(last) }) : this.labels.firstTime;
    }

    get dropCls() {
        return this.over ? 'drop over' : 'drop';
    }

    get askText() {
        return format(this.labels.ask, { date: this.ask });
    }

    get dayFirst() {
        return fmtDate(dateIn(this.ask, 'dmy'));
    }

    get monthFirst() {
        return fmtDate(dateIn(this.ask, 'mdy'));
    }

    choose() {
        this.refs.file.click();
    }

    chosen(e) {
        const files = [...e.currentTarget.files];
        e.currentTarget.value = '';
        this.start(files);
    }

    dragOver(e) {
        e.preventDefault();
        this.over = true;
    }

    dragLeave() {
        this.over = false;
    }

    drop(e) {
        e.preventDefault();
        this.over = false;
        this.start([...e.dataTransfer.files]);
    }

    isDayFirst() {
        this.readAll('dmy');
    }

    isMonthFirst() {
        this.readAll('mdy');
    }

    done() {
        this.dispatch('close');
    }

    start(files) {
        if (!files.length || this.reading) return;
        this.said = [];
        this.waiting = files;
        this.readAll();
    }

    /** Reads the files one by one; stops at one whose dates have to be asked about. */
    async readAll(order = '') {
        this.ask = '';
        await busy(this, 'reading', async () => {
            while (this.waiting.length) {
                const file = this.waiting[0];
                const r = await importReport(file, order).catch(e => ({ error: 'failed', message: e.message }));
                if (r.ask) return void (this.ask = r.ask);
                order = '';
                this.waiting = this.waiting.slice(1);
                this.say(file, r);
            }
        });
    }

    say(file, r) {
        const L = this.labels;
        const text = r.error
            ? format(L[`error_${r.error}`], { file: file.name, columns: (r.missing || []).join(', '), error: r.message || '' })
            : [
                  format(r.added ? L.added : L.noneNew, { file: file.name, n: r.added }),
                  r.known ? format(L.known, { n: r.known }) : '',
                  r.refunds ? format(L.refunds, { n: r.refunds }) : '',
                  r.other ? format(L.other, { n: r.other }) : '',
              ]
                  .filter(Boolean)
                  .join(' ');
        this.said = [...this.said, { key: this.said.length, cls: r.error ? 'msg bad' : 'msg', text }];
    }

    rangeText(r) {
        return { key: r.from, text: `${fmtDate(r.from)} – ${fmtDate(r.to)}` };
    }
}
