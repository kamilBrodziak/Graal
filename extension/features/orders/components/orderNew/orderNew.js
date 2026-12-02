// <g-order-new>: + New order, at the top of the Orders page – the order being typed as an editable receipt
// (<g-order-receipt>), and "Paste text (PDF)…": text copied from a PDF invoice or an e-mail, read by the order reader
// into the lines, shipping, total and date (the link and name you typed stay). In place, no dialog.
import { Component } from '../../../../core/ui/component/component.js';
import { view, readPasted } from '../../orders-data.js';

const TEXT_ROWS = 14;

export class OrderNew extends Component {
    static sheets = ['../orders.css'];
    view = view;

    get rows() {
        return TEXT_ROWS;
    }

    togglePaste() {
        view.paste = !view.paste;
    }

    setText(e) {
        view.pasteText = e.currentTarget.value;
    }

    async readText() {
        await readPasted(view.pasteText);
        view.pasteText = '';
    }
}
