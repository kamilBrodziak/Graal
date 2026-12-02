// <g-extra-lines editor={ed} item={x}>: a line's (or a bundle product's) extra lines, ⑂ – each its variant (language,
// edition…) or its name in one of your languages: [kind ▾] [text ⌖] ×. Reading: "Variant: Polish".
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { extraKinds } from '../../review.js';
import { reading, onShop, pickOnPage } from '../../editor.js';

const firstLine = t =>
    String(t ?? '')
        .split(/\n+/)[0]
        .trim();

export class ExtraLines extends Component {
    static sheets = ['../orders.css'];
    editor = prop();
    item = prop();

    get isReading() {
        return reading(this.editor);
    }

    get canPick() {
        return onShop(this.editor);
    }

    get langs() {
        return this.editor.s.cat.langs || [];
    }

    get kinds() {
        return extraKinds(this.langs).map(k => ({ value: k, label: this.kindWord(k) }));
    }

    get rows() {
        const extras = this.item.extras || [];
        return extras
            .map((e, k) => ({
                key: k,
                k,
                e,
                word: this.kindWord(e.kind),
                placeholder: e.kind === 'variant' ? this.labels.variantPlaceholder : this.labels.namePlaceholder,
                glyph: this.editor.picking === `extra${k}` ? '…' : '⌖',
            }))
            .filter(r => !this.isReading || String(r.e.text).trim());
    }

    setKind(e, { r }) {
        r.e.kind = e.currentTarget.value;
    }

    setText(e, { r }) {
        r.e.text = e.currentTarget.value;
    }

    async pickText(e, { r }) {
        const p = await pickOnPage(this.editor, `extra${r.k}`, t => firstLine(t) || null);
        if (p) r.e.text = p.value;
    }

    dropLine(e, { r }) {
        this.item.extras.splice(r.k, 1);
    }

    kindWord(kind) {
        if (kind === 'variant') return this.labels.variant;
        const id = kind.slice(5);
        return format(this.labels.nameIn, { lang: this.langs.find(l => l.id === id)?.label || id });
    }
}
